import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { WorldKit } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { floorNear, room, touched } from "../src/voxel/hollow.js";
import { fieldReader } from "../src/voxel/field.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

afterEach(() => vi.unstubAllGlobals());

/** A flat hill, 14 m above the map's floor, with a tunnel 4 m high along x whose floor lies `roof` + 4 m below its top. */
const HILL = 14000;
const tunnel = (roof: number, ...more: Stroke[]): Recipe => {
  const y = HILL - roof - 2000, r = newRecipe(7);
  return normalize({ ...r, terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-9000, y, 0], [9000, y, 0]] }, ...more] });
};
const lump = (roof: number, x = 0): Stroke => ({ id: 2, op: "add", radiusMm: 700, pointsMm: [[x, HILL - roof - 3900, 0]] });
/** Every surface of a column, from below: [height, "floor" | "ceiling"]. */
const surfaces = (r: Recipe, x: number, z: number) => {
  const g = fieldReader(r), out: [number, string][] = [];
  let was = g(x, 0, z) <= 0;
  for (let y = 125; y <= 16000; y += 125) {
    const solid = g(x, y, z) <= 0;
    if (solid === was) continue;
    let lo = y - 125, hi = y;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if ((g(x, mid, z) <= 0) === was) lo = mid; else hi = mid; }
    out.push([lo, was ? "floor" : "ceiling"]); was = solid;
  }
  return out;
};
const grid = Array.from({ length: 21 }, (_, i) => (i - 10) * 500);
const all = (r: Recipe) => grid.flatMap((x) => grid.map((z) => surfaces(r, x, z)));

function editor(recipe: Recipe) {
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem() {} });
  const say = vi.fn();
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say, add() {} }, sound() {}, note() {} } as unknown as WorldKit, recipe);
  const inside = f as unknown as { built: boolean; preview(): void; stroke: { s: Stroke; under?: boolean } | null };
  inside.built = true; inside.preview = () => {};
  f.mode = "smooth"; f.volume = false; f.strength = 3; f.radiusM = 2.5;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x / 1000, y / 1000, z / 1000);
  return { f, say, inside, begin: (x: number, y: number, z: number) => f.begin(at(x, y, z), "mouse"), extend: (x: number, y: number, z: number) => f.extend(at(x, y, z)),
    /** The world with the stroke that is being drawn. */
    after: () => normalize({ ...recipe, edits: [...recipe.edits, { ...inside.stroke!.s, id: 99 }] }) };
}

it("knows what is touched: open ground, a cave's floor, its wall and its ceiling", () => {
  const g = fieldReader(tunnel(4)), floor = HILL - 8000;
  expect(touched(g, 0, HILL, 0)).toBe("open");
  const cave = fieldReader(tunnel(4000));
  expect([touched(cave, 0, floor, 0), touched(cave, 0, floor + 4000, 0), touched(cave, 0, floor + 2000, 1990), touched(cave, 0, HILL, 0)]).toEqual(["floor", "other", "other", "open"]);
  expect(floorNear(cave, 0, floor + 60, 0, 0)).toBeCloseTo(floor, -1);
  expect(floorNear(cave, 0, floor, 5000, 1000)).toBeNaN();
  expect(room(cave, 0, floor, 0, 400)).toBe(400);
});

it.each([2000, 4000, 6000])("smooths a cave's floor under %i mm of ground and moves nothing else", (roof) => {
  const world = tunnel(roof, lump(roof)), e = editor(world), floor = HILL - roof - 4000, was = all(world);
  const top = surfaces(world, 0, 0)[0]![0];
  expect(top).toBeGreaterThan(floor + 600);
  expect(e.begin(0, top, 0)).toBe(true);
  expect(e.inside.stroke!.s.profile).toBeUndefined();
  const next = e.after(), now = all(next);
  // The lump is lower, and roof and hill are the same to the millimetre.
  expect(surfaces(next, 0, 0)[0]![0]).toBeLessThan(top - 200);
  now.forEach((col, i) => expect(col.slice(1), String(i)).toEqual(was[i]!.slice(1)));
  // Where there is no hollow there is only the hill.
  now.forEach((col, i) => expect(col.length).toBe(was[i]!.length));
});

it("changes nothing on walls and ceilings, and says so", () => {
  for (const roof of [2000, 4000, 6000]) {
    const e = editor(tunnel(roof)), floor = HILL - roof - 4000;
    for (const [y, z] of [[floor + 4000, 0], [floor + 2000, 1990]] as const) expect(e.begin(0, y, z)).toBe(false);
    expect(e.inside.stroke).toBeNull();
    expect(e.say.mock.calls.flat().join()).toMatch(/not on walls and ceilings/);
  }
});

