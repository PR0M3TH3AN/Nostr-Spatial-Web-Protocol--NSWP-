import { describe, expect, it } from "vitest";
import { heardLatency, LATENCY_MOST_S } from "../src/music.js";

/** How long a sound takes to reach the visitor's ears, as the browser says (the figures wait for it). */
describe("heardLatency", () => {
  it("is the graph's block and the way out to the speakers, added", () => {
    expect(heardLatency({ baseLatency: 0.0107, outputLatency: 0.04 } as unknown as BaseAudioContext)).toBeCloseTo(0.0507, 6);
    // Bluetooth: far more.
    expect(heardLatency({ baseLatency: 0.01, outputLatency: 0.22 } as unknown as BaseAudioContext)).toBeCloseTo(0.23, 6);
  });
  it("is 0 where the browser says nothing, or nonsense, and never more than a second", () => {
    expect(heardLatency(null)).toBe(0);
    expect(heardLatency({} as BaseAudioContext)).toBe(0);
    expect(heardLatency({ baseLatency: NaN, outputLatency: -1 } as unknown as BaseAudioContext)).toBe(0);
    expect(heardLatency({ baseLatency: "0.1", outputLatency: Infinity } as unknown as BaseAudioContext)).toBe(0);
    expect(heardLatency({ baseLatency: 0.5, outputLatency: 4 } as unknown as BaseAudioContext)).toBe(LATENCY_MOST_S);
  });
});
