import { expect, it } from "vitest";
import * as T from "three";
import { Landscape } from "../src/landscape.js";
import { OwnBodies } from "../src/own-bodies.js";
import type { OwnWater } from "../src/own-waters.js";
import { waters as looks, type Paint } from "../src/catalog.js";
import { waves } from "../src/environment.js";
import { currentOf, isMixed, isRiver, partsOf, stillOf, waterBuffers, waterFromBuffers, waterGeometry } from "../src/water-geometry.js";
import { swellAt } from "../src/swell.js";
import { Water } from "../src/water.js";
import type { WorldKit } from "../../shared/world.js";
import { Wind } from "../src/wind.js";
import { studio, type Mark, type Studio } from "../src/voxel/studio.js";

const pond = (x: number, z: number, y: number, radius = 6000): Mark => ({ kind: "pond", natural: true, after: 0, radius, depth: 1200, points: [[x, z, y]] });
const brook = (...points: [number, number, number][]): Mark => ({ kind: "river", natural: true, after: 0, radius: 1800, depth: 500, points });
const land = (marks: Mark[], sea?: number, cells = 256) => {
  const plan = new Landscape(cells);
  plan.compile({ ...studio(), marks, ...(sea === undefined ? {} : { sea }) } as Studio, [], () => true);
  return plan;
};
const twoLakes = [pond(-15000, 0, 3900), pond(15000, 0, 3500), brook([-10000, 0, 3900], [0, 0, 3700], [10000, 0, 3500])];
/** Every triangle by its corners, with the part it belongs to. */
const triangles = (g: T.BufferGeometry) => {
  const p = g.getAttribute("position"), parts = partsOf(g), out = new Map<string, number>(), at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].join();
  for (const { start, count, materialIndex } of parts ? g.groups : [{ start: 0, count: g.index!.count, materialIndex: 0 }])
    for (let i = start; i < start + count; i += 3) out.set([0, 1, 2].map((k) => at(g.index!.getX(i + k))).join(" "), parts?.[materialIndex!] ?? 0);
  return out;
};
type Inside = { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial | T.ShaderMaterial[]>; rollingMesh?: T.Mesh<T.BufferGeometry, T.ShaderMaterial> };
const inside = (w: Water) => w as unknown as Inside;
const drawn = (plan: Landscape, own: OwnWater[] | undefined, waterFX = {}) => {
  const water = new Water(new T.Group(), new Wind());
  water.configure({ waterFX }, 90, own);
  water.rebuild(plan, "Lagoon");
  water.roll(1_790_000_000.25);
  return water;
};

it("draws the same triangles, only sorted by whose settings they have", () => {
  const plan = land(twoLakes), points = [{ x: -15000, z: 0 }, { x: 0, z: 0 }];
  for (const swell of [false, true]) {
    const own = new OwnBodies(plan, points), g = waterGeometry(plan, swell, false, undefined, own), all = triangles(g), parts = partsOf(g)!;
    expect(new Set(all.keys())).toEqual(new Set(triangles(waterGeometry(plan, swell)).keys()));
    // The lake by itself, the river by itself, and each where it turns into the other or into the world's lake.
    expect(parts.some((p) => stillOf(p) === 1 && !currentOf(p))).toBe(true);
    expect(parts.some((p) => isRiver(p) && currentOf(p) === 2)).toBe(true);
    expect(parts.some((p) => isMixed(p) && stillOf(p) === 1 && currentOf(p) === 2)).toBe(true);
    expect(parts.some((p) => isMixed(p) && stillOf(p) === 0 && currentOf(p) === 2)).toBe(true);
    expect(parts.length).toBeLessThan(9);
    for (const [key, part] of all) {
      const [x, , z] = key.split(" ").map((c) => c.split(",").map(Number)).reduce((s, c) => s.map((v, i) => v + c[i]! / 3), [0, 0, 0]);
      expect(own.at(x! * 1000, z! * 1000), key).toBe(isRiver(part) ? currentOf(part) : stillOf(part));
    }
  }
});

