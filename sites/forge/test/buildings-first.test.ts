import { Group, InstancedMesh, Scene, Vector3, type Material } from "three";
import { expect, it } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { BEFORE_WALLS } from "../src/before-ground.js";
import { groundIs, groundLast } from "../src/ground-order.js";
import { PlacedModels } from "../src/studio-instances.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { TerrainMesh } from "../src/visibility.js";
import { footprint, layout, studio } from "../src/voxel/studio.js";

it("draws walls, roofs and traced shapes before the ground they hide", () => {
  const model = new Group(), b = new Blockout(new Scene(), model, groundMaterial()), ground = new TerrainMesh();
  model.add(ground);
  const room = footprint("room", [0, 4, 0], [6, 4, 5], 500, 3000, 200, "gray");
  b.apply(layout({ ...studio(), blocks: [{ ...room, roof: true }] }));
  const first = () => b.captureObjects().every((o) => o.renderOrder < ground.renderOrder);
  expect(b.captureObjects().length).toBeGreaterThan(1);
  expect(first()).toBe(true);
  // The drawing order test moves the ground alone, there and back.
  groundLast(model, true);
  expect(first()).toBe(true);
  groundLast(model, false);
  expect([ground.renderOrder, first()]).toEqual([0, true]);
});

it("draws furniture near by before the walls it hides, and what stands farther off after them", () => {
  const scene = new Scene(), model = new Group(), b = new Blockout(scene, model, groundMaterial()), group = new Group(), placed = new PlacedModels(group);
  const pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 100 };
  placed.apply(putModel(putModel(undefined, lantern(), pose), lantern(), { ...pose, x: 25000 }), () => 0);
  const see = (o: InstancedMesh) => [o.material as Material | Material[]].flat().some((m) => m.transparent);
  const things = () => (group.children as InstancedMesh[]).filter((o) => o.name.startsWith("forge-object-")), solid = () => things().filter((o) => !see(o));
  /** By where each one's only copy stands. */
  const at = (x: number) => solid().filter((o) => Math.abs(o.boundingSphere!.center.x - x) < 5).map((o) => o.renderOrder);
  const walls = Math.min(...b.captureObjects().map((o) => o.renderOrder));
  placed.viewer(new Vector3(1, 1.6, 0));
  expect(at(0).length).toBeGreaterThan(1);
  expect(new Set(at(0))).toEqual(new Set([BEFORE_WALLS]));
  expect(BEFORE_WALLS).toBeLessThan(walls);
  expect(new Set(at(25))).toEqual(new Set([0]));
  // Glass keeps its turn: that shows in the picture.
  for (const o of things().filter(see)) expect(o.renderOrder).toBe(0);
  placed.viewer(new Vector3(12.5, 1.6, 0));
  expect(new Set(solid().map((o) => o.renderOrder))).toEqual(new Set([0]));
  placed.viewer(new Vector3(24, 1.6, 0));
  expect([new Set(at(0)), new Set(at(25))]).toEqual([new Set([0]), new Set([BEFORE_WALLS])]);
  // The drawing order test moves the ground and what is far, and leaves these alone.
  const ground = new TerrainMesh();
  scene.add(ground, group);
  for (const [last, far] of [[true, true], [false, false]] as const) {
    groundLast(scene, last, far);
    expect([groundIs(scene, last, far), new Set(at(25))]).toEqual([true, new Set([BEFORE_WALLS])]);
  }
});
