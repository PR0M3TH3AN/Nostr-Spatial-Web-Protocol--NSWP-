import { expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { flora, isGrown, isLow, species, tallness } from "../src/flora.js";
import { Planting, template } from "../src/planting.js";
import { column, frondAtlas, leaves } from "../src/plant-recipe.js";
import { Wind } from "../src/wind.js";
import { pictures } from "../src/plant-card-worker.js";
import { prepareRoots } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import { formatNeeded } from "../src/voxel/recipe.js";
import type { Plant, Studio } from "../src/voxel/studio.js";

it("stands after the older plants, whose places packed rows count by", () => {
  expect(species.slice(0, 7)).toEqual(["oak", "pine", "grass", "fern", "coconut", "treefern", "banana"]);
  expect(species.slice(7,11)).toEqual(["swordfern", "longgrass", "elephantear", "bamboo"]);
});
it("needs a world format of its own, also when only its design is saved", () => {
  const world = (s: Partial<Studio>) => formatNeeded({ blocks: [], lights: [], ...s } as unknown as Studio);
  expect(world({ plants: [{ kind: "coconut", x: 0, z: 0 }] })).toBe(13);
  expect(world({ paint: { ...original, garden: { coconut: { seed: 5 } } } })).toBe(13);
  for (const kind of species.filter(isGrown)) expect(world({ plants: [{ kind, x: 0, z: 0 }] })).toBe(13);
  expect(world({ plants: [{ kind: "pine", x: 0, z: 0 }, { kind: "fern", x: 0, z: 0 }, { kind: "grass", x: 0, z: 0 }] })).toBe(0);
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

const ground = species.filter((kind) => isGrown(kind) && isLow(kind));
/** How high, how wide and how light a plant is, the lightness by the area of its leaves. */
function measure(kind: (typeof species)[number], seed: number, detail: 0 | 1 | 2) {
  const g = template(kind, { seed }, detail), p = g.getAttribute("position"), c = g.getAttribute("color"), index = g.index!.array;
  g.computeBoundingBox();
  let area = 0, light = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, d] = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(p, index[i + j])), size = b.sub(a).cross(d.sub(a)).length();
    area += size; light += (size * (c.getY(index[i]) + c.getY(index[i + 1]) + c.getY(index[i + 2]))) / 3;
  }
  const { min, max } = g.boundingBox!;
  return { triangles: index.length / 3, high: max.y, low: min.y, wide: Math.max(max.x - min.x, max.z - min.z), light: light / area };
}
it("covers the ground in few triangles, and is as high, as wide and as light far away as close by", () => {
  expect(ground).toEqual(["swordfern", "longgrass", "elephantear"]);
  const most = { swordfern: [90, 30, 12], longgrass: [90, 36, 12], elephantear: [160, 60, 12] } as Record<string, number[]>;
  const tall = { swordfern: [0.6, 1.2], longgrass: [0.4, 0.9], elephantear: [1, 2] } as Record<string, number[]>;
  for (const kind of ground) for (let seed = 0; seed < 999; seed += 37) {
    const [near, middle, far] = ([2, 1, 0] as const).map((d) => measure(kind, seed, d));
    [near, middle, far].forEach((m, i) => expect(m.triangles).toBeLessThanOrEqual(most[kind][i]));
    expect(near.high).toBeGreaterThan(tall[kind][0]); expect(near.high).toBeLessThan(tall[kind][1]);
    for (const m of [middle, far]) {
      expect(Math.abs(m.high / near.high - 1)).toBeLessThan(0.25);
      expect(m.wide / near.wide).toBeGreaterThan(0.6); expect(m.wide / near.wide).toBeLessThan(1.35);
      expect(Math.abs(m.light / near.light - 1)).toBeLessThan(0.16);
    }
  }
});
it("has a picture of every low plant for the shelf", () => {
  for (const kind of ground) expect(pictures({ kind }, 64, 32).data.some((v, i) => i % 4 === 3 && v > 0), kind).toBe(true);
});
it("sways as a low plant with its foot held, and takes its coarser shapes with distance", () => {
  for (const kind of ground) {
    const g = template(kind), p = g.getAttribute("position"), flex = g.getAttribute("forgeFlex");
    for (let i = 0; i < p.count; i++) { expect(flex.getY(i)).toBe(-1); if (p.getY(i) <= 0) expect(flex.getX(i)).toBe(0); }
    const b = new Planting(new Group(), new Wind(), new Vector3(0, 1.6, 0));
    b.apply([{ kind, x: 0, z: 2000 }, { kind, x: 0, z: 15000 * flora[kind].height }, { kind, x: 0, z: 60000 }], () => 0, original, () => true);
    b.viewer(0, 0, false, 1.6, new Vector3(0, 1.6, 0), 0.01);
    expect([...b.batches.values()].filter((m) => m.count).map((m) => m.userData.detail).sort()).toEqual([0, 1, 2]);
    expect(new Set([...b.batches.values()].map((m) => m.material)).size).toBe(1);
    expect([...b.batches.values()].some((m) => m.castShadow)).toBe(false);
  }
});
it("stands two shapes of a low plant side by side, and a clump you walk around", () => {
  const plants = (kind: Plant["kind"]): Plant[] => Array.from({ length: 80 }, (_, i) => ({ kind, x: i * 700 - 28000, z: (i % 9) * 900 }));
  expect(prepareRoots(plants("swordfern"), undefined, () => true, original, 24).designs.length).toBe(2);
  const { rows, designs } = prepareRoots(plants("bamboo"), undefined, () => true, original, 24);
  expect(designs.length).toBe(4);
  expect(rows[9]).toBeCloseTo(0.45 * rows[4], 6);
});
it("grows a clump of bamboo 6 to 12 metres high from one foot", () => {
  for (let seed = 0; seed < 999; seed += 83) {
    const near = measure("bamboo", seed, 2);
    expect(near.high).toBeGreaterThan(6); expect(near.high).toBeLessThan(12); expect(near.triangles).toBeLessThan(1200);
  }
});
it("has every leaf in one picture of 2048 by 512, down to its smallest size", () => {
  const t = frondAtlas(), { data, width, height } = t.image as unknown as { data: Uint8Array; width: number; height: number };
  expect(width).toBeLessThanOrEqual(2048); expect(height).toBe(512);
  for (const leaf of leaves) {
    let solid = 0;
    const from = Math.round((column(leaf) - column.half) * width), to = Math.round((column(leaf) + column.half) * width);
    for (let y = 0; y < height; y++) for (let x = from; x < to; x++) if (data[(x + y * width) * 4 + 3]) solid++;
    expect(solid / ((to - from) * height)).toBeGreaterThan(0.15); expect(solid / ((to - from) * height)).toBeLessThan(0.9);
  }
  const sizes = t.mipmaps as unknown as { data: Uint8Array; width: number; height: number }[];
  expect(sizes[0].data).toBe(data); expect([sizes.at(-1)!.width, sizes.at(-1)!.height]).toEqual([1, 1]);
  for (const m of sizes) expect(m.data.length).toBe(m.width * m.height * 4);
});
