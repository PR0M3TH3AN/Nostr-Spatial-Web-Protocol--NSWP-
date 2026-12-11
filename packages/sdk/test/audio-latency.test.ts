import { afterEach, describe, expect, it } from "vitest";
import { heardLatency, LATENCY_MOST_S, saidLatency, setSoundNudge, soundNudge } from "../src/music.js";

afterEach(() => setSoundNudge(0));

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

/** "Sound comes late? Nudge": the visitor's own milliseconds on top of what the browser says, for one that says too little. */
describe("the visitor's nudge", () => {
  const desk = { baseLatency: 0.0107, outputLatency: 0.04 } as unknown as BaseAudioContext;
  it("is added to what the browser says, which saidLatency still gives alone", () => {
    setSoundNudge(150);
    expect(soundNudge()).toBe(150);
    expect(heardLatency(desk)).toBeCloseTo(0.2007, 6);
    expect(saidLatency(desk)).toBeCloseTo(0.0507, 6);
  });
  it("takes it down to 0 and no further, never past a second, and is kept on its step within its range", () => {
    setSoundNudge(-100);
    expect(heardLatency(desk)).toBe(0);
    setSoundNudge(400);
    expect(heardLatency({ baseLatency: 0.01, outputLatency: 0.9 } as unknown as BaseAudioContext)).toBe(LATENCY_MOST_S);
    setSoundNudge(1234);
    expect(soundNudge()).toBe(400);
    setSoundNudge(Number.NaN);
    expect(soundNudge()).toBe(0);
  });
  it("is nothing without a context: no sound, nothing to wait for", () => {
    setSoundNudge(300);
    expect(heardLatency(null)).toBe(0);
  });
});
