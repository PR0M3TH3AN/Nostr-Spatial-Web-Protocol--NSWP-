import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { studio, layout, type Mark, type Layer } from "../src/voxel/studio.js";
import { normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { fieldReader, fieldAt, chunkField } from "../src/voxel/field.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { DRY, Landscape, index, small } from "../src/landscape.js";
import { changedChannels } from "../src/voxel/basins.js";
import { waterGeometry } from "../src/water.js";
import { collections, decodeKit, encodeKit, paint, original } from "../src/catalog.js";
const mark = (kind: Layer, radius = 2000, h = 0): Mark => ({ kind, radius, points: [[0, 0, h]] });
const base = normalize({ seed: 5, terrain: { heightMm: 0 }, studio: studio() });
it("reflects sea level, pools, wet edges and draining in the same field", () => {
  const p = new Landscape();
  p.compile({ ...studio(), sea: 4800, marks: [mark("pond", 3000, 4200), mark("drain", 1000)] }, [], () => true);
  expect(p.level(0, 0)).toBe(DRY);
  expect(p.level(1800, 0)).toBe(4800);
  expect(p.level(-32001, 0)).toBe(DRY);
  p.compile({ ...studio(), marks: [mark("pond", 3000, 4200)] }, [], () => true);
  expect(p.level(1800, 0)).toBe(4200);
  expect(p.rgba[index(3125, 0) * 4 + 3]).toBe(1);
  p.compile({ ...studio(), sea: 0 }, [], () => true);
  expect(p.level(-32000, -32000)).toBe(0);
  expect(waterGeometry(p).index!.count / 3).toBeLessThanOrEqual(512);
});
it("draws downward from the first point and joins a steep ledge with a falling curtain", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.tool = "land";
  b.layer = "river";
  b.begin(new Vector3(-4, 7, 0));
  b.move(new Vector3(-1, 8, 0));
  b.move(new Vector3(0, 4, 0));
  b.move(new Vector3(1, 4, 0));
  const next = b.finishDrag();
  expect(next.marks![0].points.map((p) => p[2])).toEqual([6935, 6935, 3935, 3935]);
  const p = new Landscape();
  p.compile(next, [], () => true);
  expect(p.level(-3000, 0)).toBe(6935);
  expect(p.level(1000, 0)).toBe(3935);
  const mesh = waterGeometry(p);
  expect(mesh.getAttribute("current").array.some((x, i) => i % 4 === 2 && x === 1)).toBe(true);
  expect(mesh.getAttribute("position").array.every(Number.isFinite)).toBe(true);
});
it("makes a stable forest with high crowns, understory and ground litter that obeys limits", () => {
  const p = new Landscape(),
    m = mark("forest", 10000);
  const s = { ...studio(), marks: [m] };
  const trees = p.compile(s, [], () => true);
  expect(p.compile(s, [], () => true)).toEqual(trees);
  expect(trees.filter((x) => !small(x)).length).toBeLessThanOrEqual(96);
  expect(trees.filter(small).length).toBeLessThanOrEqual(320);
  expect(new Set(trees.map((t) => t.kind))).toEqual(new Set(["oak", "pine", "fern", "grass"]));
  const inside = trees.filter((t) => !small(t) && Math.hypot(t.x, t.z) < 3500);
  const edge = trees.filter((t) => !small(t) && Math.hypot(t.x, t.z) > 8500);
  expect(inside.length * edge.length).toBeGreaterThan(0);
  expect(Math.min(...inside.map((t) => t.scale!))).toBeGreaterThan(Math.max(...edge.map((t) => t.scale!)));
  const t = inside[0];
  expect(p.rgba[index(t.x, t.z) * 4 + 2]).toBeGreaterThan(100);
  const grown = p.compile({ ...s, marks: [m, mark("grow", 9000)] }, [], () => true);
  expect(grown.find((q) => q.x === t.x && q.z === t.z)!.scale!).toBeGreaterThan(t.scale!);
  expect(p.compile({ ...s, marks: [m, mark("clear", 10000)] }, [], () => true)).toEqual([]);
  expect(p.rgba.every((v) => v === 0)).toBe(true);
});
it("grows and shrinks lone plants and restores erased textures without changing the terrain", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.terrain = () => 4000;
  b.tool = "plant";
  b.seed = "fern";
  // A fern half as tall as a real one is at 80 of the scale saved plants use.
  b.plantScale = 50;
  b.begin(new Vector3(0, 4, 0));
  b.apply(b.finishDrag());
  for (const layer of ["grow", "shrink", "rock", "restore", "clear"] as const) {
    b.tool = "land";
    b.layer = layer;
    b.begin(new Vector3(0, 4, 0));
    b.apply(b.finishDrag());
    b.refreshPlants();
    if (layer === "grow") expect(b.state.plants![0].scale).toBeUndefined();
    if (layer === "shrink") expect(b.state.plants![0].scale).toBe(80);
    if (layer === "rock" || layer === "restore") expect(b.plan!.rgba[index(0, 0) * 4 + 1]).toBe(layer === "rock" ? 255 : 0);
  }
  expect(b.state.plants).toBeUndefined();
});
it("round trips changes through co-op, kits and the canonical world", async () => {
  const next = layout({ ...studio(), sea: 4500, marks: [mark("pond", 2000, 4550), mark("forest", 5400), mark("sand")] });
  const r = applyEdit(base, difference(studio(), next));
  expect(r.studio).toEqual(next);
  expect(applyEdit(r, difference(next, studio()))).toEqual(base);
  expect(await stateRoot(r)).toBe(await stateRoot(JSON.parse(recipeText(r))));
  const kit = { ...collections[1], paint: { ...original, water: "Glacier" as const } };
  expect(await decodeKit(await encodeKit(kit))).toEqual(kit);
  expect(() => paint({ ...original, water: "unknown" as never })).toThrow();
});
it("keeps smoothing identical in the walking reader, chunk halos and co-op", () => {
  const r = applyEdit(base, { stroke: { id: 1, op: "smooth", radiusMm: 2000, strength: 3, pointsMm: [[0, 4300, 0]] } });
  const read = fieldReader(r);
  expect(read.top(0, 0)).toBe(4300);
  expect(read.top(5000, 0)).toBe(4000);
  for (const cx of [-1, 0]) {
    const f = chunkField(r, { cx, cy: 0, cz: 0 });
    for (const x of [-250, 0, 250]) {
      const i = x / 250 - f.origin[0] + f.size * (17 + f.size);
      expect(f.values[i]).toBe(read(x, 4000, 0));
      expect(f.values[i]).toBe(fieldAt(r, x, 4000, 0));
    }
  }
});
it("clips a level pond into the same bed for walking, meshing and draining", () => {
  const pond = { ...mark("pond", 2000, 3935), depth: 750 };
  const r = normalize({ ...base, studio: { ...studio(), marks: [pond] } });
  const read = fieldReader(r);
  expect(read.top(0, 0)).toBe(3185);
  expect(read.top(3000, 0)).toBe(4000);
  for (const cx of [-1, 0]) {
    const f = chunkField(r, { cx, cy: 0, cz: 0 });
    const i = -f.origin[0] + f.size * (14 + f.size);
    expect(f.values[i]).toBe(read(0, 3250, 0));
    expect(f.values[i]).toBe(65);
  }
  const p = new Landscape();
  p.compile(r.studio!, [], () => true);
  const pos = waterGeometry(p).getAttribute("position");
  expect(pos.count).toBeGreaterThan(0);
  expect(pos.array.every((v, i) => i % 3 !== 1 || Math.abs(v - 3.935) < 0.00001)).toBe(true);
  const drained = normalize({ ...r, studio: { ...studio(), marks: [pond, mark("drain", 3000)] } });
  p.compile(drained.studio!, [], () => true);
  expect(p.wet).toBe(false);
  expect(fieldReader(drained).top(0, 0)).toBe(3185);
  expect(changedChannels(r, drained)).toEqual([]);
  expect(changedChannels(drained, base)).toEqual([pond]);
});
it("derives downstream motion, grade and foam from the same route", () => {
  const p = new Landscape();
  const river: Mark = {
    kind: "river",
    radius: 1000,
    points: [
      [-6000, 0, 6000],
      [-2000, 0, 5900],
      [2000, 0, 4300],
      [3000, 0, 2500],
    ],
  };
  p.compile({ ...studio(), marks: [river] }, [], () => true);
  expect(p.grade[index(-4000, 0)]).toBeGreaterThan(0);
  expect(p.grade[index(-4000, 0)]).toBeLessThan(p.grade[index(0, 0)]);
  expect(p.grade[index(0, 0)]).toBeLessThan(p.grade[index(2500, 0)]);
  expect(p.flow[index(0, 0) * 2]).toBe(100);
  const g = waterGeometry(p),
    pos = g.getAttribute("position"),
    cur = g.getAttribute("current");
  const walls = [];
  for (let i = 0; i < pos.count; i++) if (cur.getW(i)) walls.push(pos.getX(i));
  expect(walls.length).toBeGreaterThan(0);
  expect(Math.min(...walls)).toBeGreaterThan(2);
  for (let x = -6000; x < 3000; x += 250) expect(p.level(x + 250, 0)).toBeLessThanOrEqual(p.level(x, 0));
});
it("bounds untrusted landscape edits", () => {
  for (const change of [
    {
      marks: [
        {
          ...mark("pond"),
          points: [
            [0, 0, 100],
            [500, 0, 99],
          ],
        },
      ],
    },
    {
      marks: [
        {
          ...mark("river"),
          points: [
            [0, 0, 100],
            [500, 0, 101],
          ],
        },
      ],
    },
    { sea: 24001 },
    { marks: [mark("river", 0)] },
    { marks: [mark("pond", 500, 24001)] },
    { marks: [{ ...mark("forest"), scale: 500 }] },
    { marks: [{ ...mark("pond"), points: [] }] },
    { marks: Array(513).fill(mark("sand")) },
    { plants: [{ kind: "fern", x: 0, z: 0, scale: -5 }] },
  ])
    expect(() => layout({ ...studio(), ...change })).toThrow();
});

it("resettles trees and litter like a fresh compile without repainting water or roads",()=>{
  const state={...studio(),marks:[mark("forest",9000),mark("pond",1500),mark("rock",4200)]};
  const old=new Landscape(), fresh=new Landscape();
  const manual=[{kind:"oak" as const,x:6000,z:500}];
  const before=old.compile(state,manual,()=>true);
  const allowed=(p:{x:number})=>p.x<2000;
  const next=old.resettle(state,manual,before,allowed,()=>0);
  expect(next).toEqual(fresh.compile(state,manual,allowed,()=>0));
  expect(next.length).toBeLessThan(before.length);
  expect(old.atlas.every((v,i)=>v===fresh.atlas[i])).toBe(true);
});
