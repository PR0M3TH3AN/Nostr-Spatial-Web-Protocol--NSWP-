// A landing sounds as a jump does (the owner, 2026-12-17: "there is a sound when landing that doesent sound right. Can we
// make the landing sound the same as the jumping sound"): two footsteps back to back, a little louder (`JUMP_STEPS`).
// Heard where a jump lands (jump.ts) and where a long move at once lands (`moved`). A world's own `land` still wins;
// one that silenced `land` or its steps stays silent. What is checked is what the sound context is asked to make.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSounds, type Sounds } from "../src/sound.js";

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

/** A running context that counts every node it is asked to make, and whose time is set by the test. */
function context() {
  const made = { n: 0 };
  const ctx = { state: "running", currentTime: 10, sampleRate: 48000, destination: nothing(), resume: () => Promise.resolve() };
  const proxy = new Proxy(ctx, {
    get: (t, k) => {
      if (k in t) return (t as Record<string | symbol, unknown>)[k];
      if (typeof k === "string" && k.startsWith("create"))
        return () => {
          made.n++;
          return nothing();
        };
      return () => nothing();
    },
  }) as unknown as AudioContext & { currentTime: number };
  return { ctx: proxy, made, at: (s: number) => void ((ctx as { currentTime: number }).currentTime = s) };
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("location", new URL("https://hall.example/"));
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
});
afterEach(() => vi.unstubAllGlobals());

/** How many nodes one thing done makes, each from a fresh set of sounds at a fresh moment. */
function makes(theme: Record<string, unknown>, act: (s: Sounds) => void): number {
  const c = context();
  const sounds = createSounds({ context: c.ctx, theme: { music: null, ...theme } } as never);
  const before = c.made.n;
  act(sounds);
  return c.made.n - before;
}

describe("a landing", () => {
  it("is the jump's own sound, where a jump lands and where a long move at once lands", () => {
    const jump = makes({}, (s) => s.jumped());
    expect(jump).toBeGreaterThan(0);
    expect(makes({}, (s) => s.landed())).toBe(jump);
    expect(makes({}, (s) => s.moved(2))).toBe(jump);
    // Not the old landing cue.
    expect(makes({}, (s) => s.play("land"))).not.toBe(jump);
  });

  it("is heard once for a landing said twice in a moment (the jump's own and a long move's)", () => {
    const c = context();
    const sounds = createSounds({ context: c.ctx, theme: { music: null } } as never);
    const before = c.made.n;
    sounds.landed();
    const once = c.made.n - before;
    c.at(10.05);
    sounds.moved(2);
    expect(c.made.n - before).toBe(once);
  });

  it("is the world's own land sound where it named one, and silent where it silenced land or its steps", () => {
    expect(makes({ cues: { land: null } }, (s) => s.landed())).toBe(0);
    expect(makes({ cues: { step: null } }, (s) => s.landed())).toBe(0);
    expect(makes({ cues: { step: null } }, (s) => s.moved(2))).toBe(0);
  });
});

describe("a crowd of loud ones", () => {
  it("sounds twelve at once at most: the quietest and oldest gives way, and one quieter than all of them isn't begun", () => {
    const begun: { gain: number; stopped: boolean }[] = [];
    const c = context();
    const ctx = new Proxy(c.ctx, {
      get: (t, k) => {
        if (k !== "createBufferSource") return (t as unknown as Record<string | symbol, unknown>)[k];
        return () => {
          const one = { gain: 0, stopped: false };
          return { playbackRate: {}, connect: () => {}, start: () => void begun.push(one), stop: () => void (one.stopped = true), one };
        };
      },
    });
    const sounds = createSounds({ context: ctx, theme: { music: null } } as never);
    const loud = { buffer: {} as AudioBuffer, gain: 0.7 };
    for (let i = 0; i < 12; i++) sounds.playForeign(loud, { distance: 5 }, { gain: i === 4 ? 0.3 : 0.6, crowd: true });
    expect([begun.length, begun.filter((x) => x.stopped).length]).toEqual([12, 0]);
    sounds.playForeign(loud, undefined, { crowd: true });
    expect(begun.findIndex((x) => x.stopped)).toBe(4);
    sounds.playForeign(loud, { distance: 200 }, { gain: 0.05, crowd: true });
    expect([begun.length, begun.filter((x) => x.stopped).length]).toEqual([13, 1]);
    // Those not of the crowd are never counted among them.
    sounds.playForeign(loud);
    expect([begun.length, begun.filter((x) => x.stopped).length]).toEqual([14, 1]);
  });
});
