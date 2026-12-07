// A door's light from its own picture (door-glow.ts): the average lifted to a light colour, never dark, never muddy,
// and a near-grey picture a soft white.
import { describe, expect, it } from "vitest";
import { doorGlowOf } from "../src/door-glow.js";

const hsl = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  return { l, s };
};

describe("a door's light from its picture", () => {
  it("lifts a nearly black picture to a light colour in its own hue (the Cathedral's is nearly black)", () => {
    const glow = doorGlowOf([0.004, 0.002, 0.006])!;
    const { l, s } = hsl(glow);
    expect(l).toBeGreaterThan(0.54);
    expect(s).toBeGreaterThanOrEqual(0.34);
    // Its hue kept: more blue and red than green.
    expect(parseInt(glow.slice(3, 5), 16)).toBeLessThan(parseInt(glow.slice(5, 7), 16));
  });
  it("never muddies a dim colour, and never over-saturates a bright one", () => {
    expect(hsl(doorGlowOf([0.05, 0.03, 0.01])!).s).toBeGreaterThanOrEqual(0.34);
    expect(hsl(doorGlowOf([1, 0, 0])!).s).toBeLessThanOrEqual(0.91);
    expect(hsl(doorGlowOf([1, 1, 1])!).l).toBeLessThanOrEqual(0.81);
  });
  it("keeps a near-grey picture grey: a soft white", () => {
    const { s, l } = hsl(doorGlowOf([0.2, 0.2, 0.21])!);
    expect(s).toBeLessThan(0.09);
    expect(l).toBeGreaterThan(0.6);
  });
  it("is null for anything that isn't three numbers", () => {
    expect(doorGlowOf([1, 2])).toBeNull();
    expect(doorGlowOf([0, Number.NaN, 0])).toBeNull();
    expect(doorGlowOf("red" as unknown as number[])).toBeNull();
  });
});
