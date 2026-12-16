import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createChimera, type SpeechLine } from "../src/chimera.js";
import { synthesizer, SAMPLE_RATE } from "../src/chimera-render.js";

const line: SpeechLine = {
  text: "Surface now!",
  mood: "urgent",
  voice: { engine: "chimera-60ae9f9", language: "en", shape: 90, pitch: 175, pace: 96, breath: 8, roughness: 2 },
};
it("renders real local speech, including distinct profiles, within the per-line cap", async () => {
  const read = (name: string) => readFileSync(new URL("../assets/chimera/60ae9f9/" + name, import.meta.url));
  const render = await synthesizer(read("chimera.wasm"), gunzipSync(read("cmudict.txt.gz")).toString());
  const a = render(line),
    b = render({ ...line, voice: { ...line.voice, shape: 10, pitch: 115 } });
  expect(a.length).toBeGreaterThan(SAMPLE_RATE / 2);
  expect(a.length).toBeLessThan(SAMPLE_RATE * 11);
  expect(a.every(Number.isFinite)).toBe(true);
  expect(a.some((v) => Math.abs(v) > 0.01)).toBe(true);
  expect(a.some((v, i) => Math.abs(v - b[i]) > 0.01)).toBe(true);
  expect(() => render({ ...line, text: "too long ".repeat(15) })).toThrow();
}, 15000);
function setup() {
  const workers: any[] = [],
    sources: any[] = [];
  const release = vi.fn();
  const bus = {
    context: {
      state: "running",
      createBuffer: (_: number, length: number) => ({
        length,
        duration: length / 24000,
        getChannelData: () => new Float32Array(length),
      }),
      createBufferSource: () => {
        const s = { connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
        sources.push(s);
        return s;
      },
    } as unknown as BaseAudioContext,
    voices: {} as AudioNode,
    audible: () => true,
    holdMusicBack: () => release,
  };
  const player = createChimera(bus, () => {
    const w = { postMessage: vi.fn(), terminate: vi.fn() };
    workers.push(w);
    return w as unknown as Worker;
  });
  const finish = () => workers.at(-1).onmessage({ data: { samples: new Float32Array(240000), rate: 24000 } });
  return { player, bus, workers, release, finish, sources };
}
it("skips muted work, cancels stale replies, routes through Voices and restores music", async () => {
  const { player, bus, workers, release, finish, sources } = setup();
  bus.audible = () => false;
  expect(await player.speak(line)).toBe("silent");
  expect(workers).toHaveLength(0);
  bus.audible = () => true;
  const old = player.speak(line);
  const newer = player.speak({ ...line, mood: "neutral" });
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  workers[0].onmessage({ data: { error: true } });
  finish();
  expect(await old).toBe("cancelled");
  expect(await newer).toBe("played");
  expect(sources[0].connect).toHaveBeenCalledWith(bus.voices);
  player.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(sources[0].stop).toHaveBeenCalledOnce();
  expect(player.cachedBytes).toBe(0);
});
it("reuses the next line and limits PCM even across profile edits", async () => {
  const { player, workers, finish } = setup();
  const next = { ...line, text: "Welcome." };
  const first = player.speak(line, next);
  finish();
  await first;
  const second = player.speak(next);
  finish();
  expect(await second).toBe("played");
  expect(await player.speak(line)).toBe("played");
  const edit = player.speak({ ...line, voice: { ...line.voice, pitch: 100 } });
  finish();
  await edit;
  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage).toHaveBeenCalledTimes(3);
  expect(player.cachedBytes).toBe(1920000);
  player.dispose();
});
it("recovers from missing assets and never plays a delayed line after leaving", async () => {
  const { player, workers, sources } = setup();
  const failed = player.speak(line);
  workers[0].onmessage({ data: { error: true } });
  expect(await failed).toBe("unavailable");
  const again = player.speak(line);
  player.dispose();
  expect(await again).toBe("cancelled");
  expect(sources).toHaveLength(0);
});

it("ties an actor's face to playback and detaches on interruption and completion", async () => {
  const { player, sources, finish } = setup();
  const speaker = { output: {} as AudioNode, speaking: vi.fn() };
  const pending = player.speak(line, undefined, speaker);
  expect(speaker.speaking).not.toHaveBeenCalled();
  finish();
  expect(await pending).toBe("played");
  expect(sources[0].connect).toHaveBeenCalledWith(speaker.output);
  const stale = sources[0].onended;
  await player.speak(line, undefined, speaker);
  stale();
  expect(speaker.speaking.mock.calls).toEqual([[10], [0], [10]]);
  sources[1].onended();
  expect(speaker.speaking.mock.calls).toEqual([[10], [0], [10], [0]]);
  player.dispose();
});
it("keeps CHIMERA's files as its provenance records them: its code under src (a kit taker's types build there), the rest under assets", async () => {
  const { createHash } = await import("node:crypto");
  const { existsSync } = await import("node:fs");
  const here = (name: string) =>
    [new URL("../src/chimera/60ae9f9/" + name, import.meta.url), new URL("../assets/chimera/60ae9f9/" + name, import.meta.url)].filter((u) => existsSync(u));
  const provenance = JSON.parse(readFileSync(new URL("../assets/chimera/60ae9f9/provenance.json", import.meta.url), "utf8"));
  for (const [name, sha] of Object.entries(provenance.hashes as Record<string, string>)) {
    const found = here(name);
    expect(found.length, `${name}: in exactly one place`).toBe(1);
    expect(createHash("sha256").update(readFileSync(found[0]!)).digest("hex"), name).toBe(sha);
    // Code the sdk imports is under src; nothing of it is left under assets.
    if (name.endsWith(".ts")) expect(found[0]!.pathname, name).toContain("/src/chimera/60ae9f9/");
  }
});
