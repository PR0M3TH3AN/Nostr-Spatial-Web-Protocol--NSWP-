import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { DRY, index, small } from "../src/landscape.js";
import { checked, fileOf, fromFile, pack, thumbnail, unpack } from "../src/library.js";
import { basin } from "../src/voxel/basins.js";
import { displacement, patch, N } from "../src/voxel/flow.js";
import { fieldReader } from "../src/voxel/field.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { knots } from "../src/voxel/sketch.js";
import { studio } from "../src/voxel/studio.js";
import { waterGeometry } from "../src/water.js";

const wide = checked({ ...newRecipe(39, 320), terrain: {heightMm: 0}, studio: studio() });
function editor() {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.halfExtent = wide.boundsMm[3];
  b.terrain = () => 4000;
  b.apply(wide.studio!);
  return b;
}

it("keeps an outer pond, road, forest and manual tree in world coordinates through edit, co-op and save", async () => {
  const b = editor();
  b.tool = "land";
  b.layer = "pond";
  b.enclosePond = false;
  b.waterDepth = 750;
  b.begin(new Vector3(147, 4, -136));
  b.move(new Vector3(151, 4, -136));
  b.apply(b.finishDrag());
  b.layer = "road";
  b.begin(new Vector3(-30, 4, 113));
  b.move(new Vector3(-146, 4, 113));
  b.apply(b.finishDrag());
  b.layer = "forest";
  b.forestRadius = 9500;
  b.begin(new Vector3(-128, 4, 113));
  b.apply(b.finishDrag());
  b.tool = "plant";
  b.seed = "oak";
  b.begin(new Vector3(-155, 4, -153));
  b.apply(b.finishDrag());

  const edited = applyEdit(wide, difference(wide.studio!, b.state));
  expect(edited.studio).toEqual(b.state);
  expect(applyEdit(edited, difference(b.state, wide.studio!))).toEqual(wide);
  const info = {
    world: "3".repeat(24), name: "Outer pond", root: await stateRoot(edited), parent: null,
    count: 0, date: 1, seed: edited.seed, thumb: thumbnail([], edited),
  };
  const saved = await pack(fileOf({info, recipe: edited}));
  const { recipe } = await fromFile(await unpack(saved));
  expect(recipe).toEqual(edited);
  expect(recipe.studio!.plants).toEqual([{kind: "oak", scale: 340, x: -155000, z: -153000}]);
  const plan = b.plan!;
  const plants = plan.compile(recipe.studio!, recipe.studio!.plants!, () => true);
  expect(plan.half).toBe(160000);
  expect(plan.level(149000, -136000)).toBe(3935);
  expect(plan.level(0, 0)).toBe(DRY);
  expect(plan.level(160001, 0)).toBe(DRY);
  expect(basin(recipe)!.size).toBeLessThan(100);
  const terrain = fieldReader(recipe);
  expect(terrain.top(149000, -136000)).toBe(3185);
  expect(terrain.top(149000, -140000)).toBe(4000);
  const water = waterGeometry(plan);
  water.computeBoundingBox();
  expect(water.boundingBox!.min.x).toBeCloseTo(145);
  expect(water.boundingBox!.max.x).toBeCloseTo(153);
  expect(water.boundingBox!.min.z).toBeCloseTo(-138);
  expect(water.boundingBox!.max.z).toBeCloseTo(-134);
  water.dispose();
  for (const x of [-31000, -32000, -64000, -128000, -145000]) expect(plan.roads.has(x, 113000)).toBe(true);
  expect(plan.roads.has(-128000, 32000)).toBe(false);
  const trees = plants.filter(p => !small(p) && p.z > 0);
  expect(trees.some(p => p.z > 116000)).toBe(true);
  expect(trees.some(p => p.z < 110000)).toBe(true);
  expect(plants.every(p => !plan.roads.has(p.x, p.z))).toBe(true);
  expect(plan.rgba[index(-155000, -153000, plan.side) * 4 + 2]).toBeGreaterThan(100);
});

