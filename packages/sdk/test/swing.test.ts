// What is held, swung, in a headset (swing.ts; docs/plans/intent-in-every-mode.md, step 4).
import { describe, expect, it } from "vitest";
import { isBlocking, STRIKE_LEAST, strikeOf } from "../src/swing.js";

describe("a block: held across the front of the body", () => {
  const eyes = [0, 1.6, 0] as const;
  const ahead = [0, 0, -1] as const;
  it("is a thing held level across the chest, a forearm ahead", () => {
    expect(isBlocking(eyes, ahead, [0, 1.2, -0.35], [1, 0, 0])).toBe(true);
    // Either way along it, and a little tilted (20 degrees).
    expect(isBlocking(eyes, ahead, [0, 1.2, -0.35], [-Math.cos(0.35), Math.sin(0.35), 0])).toBe(true);
  });
  it("is not one held pointing ahead, upright, behind, too low or too far", () => {
    expect(isBlocking(eyes, ahead, [0, 1.2, -0.35], [0, 0, -1])).toBe(false);
    expect(isBlocking(eyes, ahead, [0, 1.2, -0.35], [0.2, 1, 0])).toBe(false);
    expect(isBlocking(eyes, ahead, [0, 1.2, 0.3], [1, 0, 0])).toBe(false);
    expect(isBlocking(eyes, ahead, [0, 0.4, -0.35], [1, 0, 0])).toBe(false);
    expect(isBlocking(eyes, ahead, [0, 1.2, -1.2], [1, 0, 0])).toBe(false);
  });
  it("turns with the head: facing +x, across is along z", () => {
    expect(isBlocking(eyes, [1, -0.3, 0], [0.35, 1.2, 0], [0, 0, 1])).toBe(true);
    expect(isBlocking(eyes, [1, -0.3, 0], [0.35, 1.2, 0], [1, 0, 0])).toBe(false);
  });
});

describe("a strike: what is held meeting something fast enough", () => {
  it("is its speed where it met, by the clock", () => {
    const s = strikeOf([0, 1, 0], [0, 1, -0.06], 1 / 60, [0, 1, -0.08]);
    expect(s?.speed).toBeCloseTo(3.6, 6);
    expect(s?.velocity[2]).toBeCloseTo(-3.6, 6);
    expect(s?.at).toEqual([0, 1, -0.08]);
  });
  it("is nothing slower than a strike, or with no time between", () => {
    expect(strikeOf([0, 1, 0], [0, 1, -0.005], 1 / 60, [0, 1, 0])).toBeNull();
    expect(STRIKE_LEAST).toBe(1);
    expect(strikeOf([0, 1, 0], [0, 1, -1], 0, [0, 1, 0])).toBeNull();
  });
});
