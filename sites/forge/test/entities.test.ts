import { expect, it } from "vitest";
import { BufferAttribute, BufferGeometry, Group, Mesh, Scene, Vector3 } from "three";
import { entryPlaces, ENTRY_CLEAR } from "@nswp/core";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { defaultEntrance, entryPoint, checkArrival, type Support } from "../src/entities.js";
import { soil } from "../src/support.js";
import { asBackdrop } from "../src/scenery.js";
import { layout, studio } from "../src/voxel/studio.js";
import { chunkField } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";

const flat = normalize({ seed: 1, terrain: { heightMm: 0 }, studio: studio() });
const clear: Support = { height: () => 4000, water: () => -32768, clear: () => true };

it("keeps legacy roots, and carries one stable entrance through co-op, undo and reload", async () => {
  const before = studio();
  expect(await stateRoot({ ...flat, studio: { ...before, entities: [] } })).toEqual(await stateRoot(flat));
  const after = layout({ ...before, entities: [{ ...defaultEntrance, x: -6147, yaw: 15 }] });
  const edited = applyEdit(flat, difference(before, after));
  expect(edited.studio).toEqual(after);
  expect(applyEdit(edited, difference(after, before))).toEqual(flat);
  expect(await stateRoot(JSON.parse(JSON.stringify(edited)))).toEqual(await stateRoot(edited));
  expect(asBackdrop(edited).source.studio?.entities).toBeUndefined();
  for (const entities of [
    [defaultEntrance, defaultEntrance],
    null,
    [null],
    ...[{ id: "x" }, { kind: "script" }, { x: 2.4 }, { yaw: 360 }, { floor: 30000 }, { onUse: "x" }].map((o) => [
      { ...defaultEntrance, ...o },
    ]),
  ])
    expect(() => layout({ ...before, entities })).toThrow();
});

it("matches the kit's legacy formation and keeps the group separated through all turns", () => {
  expect(entryPlaces(entryPoint(defaultEntrance)).map((p) => p.position)).toEqual([
    [0, 0, 4],
    [-1.2, 0, 4],
    [1.2, 0, 4],
    [-2.4, 0, 4],
    [2.4, 0, 4],
    [0, 0, 5.2],
    [-1.2, 0, 5.2],
    [1.2, 0, 5.2],
  ]);
  for (let yaw = 0; yaw < 360; yaw += 15) {
    const places = entryPlaces(entryPoint({ ...defaultEntrance, yaw }));
    expect(places.length).toBe(8);
    for (const [i, p] of places.entries()) {
      expect(p.yaw).toBe(yaw);
      for (const q of places.slice(i + 1))
        expect(Math.hypot(q.position[0] - p.position[0], q.position[2] - p.position[2])).toBeGreaterThan(ENTRY_CLEAR);
    }
  }
});

it("diagnoses water, edges, missing support, cliffs, and low ceilings at any place", () => {
  expect(checkArrival(defaultEntrance, clear).ok).toBe(true);
  expect(checkArrival({ ...defaultEntrance, x: 30000 }, clear).ok).toBe(false);
  expect(checkArrival(defaultEntrance, { ...clear, water: (x) => (x === 2400 ? 4500 : 0) }).message).toContain("Place 5 · Under water");
  expect(checkArrival(defaultEntrance, { ...clear, height: () => NaN }).count).toBe(0);
  expect(checkArrival(defaultEntrance, { ...clear, height: (x) => (x === 300 ? 3000 : 4000) }).ok).toBe(false);
  expect(checkArrival(defaultEntrance, { ...clear, clear: (x) => x !== -2400 }).count).toBe(7);
  expect(checkArrival({ ...defaultEntrance, floor: 7000 }, { ...clear, height: (x, z, h) => h! }).spots[0].y).toBe(7000);
});

it("anchors at the actual triangle during a stroke and reverts a canceled preview including a tunnel", () => {
  const make = (op?: "add" | "dig", height = 4000) => {
    const recipe = normalize({ ...flat, edits: op ? [{ op, id: 1, radiusMm: 1500, pointsMm: [[4000, height, 4000]] }] : [] });
    const m = meshChunk(chunkField(recipe, { cx: 0, cy: 0, cz: 0 }), 250);
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(m.positions, 3));
    g.setIndex(new BufferAttribute(m.indices, 1));
    return new Mesh(g);
  };
  const key = "0,0,0",
    original = new Map([[key, make()]]),
    preview = new Map<string, Mesh | null>();
  const at = () => soil(original, preview, 4000, 4000);
  expect(at()).toBe(4000);
  preview.set(key, make("add"));
  expect(at()).toBe(5500);
  expect(soil(original, preview, 4090, 4000)).toBeLessThan(5500);
  preview.set(key, make("dig"));
  expect(at()).toBe(2500);
  preview.set(key, make("dig", 1800));
  expect(at()).toBe(4000);
  preview.set(key, null);
  expect(at()).toBeNaN();
  preview.clear();
  expect(at()).toBe(4000);
});

it("moves a tree and free light with the ground, leaves architecture fixed and hides unsupported foliage", () => {
  const model = new Group(),
    b = new Blockout(new Scene(), model, groundMaterial());
  let y = 4000;
  b.soil = () => y;
  const data = studio();
  data.plants = [{ kind: "pine", x: 1000, z: 1000 }];
  data.blocks.push({ type: "floor", finish: "gray", x: -12000, z: 0, w: 3000, d: 3000, h: 200, y: 4100, thickness: 100 });
  b.apply(data);
  b.tool = "light";
  b.begin(new Vector3(1, 4, 1));
  b.apply(b.finishDrag());
  b.refreshPlants(true);
  const pine = () => [...b.planting.batches].find(([key]) => key.startsWith("pine"))![1];
  const tree = pine();
  const light = model.children.find((o) => o.type === "PointLight")!;
  expect(light.position.y).toBe(6);
  expect(tree.count).toBe(1);
  b.planting.preview(new Set([0]), () => 2700);
  expect(tree.instanceMatrix.array[13]).toBeCloseTo(2.7);
  b.planting.restore();
  expect(tree.instanceMatrix.array[13]).toBe(4);
  y = 5500;
  b.followSoil();
  b.refreshPlants(true);
  expect(tree.instanceMatrix.array[13]).toBe(5.5);
  expect(light.position.y).toBe(7.5);
  expect(b.state.blocks[0].y).toBe(4100);
  y = NaN;
  b.followSoil();
  b.refreshPlants(true);
  expect(tree.count).toBe(0);
  expect(light.visible).toBe(false);
  y = 4000;
  b.refreshPlants(true);
  expect(pine().count).toBe(1);
});

it("validates the complete station landing group near the corners of expanded maps", () => {
  const deck = { height: () => 3500, water: () => -Infinity, clear: () => true };
  const spawn = { ...defaultEntrance, x: 150000, z: -150000, floor: 3500 };
  expect(checkArrival(spawn, deck).ok).toBe(false);
  expect(checkArrival(spawn, deck, 160000).ok).toBe(true);
  expect(checkArrival({...spawn, x:158000}, deck, 160000).message).toContain("Outside walking area");
});