it("builds across the old border and keeps walls selectable, solid and editable at the new edge", () => {
  const b = editor();
  b.tool = "room";
  b.begin(new Vector3(30, 4, -3));
  b.move(new Vector3(36, 4, 3));
  b.apply(b.finishDrag());
  b.begin(new Vector3(153, 4, -158));
  b.move(new Vector3(159, 4, -152));
  b.apply(b.finishDrag());
  expect(b.state.blocks.map(q => q.x)).toEqual([30000, 153000]);
  expect(b.floor(33, 0, 4.1, 4)).toBeCloseTo(4.05);
  expect(b.floor(156, -155, 4.1, 4)).toBeCloseTo(4.05);
  expect(b.clear(153.1, 4.05, -157, 1.6)).toBe(false);
  b.tool = "select";
  b.pick = {index: 1, light: false};
  b.highlight();
  const ray = (x:number) => b.aim(new Vector3(x, 15, -155), new Vector3(0,-1,0), null, false)!;
  expect(b.begin(ray(159))).toBe(true);
  b.move(ray(159.5));
  b.apply(b.finishDrag());
  expect(b.state.blocks[1].w).toBe(6500);
  expect(checked({...wide, studio: b.state}).studio).toEqual(b.state);
});

it("traces a smooth path well beyond the original 64 m map", () => {
  const b = editor();
  b.tool = "path";
  b.begin(new Vector3(-135, 4, 80));
  b.move(new Vector3(-129, 4, 84));
  b.move(new Vector3(-123, 4, 80));
  b.apply(b.finishDrag());
  const path = checked({...wide, studio: b.state}).studio!.blocks[0];
  expect(knots(path)[0]).toEqual([-135000, 80000]);
  expect(knots(path).at(-1)).toEqual([-123000, 80000]);
});

it("admits only supported world dimensions and rejects coordinates outside the saved extent", async () => {
  const legacy = newRecipe(39);
  expect(legacy.boundsMm).toEqual([-32000,-8000,-32000,32000,24000,32000]);
  expect(wide.boundsMm).toEqual([-160000,-8000,-160000,160000,24000,160000]);
  for (const boundsMm of [
    [-160000,-8000,-160000,160000,32000,160000],
    [-160000,-8000,-152000,160000,24000,160000],
    [-168000,-8000,-160000,160000,24000,160000],
  ]) expect(() => checked({...wide, boundsMm})).toThrow();
  for (const r of [wide, legacy]) {
    const half = r.boundsMm[3];
    const edits = [{id: 1, op: "add", radiusMm: 750, pointsMm: [[half, 4000, -half]]}];
    const inside = checked({...r, edits});
    const info = {world: "7".repeat(24), name: "Edge", root: await stateRoot(inside),
      count: 1, date: 1, seed: r.seed, parent: null, thumb: thumbnail([], inside)};
    expect((await fromFile(fileOf({info, recipe: inside}))).recipe).toEqual(inside);
    const moved = checked({...r, edits: [{...edits[0], pointsMm: [[half-1,4000,-half]]}]});
    await expect(fromFile(fileOf({info, recipe: moved}))).rejects.toThrow(/hash/);
    expect(() => checked({...r, edits: [{...edits[0], pointsMm: [[half+1, 4000, -half]]}]})).toThrow();
    for (const part of [
      {plants: [{kind: "oak", x: -half-1, z: 0}]},
      {marks: [{kind: "pond", radius: 2000, points: [[0, half+1, 4000]]}]},
    ]) expect(() => checked({...r, studio: {...studio(), ...part}})).toThrow();
  }
});

it("bakes and replays erosion across the former map edge without moving legacy samples",()=>{
  const flow=Array(N*N).fill(0);
  flow[8*N+12]=240;
  const stroke={id:1,op:"erode" as const,radiusMm:8000,pointsMm:[[30000,4000,0] as [number,number,number]],flow};
  expect(patch(stroke,32000).dx).toBe(625);
  expect(patch(stroke,160000).dx).toBe(1000);
  expect(displacement(stroke,34000,0,160000)).toBe(240);
  expect(displacement(stroke,29500,0,32000)).toBe(240);
});