it("goes on along the floor, and stops where the stroke would leave it", () => {
  const e = editor(tunnel(4000, lump(4000))), floor = HILL - 8000;
  expect(e.begin(-3000, floor, 0)).toBe(true);
  e.extend(-1500, floor, 0);
  expect(e.inside.stroke!.s.pointsMm).toHaveLength(2);
  e.extend(-1500, floor + 4000, 1000);
  expect(e.inside.stroke!.s.pointsMm).toHaveLength(2);
  const was = all(tunnel(4000, lump(4000)));
  all(e.after()).forEach((col, i) => expect(col.slice(1)).toEqual(was[i]!.slice(1)));
});

it("writes the same stroke as before on open ground, over a cave too", () => {
  const world = tunnel(6000, { id: 2, op: "add", radiusMm: 1500, pointsMm: [[0, HILL, 0]] }), e = editor(world), y = fieldReader(world).top(0, 0);
  expect(e.begin(0, y, 0)).toBe(true);
  const { s } = e.inside.stroke!;
  expect(s).toMatchObject({ op: "smooth", radiusMm: 2500, profile: { curve: e.f.curve } });
  e.extend(1500, fieldReader(world).top(1500, 0), 0);
  expect(s.pointsMm).toHaveLength(2);
  // Going into the hill needs a stroke of its own.
  e.extend(3000, HILL - 10000, 0);
  expect(s.pointsMm).toHaveLength(2);
});

it("keeps to its own surface in caves dug by hand", () => {
  // Rooms and passages of many balls, over and beside each other, from a fixed row of numbers.
  let n = 11;
  const rnd = (from: number, to: number) => { n = (n * 16807) % 2147483647; return Math.round(from + (to - from) * (n / 2147483647)); };
  let strokes = 0;
  for (let cave = 0; cave < 6; cave++) {
    const digs: Stroke[] = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, op: "dig", radiusMm: rnd(1500, 3000), pointsMm: [[rnd(-6000, 6000), rnd(5000, 9500), rnd(-4000, 4000)], [rnd(-6000, 6000), rnd(5000, 9500), rnd(-4000, 4000)]] }));
    const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: digs }), was = all(world), g = fieldReader(world);
    for (let k = 0; k < 14; k++) {
      const x = rnd(-5000, 5000), z = rnd(-4000, 4000), floors = surfaces(world, x, z).filter(([y, kind]) => kind === "floor" && y < HILL - 100);
      if (!floors.length || touched(g, x, floors[0]![0], z) !== "floor") continue;
      const e = editor(world);
      if (!e.begin(x, floors[0]![0], z)) continue;
      strokes++;
      all(e.after()).forEach((col, i) => {
        expect(col.length).toBe(was[i]!.length);
        col.forEach(([y, kind], j) => { if (kind === "ceiling" || y >= HILL - 1) expect([cave, k, i, y]).toEqual([cave, k, i, was[i]![j]![0]]); });
      });
    }
  }
  expect(strokes).toBeGreaterThan(20);
});

it("gets smaller where the hollow gets lower, without letting go, and still touches only the floor", () => {
  // The same floor under a roof that comes down from 4 m to 2 m.
  const world = normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: HILL }, edits: [{ id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-9000, 6000, 0], [0, 6000, 0]] }, { id: 2, op: "dig", radiusMm: 1000, pointsMm: [[0, 5000, 0], [9000, 5000, 0]] }, { id: 3, op: "add", radiusMm: 300, pointsMm: [[-3000, 4100, 0]] }] });
  const e = editor(world), g = fieldReader(world), y = (x: number) => floorNear(g, x, 4100, 0, 1500), was = all(world);
  expect(e.begin(-4000, y(-4000), 0)).toBe(true);
  const wide = e.inside.stroke!.s.radiusMm;
  for (let x = -3500; x <= 4000; x += 500) e.extend(x, y(x), 0);
  const { s } = e.inside.stroke!;
  expect(s.radiusMm).toBeLessThan(wide);
  expect(s.pointsMm.at(-1)![0]).toBeGreaterThan(3000);
  expect(e.say).not.toHaveBeenCalled();
  all(e.after()).forEach((col, i) => expect(col.slice(1)).toEqual(was[i]!.slice(1)));
});
