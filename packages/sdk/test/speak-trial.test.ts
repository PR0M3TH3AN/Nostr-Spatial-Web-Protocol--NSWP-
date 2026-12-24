/** The page that compares listeners: how words are counted, how a sentence's end is found, and that the room is hushed only while one reads. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crc32 } from "node:zlib";
import { createSpeakTrial, RECORDINGS_NAME, recordingsFile, resultLine, sentenceIn, slowShare, SPEAK_NAMES, SPEAK_SENTENCES, speakScore, spokenWords } from "../../../sites/shared/speak-trial.js";
import { HEARD_RATE, type Listener } from "../src/listen.js";
import { openSpeakMic } from "../src/speech.js";
import { setSpeakRoomOfPage } from "../src/speak-room.js";

const piece = (loud: number, s = 0.1) => Int16Array.from({ length: Math.round(s * HEARD_RATE) }, (_, i) => (i % 2 ? loud : -loud));
const pieces = (loud: number, s: number) => Array.from({ length: Math.round(s * 10) }, () => piece(loud));

describe("the words are counted", () => {
  it("against the sentence, with what is wrong, left out and added apart", () => {
    expect(speakScore("Move the lamp a little to the left.", "move the lamp a little to the left")).toMatchObject({ words: 8, right: 8, wrong: 0, missing: 0, added: 0 });
    expect(speakScore("Move the lamp a little to the left.", "Move a lamb little to the the left")).toMatchObject({ words: 8, right: 5 });
    expect(speakScore("Open the door", "Open door")).toMatchObject({ right: 2, missing: 1, wrong: 0, added: 0 });
    expect(speakScore("Open the door", "Open the big door")).toMatchObject({ right: 3, missing: 0, wrong: 0, added: 1 });
    expect(speakScore("Open the door", "")).toMatchObject({ right: 0, missing: 3 });
  });
  it("not by how they are written: numbers, signs and the other spelling are no mistakes", () => {
    expect(spokenWords("I’ll be there in 10 minutes, by 2 metres; 21!")).toEqual(["ill", "be", "there", "in", "ten", "minutes", "by", "two", "meters", "twenty", "one"]);
  });
  it("and our names on their own, as they should stand", () => {
    expect(speakScore("Put a door from Bellwater to Palm Bay.", "put a door from bellwater to palm bay")).toMatchObject({ names: 2, namesRight: 2 });
    const apart = speakScore("Is BitPortal running faster today?", "Is bit portal running faster today?");
    expect(apart).toMatchObject({ words: 5, right: 5, names: 1, namesRight: 0 });
    expect(speakScore("Open Bellwater in Forge.", "open bell water in forged")).toMatchObject({ names: 2, namesRight: 0 });
    for (const name of SPEAK_NAMES) expect(SPEAK_SENTENCES.some((s) => s.includes(name)), name).toBe(true);
    expect(SPEAK_SENTENCES).toHaveLength(12);
  });
});

describe("a sentence's end", () => {
  const over = (find: ReturnType<typeof sentenceIn>, all: Int16Array[]) => all.map(find).find(Boolean) ?? null;
  it("is a pause after speech, with a little quiet kept around it", () => {
    const find = sentenceIn();
    expect(over(find, [...pieces(20, 5), ...pieces(3000, 1), ...pieces(20, 0.6), ...pieces(3000, 1), ...pieces(20, 0.9)])).toBeNull();
    const got = over(find, pieces(20, 0.5))!;
    // The five quiet seconds before are not in it, and the pause in the middle is.
    expect(got.length / HEARD_RATE).toBeGreaterThan(3.8);
    expect(got.length / HEARD_RATE).toBeLessThan(4.4);
  });
  it("is found where the room is noisy, and no knock is one", () => {
    expect(over(sentenceIn(), [...pieces(400, 2), ...pieces(4000, 1), ...pieces(400, 1.5)])).not.toBeNull();
    expect(over(sentenceIn(), [...pieces(20, 1), ...pieces(5000, 0.2), ...pieces(20, 3)])).toBeNull();
  });
  it("comes by itself after fifteen seconds without a pause", () => {
    expect(over(sentenceIn(), [...pieces(20, 0.5), ...pieces(3000, 16)])!.length / HEARD_RATE).toBeLessThan(15.2);
  });
});

describe("the recordings as a file", () => {
  it("know what the browser did to the sound, and never which microphone it was", async () => {
    const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 } });
    vi.stubGlobal("AudioContext", class { sampleRate = 48000; destination = {}; createMediaStreamSource = node; createScriptProcessor = node; createGain = node; close = async () => {}; });
    const opened = async (said: object) => {
      const track = { getSettings: () => said, addEventListener() {}, stop() {}, enabled: false };
      vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } });
      const mic = await openSpeakMic({ track: null, onSound() {}, lost() {} });
      mic.close();
      return mic.settings;
    };
    expect(await opened({ deviceId: "abc", groupId: "def", sampleRate: 48000, echoCancellation: "all", noiseSuppression: true, autoGainControl: false })).toEqual({ echoCancellation: true, noiseSuppression: true, autoGainControl: false });
    expect(await opened({ deviceId: "abc" })).toEqual({});
    vi.unstubAllGlobals();
  });
  const recordings = [{ read: "Open the door.", sound: Int16Array.of(0, 1, -1, 32767, -32768) }, { read: "Close it.", sound: piece(3000) }];
  it("are a zip of one WAV for each sentence, and which sentence each is", () => {
    const zip = Buffer.from(recordingsFile(recordings, { noiseSuppression: true }));
    const files: Record<string, Buffer> = {};
    let at = 0;
    while (zip.readUInt32LE(at) === 0x04034b50) {
      const [sum, size, letters] = [zip.readUInt32LE(at + 14), zip.readUInt32LE(at + 22), zip.readUInt16LE(at + 26)];
      const from = at + 30 + letters;
      const bytes = zip.subarray(from, from + size);
      expect(crc32(bytes)).toBe(sum);
      files[zip.toString("latin1", at + 30, from)] = bytes;
      at = from + size;
    }
    expect(Object.keys(files)).toEqual(["01.wav", "02.wav", "sentences.json"]);
    expect(JSON.parse(files["sentences.json"]!.toString())).toEqual({ names: [...SPEAK_NAMES], sentences: ["Open the door.", "Close it."], mic: { noiseSuppression: true } });
    const wav = files["01.wav"]!;
    expect([wav.toString("latin1", 0, 4), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34), wav.readUInt32LE(40)]).toEqual(["RIFF", 1, HEARD_RATE, 16, 10]);
    expect([0, 1, 2, 3, 4].map((i) => wav.readInt16LE(44 + i * 2))).toEqual([0, 1, -1, 32767, -32768]);
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
    expect(zip.readUInt32LE(zip.length - 6)).toBe(at);
  });
});

describe("the page", () => {
  const room = { hushed: [] as boolean[], track: () => null, take() {}, hush: (on: boolean) => void room.hushed.push(on) };
  beforeEach(() => {
    vi.useFakeTimers();
    room.hushed = [];
    setSpeakRoomOfPage(room);
  });
  afterEach(() => {
    vi.useRealTimers();
    setSpeakRoomOfPage(null);
  });
  /** Answers a sentence `late` ms after its end; the n-th start gets the n-th text, and the first is the one not counted. */
  const listener = (name: string, texts: (n: number) => string | null, late = 400): Listener & { given: number[] } => {
    let n = -1;
    const given: number[] = [];
    return {
      name, stays: "here", given, ready: async () => ({ is: "yes" }),
      start({ onWords, onEnd }) {
        const mine = ++n;
        given[mine] = 0;
        return {
          give: (s) => void (given[mine]! += s.length),
          finish: () => void setTimeout(() => {
            const text = texts(mine);
            if (text === null) return onEnd({ is: "failed", why: "broken" });
            onWords({ n: 0, text, settled: true, upTo: given[mine]! });
            onEnd({ is: "done" });
          }, late),
          cancel() {},
        };
      },
    };
  };
  const setUp = (listeners: Listener[]) => {
    let sound: (s: Int16Array) => void = () => {};
    let lost = () => {};
    let closed = 0;
    const trial = createSpeakTrial({ listeners: () => listeners, mic: async (o) => ((sound = o.onSound), (lost = o.lost), { close: () => void closed++ }) });
    const read = (times = 1) => {
      for (let i = 0; i < times; i++) for (const p of [...pieces(20, 0.5), ...pieces(3000, 1), ...pieces(20, 1.3)]) sound(p);
    };
    return { trial, read, lost: () => lost(), get closed() { return closed; } };
  };
  const said = (n: number) => SPEAK_SENTENCES[Math.max(0, n - 1)]!;

  it("goes on by itself from sentence to sentence, then gives each listener the same sound", async () => {
    const good = listener("this headset", said);
    const poor = listener("your computer", (n) => (n === 5 ? "open bell water in forge" : said(n)), 1500);
    const p = setUp([good, poor]);
    await p.trial.start();
    expect(p.trial.sentence).toBe(SPEAK_SENTENCES[0]);
    p.read();
    expect(p.trial.sentence).toBe(SPEAK_SENTENCES[1]);
    p.trial.back();
    expect(p.trial.sentence).toBe(SPEAK_SENTENCES[0]);
    p.read(11);
    expect(room.hushed).toEqual([true]);
    expect(p.closed).toBe(0);
    p.read();
    expect(p.closed).toBe(1);
    expect(room.hushed).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(p.trial.state).toBe("done");
    expect(good.given).toHaveLength(13);
    expect(poor.given).toEqual(good.given);
    const [a, b] = p.trial.results;
    expect(a).toMatchObject({ sentences: 12, failed: 0, wrong: 0, missing: 0, added: 0, names: 8, namesRight: 8 });
    expect(a!.right).toBe(a!.words);
    expect(b).toMatchObject({ namesRight: 7 });
    expect(b!.right).toBe(b!.words - 1);
    expect(Math.abs(a!.lastMs! - 400)).toBeLessThan(60);
    expect(Math.abs(b!.lastMs! - 1500)).toBeLessThan(60);
    expect(resultLine(a!)).toMatch(/^this headset: \d+ of \d+ words right, 0 wrong.* names 8 of 8 .* 0\.4 s after you end$/);
    // What was read or heard is in no figure.
    expect(resultLine(b!)).not.toMatch(/bell|forge/i);
    p.trial.forget();
    expect(p.trial.results).toEqual([]);
    expect(p.trial.read).toBe(0);
  });

  it("lets the room hear them again however the reading ends", async () => {
    for (const how of ["stop", "lost", "forget"] as const) {
      room.hushed = [];
      const p = setUp([]);
      await p.trial.start();
      if (how === "lost") p.lost();
      else p.trial[how]();
      expect(room.hushed, how).toEqual([true, false]);
      expect(p.closed, how).toBe(1);
      expect(p.trial.state, how).toBe("idle");
    }
    room.hushed = [];
    const refused = createSpeakTrial({ listeners: () => [], mic: async () => Promise.reject(new Error("no")) });
    await refused.start();
    expect(room.hushed).toEqual([true, false]);
    expect(refused.state).toBe("idle");
  });

  it("closes a microphone that was given only after they had stopped", async () => {
    let give = (_: { close(): void }) => {};
    let closed = 0;
    const t = createSpeakTrial({ listeners: () => [], mic: () => new Promise((done) => (give = done)) });
    const started = t.start();
    t.stop();
    give({ close: () => void closed++ });
    await started;
    expect(closed).toBe(1);
    expect(room.hushed).toEqual([true, false]);
    expect(t.state).toBe("idle");
  });

  it("doesn't wait for one that has stopped answering, and says who couldn't be tried", async () => {
    const dead = listener("dead", () => null);
    const p = setUp([dead, { ...listener("away", said), ready: async () => ({ is: "no", why: "It isn't there." }) }]);
    await p.trial.start();
    p.read(12);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(p.trial.results[0]).toMatchObject({ sentences: 3, failed: 3, right: 0, lastMs: null });
    expect(resultLine(p.trial.results[1]!)).toBe("away: not tried. It isn't there.");
    expect(p.trial.state).toBe("done");
  });

  it("gives nothing to somebody's service, and says where the sound goes", async () => {
    const theirs = listener("their computer at home", said);
    const service = { ...listener("a service", said), stays: "away" as const };
    const about = (list: Listener[]) => (createSpeakTrial({ listeners: () => list }).rows("play").find((r) => r.id === "speak-trial-about")!.label as () => string)();
    expect(about([listener("this headset", said), service])).toContain("Your voice stays here.");
    expect(about([{ ...theirs, stays: "yours" }])).toContain("goes to their computer at home, and nowhere else");
    const p = setUp([service]);
    await p.trial.start();
    p.read(12);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(service.given).toEqual([]);
    expect(p.trial.results).toEqual([]);
    expect(p.trial.state).toBe("done");
  });

  it("stops at once when they go elsewhere, keeps what was read and begins nothing by itself", async () => {
    const l = listener("this headset", said);
    const p = setUp([l]);
    await p.trial.start();
    p.read(3);
    p.trial.away();
    expect(p.closed).toBe(1);
    expect(room.hushed).toEqual([true, false]);
    expect([p.trial.state, p.trial.read, l.given.length]).toEqual(["done", 3, 0]);
    p.trial.away();
    expect(p.closed).toBe(1);
    await p.trial.start();
    p.trial.away();
    expect([p.trial.state, p.closed]).toEqual(["idle", 2]);
  });

  it("saves the recordings only by the press on its row, on this device, and not in VR", async () => {
    let inVr = true;
    const saved: { name: string; blob: Blob }[] = [];
    vi.stubGlobal("URL", { createObjectURL: (blob: Blob) => (saved.push({ name: "", blob }), "blob:x"), revokeObjectURL() {} });
    vi.stubGlobal("document", { createElement: () => ({ click(this: { download: string }) { saved.at(-1)!.name = this.download; }, remove() {} }), body: { append() {} } });
    let sound: (s: Int16Array) => void = () => {};
    const trial = createSpeakTrial({ listeners: () => [], canSave: () => !inVr, mic: async (o) => ((sound = o.onSound), { close() {}, settings: { echoCancellation: true, autoGainControl: false } }) });
    const rows = trial.rows("view");
    const row = (id: string) => rows.find((r) => r.id === `speak-trial-${id}`)!;
    const hidden = (id: string) => (row(id).hidden as () => boolean)();
    const text = (id: string) => (row(id).label as () => string)();
    expect([hidden("save"), hidden("save-what")]).toEqual([true, true]);
    await trial.start();
    for (const p of [...pieces(20, 0.5), ...pieces(3000, 1), ...pieces(20, 1.3)]) sound(p);
    expect(hidden("save")).toBe(true);
    trial.stop();
    await vi.advanceTimersByTimeAsync(10);
    expect(trial.state).toBe("done");
    expect([hidden("save"), text("save-what")]).toEqual([true, "To save the recordings as a file, leave VR first. They stay here meanwhile."]);
    row("save").act("");
    expect(saved).toEqual([]);
    inVr = false;
    expect([hidden("save"), text("save-what")]).toEqual([false, "The file holds your voice. It stays on this device until you give it to somebody."]);
    row("save").act("");
    expect(saved.map((s) => [s.name, s.blob.type])).toEqual([[RECORDINGS_NAME, "application/zip"]]);
    expect(Buffer.from(await saved[0]!.blob.arrayBuffer()).toString("latin1").replace(/\s/g, "")).toContain('"mic":{"echoCancellation":true,"autoGainControl":false}');
    expect(text("said")).toBe("Your browser is saving speech-recordings.zip. Nothing was sent.");
    trial.forget();
    expect(hidden("save")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("fetches nothing before its own row is pressed", async () => {
    const load = vi.fn(async () => listener("this page", said));
    const t = createSpeakTrial({ listeners: () => [], page: { mb: 47, load }, mic: async () => ({ close() {} }) });
    const row = t.rows("play").find((r) => r.id === "speak-trial-load")!;
    expect((row.label as () => string)()).toContain("47 MB");
    await t.start();
    t.stop();
    expect(load).not.toHaveBeenCalled();
    void row.act("");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("counts the frames that took too long against the world's usual ones", () => {
    const usual = Array.from({ length: 80 }, () => 14);
    expect(slowShare([...usual, ...Array.from({ length: 20 }, () => 28)], 14)).toBe(20);
    expect(slowShare(usual, null)).toBeNull();
  });
});
