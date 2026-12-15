import { it, expect } from "vitest";
import { RangerRadio, newRanger, shuffleVoice, readRanger } from "../src/ranger.js";
import { layout, studio } from "../src/voxel/studio.js";

it("greets once and only rearms a warning after a confirmed refill", () => {
  const r = new RangerRadio();
  expect(r.approach(false)).toBe(false);
  expect(r.approach(true)).toBe(true);
  expect(r.approach(true)).toBe(false);
  expect(r.low(25, false)).toBe(false);
  expect(r.low(26, true)).toBe(false);
  expect(r.low(25, true)).toBe(true);
  expect(r.low(24, true)).toBe(false);
  r.refill(false);
  expect(r.low(10, true)).toBe(false);
  r.refill(true);
  expect(r.low(25, true)).toBe(true);
});
it("stores resolved values, respects locks and rejects non-data options", () => {
  const r = newRanger();
  const voice = shuffleVoice(r.voice, new Set(["pitch"]), () => 0);
  expect(voice.pitch).toBe(r.voice.pitch);
  expect(voice.shape).toBe(0);
  expect(layout({ ...studio(), ranger: { ...r, voice } }).ranger?.voice).toEqual(voice);
  for (const invalid of [
    { pitch: NaN },
    { pace: 1000 },
    { shape: -1 },
    { engine: "https://host" },
    { url: "requested" },
    { language: "unknown" },
  ])
    expect(() => readRanger({ ...r, voice: { ...voice, ...invalid } })).toThrow();
  for (const greeting of ["<code>", " ", "X".repeat(121), "a\nB"])
    expect(() => readRanger({ ...r, greeting })).toThrow();
});
