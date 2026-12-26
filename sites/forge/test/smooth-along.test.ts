import { expect, it } from "vitest";
import { fieldReader } from "../src/voxel/field.js";
import { FORMAT, formatNeeded, newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

/** A straight tunnel 4 m high and wide, along x, with `roof` of ground over it, a lump on its ceiling and one on a wall. */
const tunnel = (roof: number, more: object[] = []): Recipe => normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: 8000 + roof }, edits: [
  { id: 1, op: "dig", radiusMm: 2000, pointsMm: [[-9000, 6000, 0], [9000, 6000, 0]] },
  { id: 2, op: "add", radiusMm: 500, pointsMm: [[0, 8000, 0]] },
  { id: 3, op: "add", radiusMm: 500, pointsMm: [[0, 6000, 2000]] },
  ...more] });
/** From a point in the air to the ground, along one axis and one way, in mm. */
const reach = (r: Recipe, from: [number, number, number], axis: number, way: number) => {
  const g = fieldReader(r), at = (d: number) => { const p = [...from]; p[axis]! += way * d; return g(p[0]!, p[1]!, p[2]!); };
  let d = 0; while (at(d) > 0 && d < 30000) d += 10;
  return d;
};
const places = [-1500, -750, 0, 750, 1500];
const look = (r: Recipe) => ({
  floor: places.map((x) => reach(r, [x, 6000, 0], 1, -1)), ceiling: places.map((x) => reach(r, [x, 6000, 0], 1, 1)),
  wall: places.map((x) => reach(r, [x, 6000, 0], 2, 1)), other: places.map((x) => reach(r, [x, 6000, 0], 2, -1)),
  hill: places.map((x) => fieldReader(r).top(x, 0)),
});
const smooth = (at: [number, number, number], way: [number, number, number], radiusMm: number, id = 4) => ({ id, op: "smooth", strength: 3, radiusMm, pointsMm: [at], along: [way] });

for (const roof of [2000, 4000, 6000]) it(`a ceiling under ${roof / 1000} m of ground: only the ceiling changes`, () => {
  const was = look(tunnel(roof)), now = look(tunnel(roof, [smooth([0, 8000, 0], [0, -1000, 0], 1500)]));
  expect(now.ceiling[2]).toBeGreaterThan(was.ceiling[2]! + 150);
  expect([now.floor, now.other, now.hill]).toEqual([was.floor, was.other, was.hill]);
  expect([now.ceiling[0], now.ceiling[4]]).toEqual([was.ceiling[0], was.ceiling[4]]);
});
it("a wall: only the wall changes", () => {
  const was = look(tunnel(4000)), now = look(tunnel(4000, [smooth([0, 6000, 2000], [0, 0, -1000], 1500)]));
  expect(now.wall[2]).toBeGreaterThan(was.wall[2]! + 150);
  expect([now.floor, now.ceiling, now.other, now.hill]).toEqual([was.floor, was.ceiling, was.other, was.hill]);
});
it("a direction straight up is the floor's ball, as saved before", () => {
  const at: [number, number, number] = [0, 4000, 0], { along: _, ...floor } = smooth(at, [0, 1000, 0], 1500);
  const a = fieldReader(tunnel(4000, [smooth(at, [0, 1000, 0], 1500)])), b = fieldReader(tunnel(4000, [floor]));
  for (let x = -1500; x <= 1500; x += 300) for (let y = 2500; y <= 5500; y += 300) for (let z = -1500; z <= 1500; z += 300) expect(a(x, y, z) - b(x, y, z), [x, y, z].join()).toBeCloseTo(0, 9);
});
it("a stroke goes round from the wall to the ceiling, and leaves no edge where its parts meet", () => {
  const h = Math.round(2000 * Math.SQRT1_2), r = tunnel(4000, [{ id: 4, op: "smooth", strength: 3, radiusMm: 1500, pointsMm: [[0, 6000, 2000], [0, 6000 + h, h], [0, 8000, 0]], along: [[0, 0, -1000], [0, -707, -707], [0, -1000, 0]] }]);
  const was = look(tunnel(4000)), now = look(r), g = fieldReader(r);
  expect(now.wall[2]).toBeGreaterThan(was.wall[2]!); expect(now.ceiling[2]).toBeGreaterThan(was.ceiling[2]!);
  expect([now.floor, now.other, now.hill]).toEqual([was.floor, was.other, was.hill]);
  for (let a = 0; a < 90; a++) { const p = (d: number) => g(0, Math.round(6000 + 1900 * Math.sin(d * Math.PI / 180)), Math.round(1900 * Math.cos(d * Math.PI / 180))); expect(Math.abs(p(a + 1) - p(a))).toBeLessThan(90); }
});
it("such a world needs format 24, is kept as it is, and others keep their number", () => {
  const r = tunnel(4000, [smooth([0, 8000, 0], [0, -1000, 0], 1500)]);
  expect(FORMAT).toBeGreaterThanOrEqual(24); expect(r.format).toBe(24); expect(normalize(JSON.parse(JSON.stringify(r)))).toEqual(r);
  expect(formatNeeded(undefined, tunnel(4000).edits)).toBe(tunnel(4000).format ?? 0);
  // A point said twice is one point, and its direction goes with it.
  const twice = tunnel(4000, [{ ...smooth([0, 8000, 0], [0, -1000, 0], 1500), pointsMm: [[0, 8000, 0], [0, 8000, 0]], along: [[0, -1000, 0], [0, -707, -707]] }]).edits.at(-1) as Stroke;
  expect([twice.pointsMm.length, twice.along]).toEqual([1, [[0, -1000, 0]]]);
});
it("refuses a direction that says nothing", () => {
  const bad = (more: object) => () => tunnel(4000, [{ ...smooth([0, 8000, 0], [0, -1000, 0], 1500), ...more }]);
  for (const more of [{ along: [] }, { along: [[0, 0, 0]] }, { along: [[0, -500, 0]] }, { along: [[0, -1000]] }, { along: [[0, -1000.5, 0]] }, { along: "up" }, { along: [[0, -1000, 0], [0, -1000, 0]] },
    { op: "dig", strength: undefined }, { profile: { curve: "round", core: 40, height: 900, noise: 0, scale: 2000 } },
    { pointsMm: [[0, 8000, 0], [500, 8000, 0]], along: [[0, -1000, 0], [0, 1000, 0]] }]) expect(bad(more)).toThrow();
});

