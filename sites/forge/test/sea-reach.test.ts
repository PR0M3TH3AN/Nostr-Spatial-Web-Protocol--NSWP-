import * as THREE from "three";
import { expect, it } from "vitest";
import { rollingSea } from "../src/environment.js";
import { Landscape } from "../src/landscape.js";
import { besideSea, RAMP } from "../src/sea-reach.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { Water, waterGeometry } from "../src/water.js";
import { Wind } from "../src/wind.js";

const SEA = 1000, fx = rollingSea({});
type Ground = (x: number, z: number) => number;
/** A river along x from the east to the shore at x = 0 and on into the sea, `up` mm higher for every metre of land. */
const river = (up: number, radius = 1500, z = 0): Mark => ({ kind: "river", natural: true, points: [[24000, z, SEA + 24 * up], [0, z, SEA], [-6000, z, SEA - 300]], radius, depth: 500 }) as Mark;
/** Land east of x = 0, deep sea to the west, and what is cut into it. */
const coast = (...cuts: ((x: number, z: number) => number | undefined)[]): Ground => (x, z) => cuts.map((c) => c(x, z)).find((y) => y !== undefined) ?? (x < 0 ? SEA - 3000 : SEA + 4000);
const bed = (up: number, radius = 1500, at = 0) => (x: number, z: number) => x > -4000 && x < 25000 && Math.abs(z - at) < radius ? SEA + Math.max(0, x / 1000) * up - 500 : undefined;

function world(marks: Mark[], ground: Ground, half = 32000) {
  const plan = new Landscape(half / 125), s = { ...studio(), sea: SEA, marks }, water = new Water(new THREE.Group(), new Wind());
  plan.compile(s, [], () => true);
  water.configure({ waterFX: fx });
  water.rebuild(plan, "Lagoon", undefined, SEA);
  const top = { ground }, sample = (x: number, z: number) => top.ground(x, z);
  const shore = (keys?: string[]) => water.coast.update(plan, sample, fx, keys);
  shore();
  const at = (x: number, z: number) => water.coast.reach.at(x, z, half / 500);
  return { plan, water, at, shore, top };
}
const chunks = (() => { const all: string[] = []; for (let x = -4; x < 4; x++) for (let z = -4; z < 4; z++) all.push([x, 0, z].join(",")); return all; })();
/** Frames until the new state stands, and how many there were. */
const rest = (water: Water, busy = false) => { let n = 0; const { reach } = water.coast; for (; n < 400; n++) reach.step(1 / 72, SEA, water.coast, busy); return reach; };

it("lets the sea roll where it touches the map's edge, and keeps closed-in water still", () => {
  const pit = (x: number, z: number) => Math.hypot(x - 15000, z) < 4000 ? SEA - 1500 : undefined;
  const { at, water } = world([], coast(pit));
  expect(at(-10, 5)).toEqual({ waves: 1, share: 1 });
  expect(at(15, 0)).toEqual({ waves: 0, share: 1 });
  expect(water.coast.reach.parted.value).toBe(true);
  // All of it is the sea's own sheet: no river stands here.
  expect(besideSea(world([], coast(pit)).plan, SEA)).toBeUndefined();
});

it("asks nothing of the shaders on a map that is one sea", () => {
  expect(world([], coast()).water.coast.reach.parted.value).toBe(false);
});

it("takes the largest water for the sea where none touches the edge", () => {
  const { at } = world([], (x, z) => Math.hypot(x + 10000, z) < 12000 || Math.hypot(x - 20000, z) < 4000 ? SEA - 2000 : SEA + 4000);
  expect(at(-10, 0).waves).toBe(1);
  expect(at(20, 0).waves).toBe(0);
});

it("gives way to a river over a few metres, evenly, and to a waterfall on the sea's side", () => {
  for (const up of [10, 60, 400]) {
    const { at } = world([river(up)], coast(bed(up))), line = Array.from({ length: 300 }, (_, i) => at(12 - i * 0.1, 0).share);
    expect(line[0], "up the river").toBe(0);
    expect(line.at(-1), "out at sea").toBe(1);
    line.forEach((v, i) => { if (i) { expect(v, `${up} at ${i}`).toBeGreaterThanOrEqual(line[i - 1]! - 0.02); expect(v - line[i - 1]!).toBeLessThan(0.06); } });
    // Never further out than the way it takes to die down.
    expect(at(-RAMP - 3, 0).share).toBe(1);
  }
});

it("isn't calmed by a river behind a bank", () => {
  // It runs along the beach, two metres and a half inland, and never gets there.
  const along = { kind: "river", natural: true, points: [[4000, -20000, SEA + 900], [4000, 20000, SEA + 500]], radius: 1000, depth: 500 } as Mark;
  const { at } = world([along], coast((x) => Math.abs(x - 4000) < 1000 ? SEA + 200 : undefined));
  expect(at(4, 0).share).toBe(0);
  for (let z = -15; z <= 15; z++) expect(at(-1, z)).toEqual({ waves: 1, share: 1 });
});