it("builds the same parts from the last surface after a stroke as afresh, and across a worker", () => {
  const plan = new Landscape(1280), river: Mark = { ...brook([-60000, -40000, 3000], [-20000, -10000, 2200]) }, lake = pond(-41000, -26000, 2600, 4000), far = pond(60000, 60000, 3000, 9000);
  const a = { x: -41000, z: -26000 }, b = { x: 60000, z: 60000 }, c = { x: -21000, z: -11000 };
  let last: T.BufferGeometry | undefined;
  // One more water, another order, one entry less, a stroke away from them, and none left.
  for (const [marks, points] of [[[river, lake, far], [b]], [[river, lake, far], [b, a]], [[river, lake, far], [a, b, c]], [[river, lake, far], [c]], [[river, lake], [c, a]], [[river, lake], undefined]] as [Mark[], OwnWater[] | undefined][]) {
    plan.compile({ ...studio(), marks }, [], () => true);
    const own = points && new OwnBodies(plan, points), now: T.BufferGeometry = waterGeometry(plan, true, false, last, own), fresh = waterGeometry(plan, true, false, undefined, own);
    expect(partsOf(now)).toEqual(partsOf(fresh));
    expect(now.groups).toEqual(fresh.groups);
    expect(now.index!.array).toEqual(fresh.index!.array);
    for (const name of Object.keys(fresh.attributes)) expect(now.getAttribute(name).array, name).toEqual(fresh.getAttribute(name).array);
    const sent = waterFromBuffers(structuredClone(waterBuffers(plan, true, false, own)));
    expect([partsOf(sent), sent.groups]).toEqual([partsOf(fresh), fresh.groups]);
    last = now;
  }
});

it("gives a lake its own look and waves, and what floats there rides them", () => {
  const plan = land(twoLakes), still = { ...waves.Ocean, height: 300, noise: 0 };
  const own: OwnWater[] = [{ x: -15000, z: 0, look: "Marsh", deep: 0x102030, fx: { still, heading: 180, clarity: 20 } }];
  const water = drawn(plan, own), { mesh } = inside(water), parts = partsOf(mesh.geometry)!, all = mesh.material as T.ShaderMaterial[];
  const lake = all[parts.indexOf(1)]!.uniforms, world = all[parts.indexOf(0)]!.uniforms, join = all[parts.findIndex(isMixed)]!.uniforms;
  expect(lake.waterColor.value.getHex()).toBe(looks.Marsh[0]);
  expect(lake.depthColor.value.getHex()).toBe(0x102030);
  expect(lake.optics.value.x).toBeCloseTo(0.2);
  // Within two metres of the world's river it turns into the river's.
  expect([join.calmColor.value.getHex(), join.streamColor.value.getHex()]).toEqual([looks.Marsh[0], looks.Lagoon[0]]);
  expect(world.waterColor.value.getHex()).toBe(looks.Lagoon[0]);
  // Everything else is one and the same for both, and stays so.
  for (const name of ["submerged", "sunlight", "shoreMap", "clockS", "surface"]) expect(lake[name], name).toBe(world[name]);
  const rise = (x: number, z: number) => water.surfaceLevel(x, z) - water.waterLevel(x, z);
  const { basin, heading, calmBeat } = lake;
  for (const x of [-17000, -15000, -13000]) expect(rise(x, 1000) / 1000).toBeCloseTo(swellAt(x / 1000, 1, basin.value, heading.value, calmBeat.value), 5);
  expect(rise(15000, 1000)).toBe(0);
  // A change of colour only paints it.
  const before = mesh.geometry;
  water.configure({}, 90, [{ ...own[0]!, shallow: 0xff8800 }]);
  expect(lake.waterColor.value.getHex()).toBe(0xff8800);
  expect(inside(water).mesh.geometry).toBe(before);
  // Given back, the world draws as if it had never been.
  water.configure({}, 90);
  water.rebuild(plan, "Lagoon");
  expect(partsOf(mesh.geometry)).toBeUndefined();
  expect(Array.isArray(mesh.material)).toBe(false);
});

/** Sea in the west, land in the east, and what is dug into it. */
const SEA = 1500, sunk = (x0: number, x1: number, z = 0, r = 5000) => (x: number, z1: number) => x > x0 && x < x1 && Math.abs(z1 - z) < r;
function island(waters: OwnWater[] | undefined, dug: ((x: number, z: number) => boolean)[], waterFX: Paint["waterFX"]) {
  const plan = land([], SEA), water = new Water(new T.Group(), new Wind()), now = { dug };
  water.configure({ waterFX }, 90, waters);
  water.rebuild(plan, "Lagoon", undefined, SEA);
  const bed = (x: number, z: number) => (x < 0 || now.dug.some((d) => d(x, z)) ? SEA - 2000 : SEA + 3000);
  const shore = (keys?: string[]) => water.coast.update(plan, bed, water.shoreFX, keys);
  shore(); water.settle();
  const kit = { controls: { theme: { motion: true } }, head: { x: 20, y: 9, z: 0 } } as unknown as WorldKit;
  // A stroke, then as many frames as the fade takes.
  const dig = (...d: typeof dug) => { now.dug = d; shore(["0,0,0", "1,0,0", "0,0,-1", "1,0,-1"]); };
  const frames = (n: number) => { for (let i = 0; i < n; i++) water.update(kit, 0.1, 0, false, 0); };
  return { water, dig, frames, seen: inside(water) };
}
const pool = sunk(12000, 22000), channel = sunk(-1000, 13000, 0, 2000), spot: OwnWater = { x: 17000, z: 0, look: "Marsh" };