/** The ground's height read plainly: from the top of the world down in steps of a centimetre. */
const plain = (r: Recipe, x: number, z: number) => { const g = fieldReader(r); let y = 24000; while (g(x, y, z) > 0) y -= 10; return y; };
const world = (edits: object[]): Recipe => normalize({ ...newRecipe(7), terrain: { heightMm: 0, baseMm: 4000 }, edits });
/** A cliff 8 m high whose upper part hangs 1.5 m over, along z, with its face at x = 0 below. */
const cliff = [{ id: 1, op: "add", radiusMm: 3000, pointsMm: [[-3000, 6000, -9000], [-3000, 6000, 9000]] }, { id: 2, op: "add", radiusMm: 2000, pointsMm: [[-500, 10000, -9000], [-500, 10000, 9000]] }];
it.each<[string, object[], object]>([
  ["flat ground, taken sideways", [], { radiusMm: 2000, pointsMm: [[0, 4000, 0]], along: [[1000, 0, 0]] }],
  ["a cliff, on its face", cliff.slice(0, 1), { radiusMm: 2000, pointsMm: [[0, 6000, 0]], along: [[1000, 0, 0]] }],
  ["a cliff, well outside its face", cliff.slice(0, 1), { radiusMm: 6000, pointsMm: [[1500, 6000, 0]], along: [[1000, 0, 0]] }],
  ["an overhang, on its lower face", cliff, { radiusMm: 3000, pointsMm: [[300, 7000, 0]], along: [[1000, 0, 0]] }],
  ["an overhang, on its brow", cliff, { radiusMm: 3000, pointsMm: [[1500, 10000, 0]], along: [[1000, 0, 0]] }],
  ["from the wall round to the ceiling under it", cliff, { radiusMm: 2000, pointsMm: [[0, 6000, 0], [300, 7600, 0], [1000, 8600, 0]], along: [[1000, 0, 0], [707, -707, 0], [0, -1000, 0]] }],
])("the ground's height is the drawn one: %s", (_, made, stroke) => {
  const r = world([...made, { id: 9, op: "smooth", strength: 3, ...stroke }]), g = fieldReader(r), off: string[] = [];
  // Under an overhang the drawn top may stay: what counts is that the stroke moved ground somewhere.
  let changed = 0;
  const bare = fieldReader(world(made));
  for (let x = -4000; x <= 6000; x += 250) for (const z of [0, 700, 1400]) {
    const top = g.top(x, z), want = plain(r, x, z);
    if (Math.abs(top - want) > 11) off.push(`${x},${z}: ${top}, drawn ${want}`);
    for (let y = 1000; y < 14000; y += 50) if (g(x, y, z) > 0 !== bare(x, y, z) > 0) changed++;
  }
  expect(off).toEqual([]);
  expect(changed).toBeGreaterThan(0);
});
