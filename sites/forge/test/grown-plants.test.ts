import { expect, it } from "vitest";
import { flora, isGrown, species, tallness } from "../src/flora.js";
import { template } from "../src/planting.js";
import { pictures } from "../src/plant-card-worker.js";
import { prepareRoots } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import { formatNeeded } from "../src/voxel/recipe.js";
import type { Plant, Studio } from "../src/voxel/studio.js";

it("stands after the older plants, whose places packed rows count by", () => {
  expect(species.slice(0, 7)).toEqual(["oak", "pine", "grass", "fern", "coconut", "treefern", "banana"]);
});
it("needs a world format of its own, also when only its design is saved", () => {
  const world = (s: Partial<Studio>) => formatNeeded({ blocks: [], lights: [], ...s } as unknown as Studio);
  expect(world({ plants: [{ kind: "coconut", x: 0, z: 0 }] })).toBe(13);
  expect(world({ paint: { ...original, garden: { coconut: { seed: 5 } } } })).toBe(13);
  expect(world({ plants: [{ kind: "pine", x: 0, z: 0 }] })).toBe(0);
});
it("is a real palm's size, and nearer shapes of one seed stand where the farther ones do", () => {
  for (const seed of [359, 582, 805]) {
    const tops = ([2, 1, 0] as const).map((d) => { const g = template("coconut", { seed }, d); g.computeBoundingBox(); return g.boundingBox!.max.y; });
    expect(tops[0]).toBeGreaterThan(9); expect(tops[0]).toBeLessThan(24);
    for (const top of tops) expect(Math.abs(top - tops[0])).toBeLessThan(1.6);
  }
  expect(template("coconut", undefined, 2).index!.count / 3).toBeLessThan(1500);
  expect(template("coconut", undefined, 1).index!.count / 3).toBeLessThan(420);
  expect(template("coconut", undefined, 0).index!.count / 3).toBeLessThan(200);
});
it("follows the artist's height, spread, lean and colour", () => {
  const plain = template("coconut", { seed: 7 }), made = template("coconut", { seed: 7, height: 140, spread: 75, lean: 20, hue: -30 });
  const p = plain.getAttribute("position"), q = made.getAttribute("position");
  for (let i = 0; i < p.count; i += 37) {
    expect(q.getY(i)).toBeCloseTo(1.4 * p.getY(i), 4);
    expect(q.getX(i)).toBeCloseTo(0.75 * p.getX(i) + 0.2 * Math.max(0, q.getY(i)), 4);
  }
  expect(made.getAttribute("color").array).not.toEqual(plain.getAttribute("color").array);
  expect(template("coconut", { density: 6 }).index!.count).toBeGreaterThan(template("coconut", { density: 2 }).index!.count);
});
it("grows a grove from four shapes, with a trunk as high as the palm to walk around", () => {
  const plants: Plant[] = Array.from({ length: 60 }, (_, i) => ({ kind: "coconut", x: i * 5000 - 150000, z: (i % 7) * 6000 }));
  const { rows, designs } = prepareRoots(plants, undefined, () => true, original, 24);
  expect(designs.length).toBe(4);
  expect(designs.reduce((n, d) => n + d.count, 0)).toBe(60);
  expect(rows[10]).toBeCloseTo(rows[4] * 2.35 * tallness("coconut"), 6);
  expect(flora.coconut.height * 0.78 * tallness("oak")).toBeGreaterThan(9);
});
it("has a far picture that no side leaves empty", () => {
  const card = pictures({ kind: "coconut", form: { seed: 359 } }, 32);
  for (const [l, b, r, t] of card.boxes) { expect(r - l).toBeGreaterThan(0.5); expect(t - b).toBeGreaterThan(0.5); }
});
it("grows every kind within its triangles, and different kinds differ", () => {
  for (const kind of species.filter(isGrown)) {
    const count = ([2, 1, 0] as const).map((d) => template(kind, undefined, d).index!.count / 3);
    expect(count[0]).toBeLessThan(1500); expect(count[1]).toBeLessThan(420); expect(count[2]).toBeLessThan(200);
    expect(count[1]).toBeLessThan(count[0]); expect(count[2]).toBeLessThan(count[1]);
    const g = template(kind); g.computeBoundingBox();
    expect(g.boundingBox!.max.y / flora[kind].height).toBeGreaterThan(0.6); expect(g.boundingBox!.max.y / flora[kind].height).toBeLessThan(1.9);
    const uv = g.getAttribute("uv").array;
    for (let i = 0; i < uv.length; i += 2) { expect(uv[i]).toBeGreaterThanOrEqual(0); expect(uv[i]).toBeLessThanOrEqual(1); }
  }
});
