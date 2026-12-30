// The dog's coat and people's clothes close by: inside the limits, whole, and with nothing bare in a crease.
import { expect, it } from "vitest";
import { chrCoatAt, chrFurLimit, chrPelt } from "../src/character-fur.js";
import { chrDress } from "../src/character-cloth.js";
import { figure } from "../src/figure-index.js";

const triangles = (p: { level: { index: ArrayLike<number> } }) => p.level.index.length / 3;
it.each([["dog", 3], ["dog", 6], ["wolf", 6]] as const)("%s with %i layers of fur stays inside what an animal may have", (who, skins) => {
  const f = figure(who), pelt = chrPelt(f, skins)!, finest = f.levels[0].index.length / 3;
  for (const tier of [0, 1] as const) {
    const all = triangles(pelt.body[tier]) + triangles(pelt.skin[tier]);
    expect(all).toBeLessThanOrEqual(chrFurLimit[tier]);
    for (const p of [pelt.body[tier], pelt.skin[tier]]) {
      const points = p.level.surface.length;
      expect([p.extra.length, p.other.length, p.level.position.length]).toEqual([7 * points, 4 * points, 3 * points]);
      expect(p.extra.every(Number.isFinite)).toBe(true);
      expect(Math.max(...p.level.index)).toBeLessThan(points);
    }
  }
  expect(triangles(pelt.skin[0])).toBeGreaterThan(0.35 * finest);
  // The layers stand at as many heights as were asked for, and none reaches past the tips.
  const high = new Set<number>(), { extra } = pelt.skin[0];
  for (let i = 6; i < extra.length; i += 7) high.add(Math.round(extra[i] * 1000));
  expect(high.size).toBe(skins);
  expect(Math.max(...high)).toBeLessThan(1000);
});
it("mixes hairs where two colours meet, at most half and half, and only there", () => {
  const { other } = chrPelt(figure("dog"))!.skin[0], part = Array.from({ length: other.length / 4 }, (_, i) => other[4 * i + 3]);
  expect(Math.max(...part)).toBeGreaterThan(90);
  expect(Math.max(...part)).toBeLessThanOrEqual(128);
  expect(part.filter((v) => !v).length).toBeGreaterThan(0.2 * part.length);
});
it("a coat is as long as its places say: short on the legs, long on the chest and the tail", () => {
  const length = (x: number, y: number, z: number) => chrCoatAt([x, y, z]).length;
  expect(length(105, 150, 180)).toBeLessThan(12);
  expect(length(0, 385, 360)).toBeGreaterThan(40);
  expect(length(28, 300, -500)).toBeGreaterThan(50);
  // Left and right alike.
  expect(chrCoatAt([-130, 430, -40]).way[0]).toBeCloseTo(-chrCoatAt([130, 430, -40]).way[0]);
});
it("nobody without a coat gets one, and clothes keep every triangle", () => {
  const f = figure("villager");
  expect(chrPelt(f)).toBeUndefined();
  for (const level of f.levels.slice(0, 2)) expect(triangles(chrDress(f, level))).toBe(level.index.length / 3);
});
