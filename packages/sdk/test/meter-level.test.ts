// How loud a voice's meter is (presence.ts): read for every voice in the room every frame, so a plain loop.
import { describe, expect, it } from "vitest";
import { meterLevel } from "../src/presence.js";

describe("a meter's level", () => {
  it("is the root mean square of its samples, as the reduce it replaced said", () => {
    const samples = Float32Array.from({ length: 512 }, (_, i) => Math.sin(i * 0.37) * 0.5 + Math.cos(i * 1.3) * 0.1);
    const was = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    expect(meterLevel(samples)).toBeCloseTo(was, 12);
  });
  it("is half the square root of two of a full sine's height, and nothing for silence or no samples", () => {
    const sine = Float32Array.from({ length: 512 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * i * 8) / 512));
    expect(meterLevel(sine)).toBeCloseTo(0.5 / Math.SQRT2, 6);
    expect(meterLevel(new Float32Array(512))).toBe(0);
    expect(meterLevel(new Float32Array(0))).toBe(0);
  });
});