it("leaves a stream narrower than a metre its own water all along", () => {
  for (const [side, z] of [[32000, 130], [160000, 380], [160000, 620]] as const) {
    const { at } = world([river(100, 260, z)], coast(bed(100, 260, z)), side);
    for (let x = 2; x < 23; x += 0.25) expect(at(x, z / 1000).share, `${side} ${x}`).toBeLessThan(0.02);
  }
});

it("draws the river's surface wherever the sea gives way, and nowhere else", () => {
  for (const half of [32000, 160000]) {
    const { plan, at } = world([river(60)], coast(bed(60)), half), beside = besideSea(plan, SEA)!, side = half / 500;
    const g = waterGeometry(plan, true, true), p = g.getAttribute("position"), ix = g.index!, covered = new Set<number>();
    for (let t = 0; t < ix.count; t += 3) {
      const x = [0, 1, 2].map((k) => p.getX(ix.getX(t + k))), z = [0, 1, 2].map((k) => p.getZ(ix.getX(t + k)));
      const i = Math.floor(Math.min(...x) + side / 2 + 1e-6), j = Math.floor(Math.min(...z) + side / 2 + 1e-6);
      // No strip runs further than a metre: it couldn't follow the sea's waves.
      expect(Math.max(...x) - Math.min(...x)).toBeLessThanOrEqual(1);
      covered.add(i + side * j);
    }
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const { share } = at(i + 0.5 - side / 2, j + 0.5 - side / 2);
      if (share < 1) expect(covered.has(i + side * j), `${half} ${i} ${j}`).toBe(true);
      expect(covered.has(i + side * j)).toBe(!!beside[i + side * j]);
    }
    expect(covered.size).toBeLessThan(900);
  }
});

it("floats things on one surface from the river out to sea, at any time", () => {
  const { water } = world([river(60)], coast(bed(60)));
  for (const time of [0, 3.7, 11.2, 25]) {
    water.roll(time);
    let last = water.surfaceLevel(9000, 100);
    for (let x = 8950; x > -16000; x -= 50) {
      const y = water.surfaceLevel(x, 100);
      expect(Math.abs(y - last), `${time} at ${x}`).toBeLessThan(70);
      last = y;
    }
    // Up the river it is the river's own height, whatever the sea does.
    expect(Math.abs(water.surfaceLevel(9100, 100) - water.waterLevel(9100, 100))).toBeLessThan(5);
  }
});

it("decides after the stroke, a little each frame, and fades to what it found", () => {
  const { water, at, top, shore } = world([], coast((x, z) => Math.hypot(x - 15000, z) < 4000 ? SEA - 1500 : undefined));
  const cut = (x: number, z: number) => Math.hypot(x - 15000, z) < 4000 || x > -1000 && x < 15000 && Math.abs(z) < 1500 ? SEA - 1500 : undefined;
  expect(at(15, 0).waves).toBe(0);
  top.ground = coast(cut);
  shore(chunks);
  // While they still draw, nothing turns.
  expect(rest(water, true).turn.value).toBe(1);
  expect(at(15, 0).waves).toBe(0);
  const seen: number[] = [];
  for (let n = 0; n < 200; n++) { water.coast.reach.step(1 / 72, SEA, water.coast, false); seen.push(at(15, 0).waves); }
  expect(seen.at(-1)).toBe(1);
  seen.forEach((v, i) => expect(v - (seen[i - 1] ?? 0)).toBeLessThan(0.02));
  expect(water.coast.reach.parted.value, "nothing left to look up").toBe(false);
  // And closed again: still, the same way.
  top.ground = coast((x, z) => Math.hypot(x - 15000, z) < 4000 ? SEA - 1500 : undefined);
  shore(chunks);
  water.coast.reach.step(1 / 72, SEA, water.coast, false);
  expect(at(15, 0).waves).toBeGreaterThan(0.95);
  rest(water);
  expect(at(15, 0).waves).toBe(0);
  expect(at(-10, 0).waves).toBe(1);
});

it("comes to the same after strokes as in a world opened anew", () => {
  const first = world([river(60)], coast(bed(60))), dug = coast(bed(60), (x, z) => Math.hypot(x - 14000, z - 14000) < 3000 || Math.hypot(x, z + 12000) < 5000 ? SEA - 900 : undefined);
  first.top.ground = dug;
  first.shore(chunks);
  rest(first.water);
  const fresh = world([river(60)], dug);
  for (let x = -31; x < 32; x += 0.5) for (let z = -31; z < 32; z += 0.5) expect(first.at(x, z)).toEqual(fresh.at(x, z));
});

it("leaves a world alone that chose lake water", () => {
  const { plan } = world([river(60)], coast(bed(60))), water = new Water(new THREE.Group(), new Wind()), lake = { still: fx.still };
  water.configure({ waterFX: lake });
  water.rebuild(plan, "Lagoon", undefined, SEA);
  water.coast.update(plan, coast(bed(60)), lake);
  const mesh = (water as unknown as { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }).mesh;
  expect(mesh.material.defines.SEA).toBeUndefined();
  expect(mesh.geometry.getAttribute("position").array).toEqual(waterGeometry(plan, true).getAttribute("position").array);
  expect(water.coast.reach.parted.value).toBe(false);
});
