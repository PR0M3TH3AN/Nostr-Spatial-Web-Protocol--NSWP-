import { expect, it } from "vitest";
import { grow, recipes } from "../src/plant-recipe.js";

const palm = recipes.coconut, seeds = Array.from({ length: 40 }, (_, i) => i);
const list = (seed: number, detail: 0 | 1 | 2 = 2) => Array.from(grow(palm, seed, detail).getAttribute("position").array);
/** The crown's middle: where the last ring of the stem is. */
const top = (seed: number, detail: 0 | 1 | 2) => {
  const p = grow(palm, seed, detail).getAttribute("position"), [sides, rings] = [[4, 3], [6, 6], [9, 12]][detail];
  let x = 0, y = 0, z = 0;
  for (let j = 0; j < sides; j++) { const i = rings * (sides + 1) + j; x += p.getX(i) / sides; y += p.getY(i) / sides; z += p.getZ(i) / sides; }
  return [x, y, z];
};

it("grows the same palm from the same seed, and another from every other", () => {
  expect(list(7)).toEqual(list(7));
  expect(new Set(seeds.map((s) => list(s).slice(-9).join())).size).toBe(seeds.length);
});

it("has a real palm's height and spread", () => {
  for (const s of seeds) {
    const p = list(s), high = Math.max(...p.filter((_, i) => i % 3 === 1)), low = Math.min(...p.filter((_, i) => i % 3 === 1));
    expect(high).toBeGreaterThan(11); expect(high).toBeLessThan(25); expect(low).toBeGreaterThan(-0.6);
    expect(p.every(Number.isFinite)).toBe(true);
  }
});

it("keeps its stem in one place at every distance, for fewer triangles", () => {
  for (const s of seeds) {
    const near = top(s, 2);
    for (const d of [0, 1] as const) top(s, d).forEach((v, i) => expect(v).toBeCloseTo(near[i], 1));
    const count = ([0, 1, 2] as const).map((d) => grow(palm, s, d).index!.count / 3);
    expect(count[2]).toBeLessThan(1500); expect(count[1]).toBeLessThan(450); expect(count[0]).toBeLessThan(260);
  }
});
