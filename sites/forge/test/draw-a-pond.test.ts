import { expect, it } from "vitest";
import { Group, Mesh, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { original } from "../src/catalog.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { rollingSea } from "../src/environment.js";
import { DRY, Landscape } from "../src/landscape.js";
import { checked } from "../src/library.js";
import { OwnBodies } from "../src/own-bodies.js";
import { basin, bedAt } from "../src/voxel/basins.js";
import { newRecipe, recipeText } from "../src/voxel/recipe.js";
import { studio, type Mark, type Studio } from "../src/voxel/studio.js";

type Line = [number, number][];
const flat = () => 4000;
const ring = (r: number, turns = 0.9, x = 0, z = 0): Line => Array.from({ length: Math.round(24 * turns) }, (_, i) => [x + r * Math.cos((i * Math.PI) / 12), z + r * Math.sin((i * Math.PI) / 12)]);
/** Around a corner, and back beside it. The middle of it all is land. */
const bent: Line = [[-10, -10], [0, -10], [10, -10], [10, -7], [0, -7], [-7, -7], [-7, 0], [-7, 10], [-10, 10], [-10, 0]];
const ocean = (): Studio => ({ ...studio(), sea: 2000, ocean: true, paint: { ...original, waterFX: rollingSea() } });

function at(s: Studio, ground: (x: number, z: number) => number = flat) {
  const model = new Group(), b = new Blockout(new Scene(), model, groundMaterial());
  b.soil = b.bed = ground;
  b.apply(s);
  b.refreshPlants(true);
  b.tool = "land"; b.layer = "pond";
  const point = ([x, z]: [number, number]) => new Vector3(x, ground(x * 1000, z * 1000) / 1000, z);
  return { b, model, begin: (line: Line) => { b.begin(point(line[0]!)); for (const p of line.slice(1)) b.move(point(p)); }, draw(line: Line) { this.begin(line); return b.finishDrag(0); } };
}
const plan = (s: Studio) => { const p = new Landscape(); p.compile(s, [], () => true); return p; };
const wet = (s: Studio, x: number, z: number) => plan(s).level(x * 1000, z * 1000) !== DRY;

it("closes and fills an open ring, and the water ends about where the line was", () => {
  const s = at(studio()).draw(ring(6));
  expect(wet(s, 0, 0)).toBe(true);
  expect(plan(s).level(0, 0)).toBe(3935);
  const bed = basin(checked({ ...newRecipe(3), studio: s }))!;
  for (const a of [0.5, 2, 3.5, 5]) {
    const under = (r: number) => bedAt(bed.cut, r * 1000 * Math.cos(a), r * 1000 * Math.sin(a)) < 3935;
    expect(under(5.2), "inside, at " + a).toBe(true);
    expect(under(6.8), "outside, at " + a).toBe(false);
  }
});

it("fills a line that ran past its start, went round twice or made an eight", () => {
  for (const turns of [1.2, 1.5, 2.2]) expect(wet(at(studio()).draw(ring(6, turns).map(([x, z], i) => [x * (1 + i / 300), z * (1 + i / 300)])), 0, 0), turns + " rounds").toBe(true);
  const eight: Line = Array.from({ length: 40 }, (_, i) => [9 * Math.sin((i * Math.PI) / 20 + 0.1), 5 * Math.sin((i * Math.PI) / 10 + 0.2)]);
  const s = at(studio()).draw(eight);
  expect([wet(s, 6, 0), wet(s, -6, 0), wet(s, 0, 4)]).toEqual([true, true, false]);
});

it("lies flat in an ocean world, in colors of its own, and the sea keeps its waves", () => {
  const before = ocean(), s = at(before).draw(ring(6)), [w] = s.waters ?? [];
  expect(s.waters).toHaveLength(1);
  expect(w!.fx!.still!.height).toBe(0);
  expect(w!.fx!.still!.foam).toBe(0);
  expect(w!.fx!.edge).toBe(0);
  expect(w!.shallow).toBeDefined();
  expect(w!.deep).toBeDefined();
  expect(s.paint).toEqual(before.paint);
  const own = new OwnBodies(plan(s), s.waters!);
  expect([own.at(0, 0), own.at(4000, 0), own.at(20000, 0)]).toEqual([1, 1, 0]);
  // Only what a Forge of format 18 reads.
  expect(checked({ ...newRecipe(3), studio: s }).format).toBe(18);
});

it("keeps the settings of a bent or a narrow pond at a place in its water", () => {
  const narrow = bent.map(([x, z]): [number, number] => [x + 0.13, z]).map(([x, z]) => [x, z > -8 && z < -6 ? -9.4 : z] as [number, number]);
  for (const line of [bent, narrow.slice(0, 5)]) {
    const s = at(ocean()).draw(line), w = s.waters![0]!;
    expect(plan(s).level(w.x, w.z)).toBe(s.marks![0]!.points[0]![2]);
    expect(new OwnBodies(plan(s), s.waters!).at(w.x, w.z)).toBe(1);
  }
  expect(wet(at(studio()).draw(bent), 3, 3)).toBe(false);
});

it("lies level on a slope, below the bank on its lower side", () => {
  const slope = (x: number) => 6000 + x / 4;
  for (const line of [ring(6), ring(6).reverse(), ring(6).map(([x, z]): [number, number] => [-x, z])]) {
    const s = at(studio(), slope).draw(line), m = s.marks![0]!;
    expect(new Set(m.points.map((p) => p[2])).size).toBe(1);
    expect(m.points[0]![2]).toBeLessThan(slope(-6000));
    expect(m.points[0]![2]).toBeGreaterThan(slope(-6000) - 600);
  }
});

it("is one change, so one Undo takes the pond and its settings back", () => {
  const before = checked({ ...newRecipe(3), studio: ocean() }), s = at(before.studio!).draw(ring(6));
  const after = applyEdit(before, difference(before.studio!, s));
  expect(after.studio!.waters).toHaveLength(1);
  expect(recipeText(applyEdit(after, difference(s, before.studio!)))).toBe(recipeText(before));
});

it("follows the water it touches: a lake, or the sea where the ground lies lower", () => {
  const lake: Mark = { kind: "pond", natural: true, after: 0, radius: 5000, depth: 900, points: [[10000, 0, 3900]] };
  expect(at({ ...ocean(), marks: [lake] }).draw(ring(6)).waters).toBeUndefined();
  expect(at({ ...ocean(), marks: [lake] }).draw(ring(3, 0.9, -8)).waters).toHaveLength(1);
  const beach = (x: number) => (x > 3000 ? 1000 : 4000);
  const s = at(ocean(), beach).draw(ring(6));
  expect(s.waters).toBeUndefined();
  // A hand under the sea, so its rim stays below the water, until such a pond can say that it is open (`openBanks`).
  expect(s.marks![0]!.points[0]![2]).toBe(1740);
});

it("still makes a pond when 32 waters have settings, and says whose settings it has", () => {
  const waters = Array.from({ length: 32 }, (_, i) => ({ x: -20000 + i * 1000, z: 20000, fx: { clarity: 10 } }));
  const full = at({ ...ocean(), waters }), s = full.draw(ring(6));
  expect(s.marks).toHaveLength(1);
  expect(s.waters).toEqual(waters);
  expect(full.b.aside).toMatch(/^32 waters .* the world's\.$/);
  const roomy = at({ ...ocean(), waters: waters.slice(1) });
  expect(roomy.draw(ring(6)).waters).toHaveLength(32);
  expect(roomy.b.aside).toBeUndefined();
});

it("says so when a line is too short, and leaves the world alone", () => {
  for (const line of [[[0, 0]], [[0, 0], [0.2, 0]], [[0, 0], [3, 0], [6, 0], [9, 0]], [[0, 0], [0.5, 0], [0.5, 0.5]]] as Line[]) {
    const t = at(ocean()), before = JSON.stringify(t.b.state);
    expect(() => t.draw(line), JSON.stringify(line)).toThrow("That line is too short for a pond. Draw all the way around it.");
    expect(JSON.stringify(t.b.state)).toBe(before);
  }
});

it("shows the area that will be water while one draws, and takes it away again", () => {
  const t = at(studio()), fill = () => { let m: Mesh | undefined; t.model.traverse((o) => { if (o.name === "forge-pond-draft") m = o as Mesh; }); return m!; };
  expect(fill().visible).toBe(false);
  t.begin(ring(6));
  expect(fill().visible).toBe(true);
  expect(fill().geometry.drawRange.count).toBeGreaterThan(30);
  t.b.cancel();
  expect(fill().visible).toBe(false);
});

it("gives painted ponds the same water, at the level they were begun", () => {
  const t = at(ocean());
  t.b.enclosePond = false;
  const s = t.draw([[-6, 0], [0, 0], [6, 0]]), w = s.waters![0]!;
  expect(s.marks![0]!.enclosed).toBeUndefined();
  expect(s.marks![0]!.points[0]).toEqual([-6000, 0, 3935]);
  expect(w.fx!.still!.height).toBe(0);
  expect(plan(s).level(w.x, w.z)).toBe(3935);
  // The next stroke makes it longer. It stays one water.
  const more = at(s); more.b.enclosePond = false;
  expect(more.draw([[6, 0], [6, 6]]).waters).toEqual(s.waters);
});

it("keeps the text of a world with ponds from before", () => {
  const old: Mark[] = [{ kind: "pond", natural: true, after: 0, radius: 6000, depth: 1200, points: [[0, 0, 3900]] },
    { kind: "pond", natural: true, enclosed: true, after: 0, radius: 1000, depth: 900, points: [[9000, 9000, 3900], [15000, 9000, 3900], [15000, 15000, 3900], [9000, 9000, 3900]] }];
  const r = checked({ ...newRecipe(3), studio: { ...ocean(), marks: old } }), t = at(r.studio!);
  expect(t.b.state.waters).toBeUndefined();
  expect(recipeText({ ...r, studio: t.b.state })).toBe(recipeText(r));
  expect(r.studio!.marks).toEqual(old);
});
