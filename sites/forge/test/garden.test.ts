import { isSlot } from "../src/tree-slots.js";
import { it, expect } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { collections, encodeKit, decodeKit, original } from "../src/catalog.js";
import { layout, studio, type Plant, type Mark } from "../src/voxel/studio.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { growth, design } from "../src/growth.js";
import { isGrown, species, realScale } from "../src/flora.js";
import { template } from "../src/planting.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Landscape, small } from "../src/landscape.js";
import { address, Roads } from "../src/roads.js";
import { source } from "../src/material-bake.js";

const park: Mark = { kind: "forest", points: [[0, 0, 0]], radius: 13000 };
const street: Mark = {
  kind: "road",
  road: { surface: "asphalt", line: "Solid", walk: 1200 },
  radius: 2000,
  points: [
    [-20000, 0, 0],
    [20000, 0, 0],
  ],
};
const cross: Mark = {
  ...street,
  points: [
    [0, -20000, 0],
    [0, 20000, 0],
  ],
};
const form = { height: 120, lean: 14, spread: 138, seed: 322, density: 6, roots: 120, root: 3, bend: 53 };
it("shares tree designs and authored road pigments without serializing any mesh or road pixels", async () => {
  const paint = {
    ...original,
    garden: { pine: form },
    finishes: {
      asphalt: {
        color: 0x133544,
        layers: [
          {
            blend: "Normal" as const,
            opacity: 95,
            noise: source(),
            ramp: [
              [0, 1],
              [100, 0xffcc33],
            ] as [number, number][],
          },
        ],
      },
    },
  };
  const code = await encodeKit({ ...collections[0], paint });
  expect((await decodeKit(code)).paint).toEqual(paint);
  const s = layout({
    ...studio(),
    marks: [park, street],
    paint,
    plants: [{ x: 200, z: -5000, kind: "oak", form, detached: true }],
  });
  const before = normalize({ seed: 5, studio: studio() }),
    after = normalize({ ...before, studio: s });
  expect(await stateRoot(applyEdit(before, difference(studio(), s)))).toEqual(await stateRoot(after));
  expect(JSON.stringify(s).length).toBeLessThan(1200);
});
it("detaches a forest tree at the same transform and keeps it through a clearing and a kit change", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.terrain = () => 3000;
  const paint = { ...original, garden: { pine: form, oak: form } };
  b.apply(layout({ ...studio(), marks: [park], paint }));
  b.refreshPlants(true);
  const p = new Landscape().compile(b.state, [], () => true).find((p) => !small(p))!;
  b.tool = "plant";
  b.pickPlant = true;
  b.begin(new Vector3(p.x / 1000, 3, p.z / 1000));
  b.apply(b.finishDrag());
  b.refreshPlants();
  expect(b.selectedPlant).toMatchObject({ ...p, form, detached: true });
  // The oak near and far, four designs of evergreen near and far, and two low plants: never a batch for one tree.
  expect(b.planting.batches.size).toBeLessThanOrEqual(12);
  b.tool = "land";
  b.layer = "clear";
  b.landRadius = 15000;
  b.begin(new Vector3(0, 3, 0));
  b.apply({ ...b.finishDrag(), paint: original });
  b.refreshPlants();
  expect(b.state.plants).toHaveLength(1);
  expect(design(b.selectedPlant!)).toEqual(form);
  const survivors = Array.from(b.planting.batches.values()).filter((m) => m.visible);
  expect(survivors).toHaveLength(1);
  expect(survivors[0].count).toBe(1);
  expect(survivors[0].instanceMatrix.array[13]).toBe(3);
});
it("never duplicates a detached fern, even when the canopy grows again", () => {
  const l = new Landscape(),
    s = { ...studio(), marks: [park] };
  const all = l.compile(s, [], () => true);
  const leaf = all.find(small)!;
  const next = l.compile(s, [{ ...leaf, form: {} }], () => true);
  expect(next.filter((p) => p.x === leaf.x && p.z === leaf.z)).toHaveLength(1);
});
it("keeps generated meshes deterministic, wind ready and bounded", () => {
  for (const kind of species) {
    if (isSlot(kind)) {
      expect(() => template(kind, form)).toThrow("Tree Gen designs require their own mesh or picture.");
      continue;
    }
    const a = template(kind, form),
      b = template(kind, form);
    expect(a.attributes.position.array).toEqual(b.attributes.position.array);
    expect(a.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(a.index!.count / 3).toBeLessThan(kind === "pine" ? 2000 : isGrown(kind) ? 1600 : 480);
    expect(a.attributes.forgeFlex.count).toBe(a.attributes.position.count);
    expect(a.attributes.position.array).not.toEqual(template(kind, { ...form, seed: 12 }).attributes.position.array);
  }
  expect(growth({ height: 100, seed: 359 })).toEqual({});
});
it("rejects excessive overrides, invalid kits and malformed strokes before rendering", () => {
  const plant: Plant = { x: 0, z: 0, kind: "fern", form: {} };
  for (const test of [
    { plants: Array(9).fill(plant) },
    { plants: [{ ...plant, form: { spread: 200 } }] },
    { paint: { ...original, garden: { oak: { height: 0 } } } },
    { marks: [{ ...street, road: undefined }] },
    { marks: [{ ...street, road: { ...street.road, walk: 4001 } }] },
    { marks: [{ ...street, road: { ...street.road, surface: "bogus" } }] },
  ])
    expect(() => layout({ ...studio(), ...test })).toThrow();
});
it("retains both ends of a long hand-drawn road within one stroke", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.tool = "land";
  b.layer = "road";
  b.begin(new Vector3(-31, 2, 0));
  for (let i = 1; i <= 124; i++) b.move(new Vector3(-31 + i * 0.5, 2, Math.sin(i * 0.1)));
  const marks = b.finishDrag().marks!;
  expect(marks).toHaveLength(1);
  expect(marks[0].points.length).toBeLessThanOrEqual(96);
  expect(marks[0].points[0][0]).toBe(-31000);
  expect(marks[0].points.at(-1)![0]).toBe(31000);
});
it("cuts lane paint and footways at intersections, restores underlying cover on erase and reuses the field", () => {
  const r = new Roads();
  const pixel = (x: number, z: number) => Array.from(r.data!.slice(address(x, z), address(x, z) + 4));
  for (const marks of [
    [street, cross],
    [cross, street],
  ]) {
    r.update(marks);
    expect(r.update(structuredClone(marks))).toBe(false);
    expect(pixel(10000, 0)[2]).toBeGreaterThan(0);
    expect(pixel(0, 0)).toEqual([1, 255, 0, 0]);
    expect(pixel(2500, 0)[3]).toBe(0);
    expect(pixel(2500, 7000)[3]).toBe(255);
  }
  const l = new Landscape(),
    plants: Plant[] = [{ kind: "pine", x: -9000, z: 0 }];
  expect(l.compile({ ...studio(), marks: [street] }, plants, () => true)).toEqual([]);
  expect(
    l.compile({ ...studio(), marks: [street, { ...street, kind: "unroad", road: undefined }] }, plants, () => true),
  ).toEqual(plants);
  r.update([]);
  expect(r.data).toBeUndefined();
});