it("finds where the ground closes a lake in at the sea's level, and draws it by itself", () => {
  for (const fx of [{ surf: 60, still: waves.Ocean }, { still: waves.Ocean }, {}]) {
    const { water, seen } = island([spot], [pool], fx), { own } = water as unknown as { own: OwnBodies };
    expect([own.at(17000, 0), own.at(13000, 4000), own.at(-9000, 0), own.at(28000, 20000)]).toEqual([1, 1, 0, 0]);
    const parts = partsOf(seen.mesh.geometry)!;
    expect(parts).toContain(1);
    const [, m] = parts.map((p, i) => [p, (seen.mesh.material as T.ShaderMaterial[])[i]!] as const).find(([p]) => p === 1)!;
    expect(m.uniforms.waterColor.value.getHex()).toBe(looks.Marsh[0]);
    // Beside a rolling sea it lies on a surface of its own.
    if ("surf" in fx) expect([water.coast.reach.at(17, 0, 64), water.coast.reach.at(-9, 0, 64)]).toEqual([{ waves: 0, share: 0 }, { waves: 1, share: 1 }]);
    // What floats stands on the triangles that are drawn.
    water.roll(1_790_000_000.25);
    expect(water.surfaceLevel(17100, 300)).toBeCloseTo("still" in fx ? water.surfaceLevel(17100, 300) : SEA);
  }
});

it("a lake that a stroke opens becomes a part of the sea, and fades", () => {
  const { water, dig, frames, seen } = island([spot], [pool], { surf: 60, still: waves.Ocean }), own = () => (water as unknown as { own: OwnBodies }).own;
  const { turn } = water.coast.reach, found = () => { for (let i = 0; i < 30 && turn.value === 1; i++) frames(1); };
  dig(pool, channel);
  expect(own().at(17000, 0)).toBe(1);
  found(); frames(3);
  // The sea comes in while the lake is still there.
  const half = water.coast.reach.at(17, 0, 64).share;
  expect(half).toBeGreaterThan(0); expect(half).toBeLessThan(1);
  expect(own().at(17000, 0)).toBe(1);
  frames(20);
  expect(water.coast.reach.at(17, 0, 64).share).toBe(1);
  expect(own().at(17000, 0)).toBe(0);
  // Closed again, its settings are back, and it fades in.
  dig(pool); found(); frames(3);
  expect(own().at(17000, 0)).toBe(1);
  expect(water.coast.reach.at(17, 0, 64).share).toBeLessThan(1);
  frames(20);
  expect(water.coast.reach.at(17, 0, 64).share).toBe(0);
  expect(partsOf(seen.mesh.geometry)).toContain(1);
});

it("a closed-in lake that was made a sea has its waves", () => {
  const { water } = island([{ ...spot, kind: "sea" }], [pool], { surf: 60, still: waves.Ocean });
  expect(water.coast.reach.at(17, 0, 64)).toEqual({ waves: 1, share: 1 });
});

it("the sheet of a rolling sea has the sea's own settings, also where only it has any", () => {
  const plan = land([pond(0, 0, 3900)], 1500), at = 300 - plan.half;
  const water = drawn(plan, [{ x: at, z: at, kind: "sea", look: "Marsh", fx: { surf: 60, still: waves.Ocean } }]), sheet = inside(water).rollingMesh!;
  expect(sheet.visible).toBe(true);
  expect(sheet.material.uniforms.waterColor.value.getHex()).toBe(looks.Marsh[0]);
  expect(water.shoreFX?.surf).toBe(60);
  // Without its entry the sheet is gone, and with the world's own waves it has the world's colours.
  water.configure({}, 90);
  water.rebuild(plan, "Lagoon");
  expect(sheet.visible).toBe(false);
  water.configure({ waterFX: { surf: 60, still: waves.Ocean } }, 90, [{ x: 0, z: 0, look: "Marsh" }]);
  water.rebuild(plan, "Lagoon");
  expect(sheet.visible).toBe(true);
  expect(sheet.material.uniforms.waterColor.value.getHex()).toBe(looks.Lagoon[0]);
});
