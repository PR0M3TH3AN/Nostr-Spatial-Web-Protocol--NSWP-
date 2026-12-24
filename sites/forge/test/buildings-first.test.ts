import { Group, Scene } from "three";
import { expect, it } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { groundLast } from "../src/ground-order.js";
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