it("plants a disk without scaling each tuft and erases only inside the new radius", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.terrain = () => 0;
  b.tool = "plant";
  b.seed = "grass";
  b.plantScale = 75;
  b.plantRadius = 4000;
  b.begin(new Vector3());
  b.apply(b.finishDrag());
  const all = b.state.plants!;
  expect(all.length).toBeGreaterThan(5);
  expect(all.every(p => p.scale === realScale("grass", 75) && Math.hypot(p.x, p.z) <= 4001)).toBe(true);
  b.seed = "erase";
  b.plantRadius = 1500;
  b.begin(new Vector3());
  b.apply(b.finishDrag());
  expect(b.state.plants).toEqual(all.filter(p => Math.hypot(p.x, p.z) > 1500));
});
it("replays custom forest species and restores natural growth when repainted", () => {
  const l = new Landscape();
  const grow = (...marks: Mark[]) => l.compile(layout({ ...studio(), marks }), [], () => true);
  const natural = grow(park);
  const custom: Mark = { ...park, mix: [100, 0, 100, 0] };
  const mix = grow(custom);
  expect(new Set(mix.map(p => p.kind))).toEqual(new Set(["oak", "fern"]));
  expect(grow(park, custom)).toEqual(mix);
  expect(grow(custom, park)).toEqual(natural);
  expect(() => grow({ ...park, mix: [0, 0, 0, 0] })).toThrow();
  expect(() => grow({ ...park, mix: [100, 0, 101, 0] })).toThrow();
  expect(() => grow({ ...street, mix: custom.mix })).toThrow();
});
