import { expect, it } from "vitest";
import { pullAt, pulledProfile, pulledRadius, pulledStrength, reaches } from "../src/brush-reach.js";

it("keeps a brush at full strength nearby and weakens it with the distance", () => {
  expect([0, 5, 12].map(pullAt)).toEqual([1, 1, 1]);
  expect(pullAt(24)).toBe(0.5);
  expect(pullAt(60)).toBeCloseTo(0.2);
});
it("lets a stroke go on to twice as far, and at least 24 m", () => {
  const goes = (from: number, to: number) => reaches(pullAt(from), pullAt(to));
  expect([goes(2, 23), goes(2, 26), goes(20, 39), goes(20, 41), goes(40, 5)]).toEqual([true, false, true, false, true]);
});
it("lowers a surface brush, narrows one without a strength, and leaves both alone nearby", () => {
  const p = { curve: "round" as const, core: 10, height: 1000, noise: 40, scale: 2000 };
  expect(pulledProfile(p, 1)).toBe(p);
  expect(pulledProfile(p, 0.2)).toEqual({ ...p, height: 200 });
  expect(pulledProfile({ ...p, height: 20 }, 0.2).height).toBe(10);
  expect([pulledRadius(6, 0.5, true), pulledRadius(6, 0.5, false), pulledRadius(0.3, 0.2, true)]).toEqual([3, 6, 0.25]);
  expect([pulledStrength(3, 1), pulledStrength(3, 0.5), pulledStrength(3, 0.2), pulledStrength(1, 0.2)]).toEqual([3, 2, 1, 1]);
});
