// A world's acoustics (core acoustics.ts): what world.json may say, held to its bounds, and the room's made answer to
// a clap measured as a room's echo is measured (Schroeder's backward integration), so its decay is the one it says.
import { describe, expect, it } from "vitest";
import { acousticsProblems, cleanAcoustics, IMPULSE_MOST_SECONDS, measuredDecay, REVERB_LIMITS, roomImpulse, roomImpulseFor } from "../src/index.js";

const RATE = 48_000;

describe("a world's acoustics", () => {
  it("are a dry room unless a reverb names its decay, and each number is held to its bounds", () => {
    for (const none of [undefined, null, 4, "hall", {}, { reverb: null }, { reverb: {} }, { reverb: { decay: "long" } }, { reverb: { wet: 0.5 } }]) expect(cleanAcoustics(none), JSON.stringify(none)).toEqual({ reverb: null });
    expect(cleanAcoustics({ reverb: { decay: 4.5 } })).toEqual({ reverb: { decay: 4.5, wet: REVERB_LIMITS.wet.usual, predelay: REVERB_LIMITS.predelay.usual, tone: REVERB_LIMITS.tone.usual, way: "room" } });
    expect(cleanAcoustics({ reverb: { decay: 99, wet: 3, predelay: -1, tone: 20, way: "network" } })).toEqual({ reverb: { decay: 8, wet: 1, predelay: 0, tone: 500, way: "network" } });
    expect(cleanAcoustics({ reverb: { decay: 2, way: "cave" } }).reverb?.way).toBe("room");
  });

  it("say what a builder got wrong, rather than hold it quietly", () => {
    expect(acousticsProblems(undefined)).toEqual([]);
    expect(acousticsProblems({ reverb: { decay: 4.5, wet: 0.35, predelay: 0.03, tone: 5000, way: "room" } })).toEqual([]);
    expect(acousticsProblems({ reverb: { wet: 0.5 } })).toEqual(["acoustics.reverb.decay is needed: seconds for the echo to die away"]);
    expect(acousticsProblems({ reverb: { decay: 20, wet: 2, tone: 10, way: "cave" } })).toEqual([
      "acoustics.reverb.decay must be a number from 0.1 to 8 seconds",
      "acoustics.reverb.wet must be a number from 0 to 1",
      "acoustics.reverb.tone must be a number from 500 to 16000 hertz",
      'acoustics.reverb.way must be "room" or "network"',
    ]);
    expect(acousticsProblems("hall")).toHaveLength(1);
  });
});

describe("the room's made answer to a clap", () => {
  it("dies away as fast as its decay says, for a small room, a hall and a cathedral", () => {
    for (const decay of [0.4, 2, 4.5]) {
      const [left, right] = roomImpulse(RATE, { decay, predelay: 0, tone: 6000 });
      for (const ear of [left, right]) {
        const rt60 = measuredDecay(ear, RATE)!;
        expect(rt60, `decay ${decay}`).toBeGreaterThan(decay * 0.9);
        expect(rt60, `decay ${decay}`).toBeLessThan(decay * 1.1);
      }
    }
  });

  it("begins after its predelay, carries the energy of one full sample, differs between the ears, and is the same every time", () => {
    const [left, right] = roomImpulse(RATE, { decay: 2, predelay: 0.05, tone: 5000 });
    const pre = Math.round(0.05 * RATE);
    expect(left.length).toBe(pre + Math.round(2 * 1.2 * RATE));
    expect(left.subarray(0, pre).every((v) => v === 0)).toBe(true);
    for (const ear of [left, right]) expect(ear.reduce((s, v) => s + v * v, 0)).toBeCloseTo(1, 4);
    let same = 0;
    for (let i = pre; i < pre + 1000; i++) if (left[i] === right[i]) same++;
    expect(same).toBeLessThan(10);
    const [again] = roomImpulse(RATE, { decay: 2, predelay: 0.05, tone: 5000 });
    // One ear at a time, for a start made in pieces: the same two.
    expect(roomImpulseFor(0, RATE, { decay: 2, predelay: 0.05, tone: 5000 })).toEqual(left);
    expect(roomImpulseFor(1, RATE, { decay: 2, predelay: 0.05, tone: 5000 })).toEqual(right);
    expect(again).toEqual(left);
  });

  it("is never longer than its most, and a dulled one is duller later on", () => {
    expect(roomImpulse(RATE, { decay: 8, predelay: 0.2, tone: 6000 })[0].length).toBe(Math.round(0.2 * RATE) + IMPULSE_MOST_SECONDS * RATE);
    // How far each sample is from the one before it: a duller sound changes more slowly.
    const [ear] = roomImpulse(RATE, { decay: 3, predelay: 0, tone: 8000 });
    const roughness = (from: number, to: number) => {
      let d = 0;
      let e = 0;
      for (let i = from + 1; i < to; i++) {
        d += (ear[i]! - ear[i - 1]!) ** 2;
        e += ear[i]! ** 2;
      }
      return d / e;
    };
    expect(roughness(Math.round(2.8 * RATE), Math.round(3.4 * RATE))).toBeLessThan(roughness(0, Math.round(0.6 * RATE)));
  });
});
