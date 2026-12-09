// createSounds({ fetchAfter }): no sound file is fetched before the world says it is ready (the performance session's
// slow link: in BitPortal's room, where sound may play from the start, its 19 cues, a 329 KB hum and its first piece of
// music, 1.18 MB, were fetched while the room still waited on its relays). What the kit's files are (sounds.json) is
// still read at once; a cue played before then is the one made in the browser.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSounds } from "../src/sound.js";

/** Anything asked of it is a thing that does nothing, and can be called, connected, set and started. */
const nothing = (): unknown => {
  const f = function () {} as unknown as Record<string | symbol, unknown>;
  const p: unknown = new Proxy(f, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : p),
    set: () => true,
    apply: () => p,
    construct: () => p as object,
  });
  return p;
};

/** A sound context already running (as where a browser lets the page play sound from the start). */
function runningContext(made: string[]) {
  const ctx = {
    state: "running",
    currentTime: 0,
    sampleRate: 48000,
    destination: nothing(),
    resume: () => Promise.resolve(),
    decodeAudioData: async () => ({ duration: 0.4, numberOfChannels: 1, getChannelData: () => new Float32Array(64) }),
    createBufferSource: () => {
      made.push("source");
      return nothing();
    },
  };
  return new Proxy(ctx, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => nothing()) }) as unknown as AudioContext;
}

const KIT = {
  cues: { step: ["cues/step.ogg"], press: ["cues/press.ogg"], notice: ["cues/notice.ogg"] },
  hum: "hum.ogg",
};

describe("createSounds fetches no sound file before fetchAfter", () => {
  let fetched: string[];
  let played: string[];
  beforeEach(() => {
    fetched = [];
    played = [];
    const store = new Map<string, string>();
    vi.stubGlobal("location", new URL("https://hall.example/"));
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    vi.stubGlobal(
      "Audio",
      class {
        preload = "";
        currentTime = 0;
        duration = NaN;
        canPlayType = () => "probably";
        addEventListener() {}
        pause() {}
        removeAttribute() {}
        play() {
          return Promise.resolve();
        }
        set src(s: string) {
          played.push(new URL(s, "https://hall.example/").pathname);
        }
      },
    );
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const path = new URL(String(input), "https://hall.example/").pathname;
      fetched.push(path);
      if (path === "/sounds/kit/sounds.json") return new Response(JSON.stringify(KIT), { status: 200 });
      return new Response(new Uint8Array(64), { status: 200 });
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  };

  it("waits for it: only sounds.json, then the cues, the hum and the music once it settles", async () => {
    const made: string[] = [];
    let open = () => {};
    const ready = new Promise<void>((r) => (open = r));
    const sounds = createSounds({ context: runningContext(made), kit: "/sounds/kit/", theme: { music: ["/sounds/room-b.ogg"] }, fetchAfter: ready });
    await settle();
    expect(fetched).toEqual(["/sounds/kit/sounds.json"]);
    expect(played).toEqual([]);
    // A cue played now is heard: the one made in the browser (no file's buffer is played).
    sounds.play("notice");
    expect(made).toEqual([]);
    open();
    await settle();
    expect(fetched.filter((p) => p.startsWith("/sounds/kit/cues/")).sort()).toEqual(["/sounds/kit/cues/notice.ogg", "/sounds/kit/cues/press.ogg", "/sounds/kit/cues/step.ogg"]);
    expect(played).toEqual(expect.arrayContaining(["/sounds/kit/hum.ogg", "/sounds/room-b.ogg"]));
    sounds.dispose();
  });

  it("one that fails still lets them come", async () => {
    const sounds = createSounds({ context: runningContext([]), kit: "/sounds/kit/", theme: { music: ["/sounds/room-b.ogg"] }, fetchAfter: Promise.reject(new Error("the world couldn't start")) });
    await settle();
    expect(fetched).toContain("/sounds/kit/cues/step.ogg");
    expect(played).toContain("/sounds/room-b.ogg");
    sounds.dispose();
  });

  it("left out, they are fetched at once where sound may play (as before)", async () => {
    const sounds = createSounds({ context: runningContext([]), kit: "/sounds/kit/", theme: { music: ["/sounds/room-b.ogg"] } });
    await settle();
    expect(fetched).toContain("/sounds/kit/cues/step.ogg");
    expect(played).toEqual(expect.arrayContaining(["/sounds/kit/hum.ogg", "/sounds/room-b.ogg"]));
    sounds.dispose();
  });
});
