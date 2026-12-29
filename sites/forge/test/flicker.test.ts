import { expect, it } from "vitest";
import { cleanPattern, comforts, flickerLevel, flickers, LampLevels, LEAST, tooFast, type Comfort, type Flicker } from "../src/flicker.js";

/** The most flashes (there and back, by a fifth of the lamp's light or more) in any one second. */
function flashes(kind: Flicker, comfort: Comfort, typed = "m") {
  const turns: number[] = [], step = 1 / 72;
  let low = Infinity, high = -Infinity, rising: boolean | undefined;
  for (let t = 0; t < 75; t += step) {
    const v = flickerLevel(kind, t, comfort, typed);
    if (rising === undefined) { low = Math.min(low, v); high = Math.max(high, v); }
    if (rising !== true && v - low >= .2) { rising = true; turns.push(t); high = v; }
    else if (rising !== false && high - v >= .2) { rising = false; turns.push(t); low = v; }
    if (rising === true) { if (v > high) high = v; low = high; } else if (rising === false) { if (v < low) low = v; high = low; }
  }
  let most = 0;
  for (let i = 0, j = 0; i < turns.length; i++) { while (turns[i]! - turns[j]! >= 1) j++; most = Math.max(most, (i - j + 1) / 2); }
  return most;
}

it("shows everybody the same light at the same moment, and the same again a minute later", () => {
  for (const kind of flickers) for (const t of [3.21, 6.55, 1798416000.4]) expect(flickerLevel(kind, t, "full", "amz")).toBe(flickerLevel(kind, t, "full", "amz"));
  for (const kind of ["tube", "candle", "pulse"] as const) expect(flickerLevel(kind, 1798416006.5, "full")).toBeCloseTo(flickerLevel(kind, 1798416066.5, "full"), 3);
});
it("never flashes more than three times a second, whatever is typed", () => {
  for (const comfort of comforts) for (const kind of ["tube", "candle", "pulse"] as const) expect(flashes(kind, comfort), kind + " " + comfort).toBeLessThanOrEqual(3);
  for (const typed of ["az", "aazz", "azz", "aaazzz", "aaaazzzz", "amamamam", "zzazzazaaz", "mmamammmmammamamaaamammma", "a".repeat(60) + "zazazazazaz"])
    for (const comfort of comforts) expect(flashes("own", comfort, typed), typed.slice(0, 20) + " " + comfort).toBeLessThanOrEqual(3);
});
it("holds that for patterns nobody thought of", () => {
  let seed = 5;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 60; i++) {
    const typed = Array.from({ length: 2 + roll(30) }, () => String.fromCharCode(97 + (roll(2) ? roll(26) : roll(2) * 25))).join("");
    for (const comfort of ["gentle", "full"] as const) expect(flashes("own", comfort, typed), typed + " " + comfort).toBeLessThanOrEqual(3);
  }
});
it("is softer unless asked otherwise, and steady for somebody who wants none", () => {
  const range = (c: Comfort) => { const v = Array.from({ length: 1200 }, (_, i) => flickerLevel("tube", i / 100, c)); return Math.max(...v) - Math.min(...v); };
  expect(range("full")).toBeGreaterThan(.8);
  expect(range("gentle")).toBeLessThan(.65);
  expect(range("off")).toBe(0);
  expect(flickerLevel("tube", 10.8)).toBe(flickerLevel("tube", 10.8, "gentle"));
});
it("never puts a lamp quite out: that would work its shadows out again", () => {
  for (let t = 0; t < 30; t += .05) for (const kind of flickers) expect(flickerLevel(kind, t, "full", "a")).toBeGreaterThanOrEqual(LEAST);
});
it("takes only letters, and says which pattern is too fast", () => {
  expect(cleanPattern(" Mm-A9z! ")).toBe("mmaz");
  expect(cleanPattern("")).toBe("m");
  expect(cleanPattern("a".repeat(500))).toHaveLength(120);
  expect(tooFast("az")).toBe(true);
  expect(tooFast("mmmmmmmmmmammmmmmmmm")).toBe(false);
});
it("multiplies a lamp once, also when the Forge doesn't set it again", () => {
  const levels = new LampLevels(), lamp = { intensity: 30 };
  levels.set(lamp, .5); levels.set(lamp, .5);
  expect(lamp.intensity).toBe(15);
  levels.set(lamp, 1);
  expect(lamp.intensity).toBe(30);
  lamp.intensity = 12; levels.set(lamp, .5);
  expect(lamp.intensity).toBe(6);
});
