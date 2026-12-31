import { describe, expect, it, vi } from "vitest";
import { createBulletHeard, shotFrom, SOUND_SPEED } from "../src/bullet-heard.js";
import { BULLET_MAKING, BULLET_SOUNDS, createBulletSounds, makeBulletSound } from "../src/bullet-sounds.js";
import type { ForeignHow, ForeignSound, SoundPlace } from "../src/sound.js";

describe("the kit's sounds of a bullet", () => {
  it("are all there in two takes that differ, clip nowhere, begin at once and end in silence", () => {
    for (const name of BULLET_SOUNDS) {
      const [one, two] = [0, 1].map((take) => makeBulletSound(name, take, 16000));
      for (const wave of [one!, two!]) {
        const loud = wave.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
        expect(loud, name).toBeGreaterThan(0.05);
        expect(loud, name).toBeLessThanOrEqual(0.71);
        expect(wave.every(Number.isFinite), name).toBe(true);
        expect(Math.abs(wave.at(-1)!), name).toBe(0);
      }
      expect(one!.some((x, i) => Math.abs(x - (two![i] ?? 0)) > 0.01), name).toBe(true);
      expect(makeBulletSound(name, 0, 16000), `${name}: the same each time`).toEqual(one);
    }
  });
});

describe("making them in a page", () => {
  const context = (rate: number) => ({ sampleRate: rate, createBuffer: (_: number, length: number) => ({ length, copyToChannel: () => {} }) }) as unknown as BaseAudioContext;

  it("is done ahead in short turns, none made when it is asked for, and all of them there in the end", () => {
    const turns: (() => void)[] = [];
    vi.stubGlobal("setTimeout", (fn: () => void) => void turns.push(fn));
    // A clock that goes on by the work done: a thousandth of a millisecond for each number of a sound.
    let work = 0;
    const [exp, tanh] = [Math.exp, Math.tanh];
    const spies = [vi.spyOn(Math, "exp").mockImplementation((x) => (work++, exp(x))), vi.spyOn(Math, "tanh").mockImplementation((x) => (work++, tanh(x))), vi.spyOn(performance, "now").mockImplementation(() => work / 1000)];
    try {
      const set = createBulletSounds(context(48000));
      expect([set.get("open"), work, turns.length]).toEqual([null, 0, 0]);
      set.ready();
      set.ready();
      expect(turns).toHaveLength(1);
      let [most, n] = [0, 0];
      for (let turn; (turn = turns.shift()) && n < 9000; n++) {
        const before = work;
        turn();
        most = Math.max(most, (work - before) / 1000);
        if (n === 40) expect(set.get("switch")).not.toBeNull();
      }
      expect(n).toBeGreaterThan(50);
      // Past its time by one piece at the most, which is two such numbers for each of its 256.
      expect(most).toBeLessThanOrEqual(BULLET_MAKING.ms + 0.6);
      const before = work;
      for (const name of BULLET_SOUNDS) {
        const [one, two, three] = [set.get(name), set.get(name), set.get(name)];
        expect([one, two].includes(null), name).toBe(false);
        expect(one !== two && one === three, `${name}: its two takes in turn`).toBe(true);
      }
      expect(work).toBe(before);
    } finally {
      spies.forEach((spy) => spy.mockRestore());
      vi.unstubAllGlobals();
    }
    // Every number of every sound is counted here, and judged by a clock of its own: a busy machine only takes longer.
  }, 30_000);
});

describe("a shot from far off", () => {
  it("is late, duller and quieter, its thump left when its crack is gone", () => {
    expect(shotFrom(100).after).toBeCloseTo(0.29, 2);
    const at = [0, 10, 30, 60, 100, 200, 400].map(shotFrom);
    for (let i = 1; i < at.length; i++) {
      // By ear the shot itself is some 3 dB louder than its thump, each at its full level.
      const loud = (x: { near: number; far: number }) => Math.hypot(1.44 * x.near, x.far);
      expect(loud(at[i]!)).toBeLessThan(loud(at[i - 1]!));
      expect(at[i]!.cutoff).toBeLessThan(at[i - 1]!.cutoff);
    }
    expect([at[0]!.near, at[0]!.far]).toEqual([1, 0]);
    expect(at[4]!.far).toBeGreaterThan(at[4]!.near * 2);
    expect(shotFrom(800).far).toBe(0);
  });

  it("is heard after the bullet that goes past, and what it strikes by how far off that is", async () => {
    const played: { from: SoundPlace | undefined; how: ForeignHow }[] = [];
    const context = { sampleRate: 8000, createBuffer: () => ({ copyToChannel: () => {} }) } as unknown as BaseAudioContext;
    const ears = createBulletHeard({ context, playForeign: (_s, from, how) => void played.push({ from, how: how! }) }, () => 0.5);
    const own = { buffer: {}, gain: 0.7 } as ForeignSound;
    // Nothing of the kit's own before it is made; the item's own shot is always heard.
    ears.passes({ distance: 2, pan: 0 });
    ears.shot(own, null, "closed");
    expect(ears.said).toEqual(["shot"]);
    ears.said.length = played.length = 0;
    ears.ready();
    await vi.waitFor(() => (ears.clicks("laser"), ears.passes({ distance: 2, pan: 0 }), expect(ears.said).toEqual(expect.arrayContaining(["past", "laser"])), ears.falls("ground", null), ears.strikes("metal", { distance: 1, pan: 0 }), ears.shot(own, { distance: 100, pan: 1 }, "open"), expect(ears.said).toEqual(expect.arrayContaining(["case-soft", "metal", "far", "open"]))), 4000);
    ears.said.length = played.length = 0;
    ears.passes({ distance: 2, pan: 0 });
    ears.shot(own, { distance: 100, pan: 1 }, "open");
    ears.strikes("metal", { distance: 34.3, pan: 0 });
    expect(ears.said).toEqual(["past", "shot", "far", "open", "metal"]);
    expect(played[0]!.how.after!).toBeLessThan(played[1]!.how.after!);
    expect(played[4]!.how.after).toBeCloseTo(34.3 / SOUND_SPEED, 5);
    // This visitor's own: at once, as it is, with the place's answer; never the thump from far off.
    ears.said.length = played.length = 0;
    ears.shot(own, null, "closed");
    ears.shot(own, null, null);
    ears.falls("ground", null);
    ears.falls("water", null);
    expect(ears.said).toEqual(["shot", "closed", "shot", "case-soft"]);
    expect(played[0]!.how).toMatchObject({ after: 0, crowd: true, rate: 1 });
    expect(played[3]!.how.after).toBeCloseTo(0.6, 5);
  });
});
