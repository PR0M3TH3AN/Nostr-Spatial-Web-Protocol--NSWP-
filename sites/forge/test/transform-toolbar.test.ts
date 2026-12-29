// Move, scale and rotate on the small toolbar beside the axes: one kind of widget at a time, and the arrow keys for whoever doesn't point.
import { expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import * as T from "three";
import { Handles } from "../src/handles.js";
import { screenRight } from "../src/overview.js";
import { TransformHandles, gripsFor, usableTool, type Operation, type Subject } from "../src/transform-handles.js";
import { keyStep } from "../src/transform-toolbar.js";
import { trace } from "../src/voxel/sketch.js";
import type { Studio } from "../src/voxel/studio.js";

function harness(axes = "xyzrs") {
  const h = new TransformHandles(), parent = new T.Group(), camera = new T.PerspectiveCamera(60, 1, .01, 100), did: Operation[] = [];
  camera.position.set(0, 0, 5); camera.updateMatrixWorld();
  const s: Subject = { parent, center: new T.Vector3(), extent: new T.Vector3(1, 1, 1), axes, step: 50, angle: 15, yaw: 0, commit: (op) => did.push(op) };
  h.show(s, camera, false);
  const span = h.root.children[0]!.scale.x;
  const ray = (x: number, y: number) => new T.Ray(camera.position.clone(), new T.Vector3(x * span, y * span, 0).sub(camera.position).normalize());
  /** Which grip answers at the upright arrow, at the cube and at the ring. Seen from here the ring lies across the other arrows. */
  const at = () => ([[0, .82], [.59, .59], [1.22, 0]] as const).map(([x, y]) => { h.show(s, camera, false); return h.point(ray(x, y), 1) ? h.hovering : undefined; });
  return { h, at, ray, s, camera, did };
}

it("shows one kind of widget at a time, and all of them where none was chosen", () => {
  const { h, at } = harness();
  expect(at()).toEqual(["y", "size", "turn"]);
  h.grip = "move"; expect(at()).toEqual(["y", undefined, undefined]);
  h.grip = "scale"; expect(at()).toEqual([undefined, "size", undefined]);
  h.grip = "rotate"; expect(at()).toEqual([undefined, undefined, "turn"]);
  h.grip = undefined; expect(at()).toEqual(["y", "size", "turn"]);
});
it("falls back to a widget the chosen thing has", () => {
  const { h, at } = harness("xyz");
  h.grip = "rotate";
  expect([h.usable, at()]).toEqual(["move", ["y", undefined, undefined]]);
  expect([usableTool("s", "move"), usableTool("", "move"), gripsFor("xzr", "move")]).toEqual(["scale", undefined, "xz"]);
});
it("drops a drag when another widget is chosen, and changes nothing", () => {
  const { h, ray, did } = harness();
  expect(h.point(ray(.82, 0), 1, true)).toBe(true);
  h.move(ray(1.4, 0), 1);
  h.grip = "rotate";
  h.end(1);
  expect([h.dragging, did]).toEqual([false, []]);
});
it("leaves only the beads that go with the widget", () => {
  const dots = new Handles(), room = { x: 0, y: 0, z: 0, w: 4000, h: 3000, d: 4000, type: "room", thickness: 200 } as Studio["blocks"][number];
  const count = (b: typeof room, tool?: "move" | "scale" | "rotate") => { dots.show(b, .1, true, tool); return dots.mesh.visible ? dots.mesh.count : 0; };
  expect([count(room), count(room, "move"), count(room, "scale"), count(room, "rotate")]).toEqual([6, 0, 5, 0]);
  const line = trace("wall", [[0, 0], [3000, 0], [6000, 2000]], 0, 3000, 200, "gray"), points = line.sketch!.points.length;
  // The points of a drawn wall can be moved with Move too.
  expect([count(line, "move"), count(line, "scale"), count(line, "rotate")]).toEqual([points, points + 1, 0]);
});
it("moves the way an arrow key points on the screen", () => {
  const s = { axes: "xyzrs", step: 500, angle: 15 }, camera = new T.PerspectiveCamera(), map = new T.Group();
  const right = (yaw: number, turned = 0) => { camera.rotation.y = yaw; camera.updateMatrixWorld(); map.rotation.y = turned; map.updateMatrixWorld(); return screenRight(camera, map); };
  expect(keyStep("ArrowRight", false, "move", s, right(0))).toEqual(["x", 500]);
  expect(keyStep("ArrowUp", false, "move", s, right(0))).toEqual(["z", -500]);
  // Looking along +x: right is +z.
  expect(keyStep("ArrowUp", false, "move", s, right(-Math.PI / 2))).toEqual(["x", 500]);
  expect(keyStep("ArrowRight", true, "move", s, right(-Math.PI / 2))).toEqual(["z", 10]);
  // The map itself may be turned on its table.
  expect(keyStep("ArrowRight", false, "move", s, right(0, Math.PI))).toEqual(["x", -500]);
  expect(keyStep("PageUp", false, "move", s, right(0))).toEqual(["y", 500]);
  expect(keyStep("ArrowLeft", false, "rotate", s, right(0))).toEqual(["turn", 15]);
  expect(keyStep("ArrowUp", true, "scale", s, right(0))).toEqual(["size", 1.01]);
  expect(keyStep("ArrowRight", false, "move", { ...s, axes: "yz" }, right(0))).toBeUndefined();
  expect(keyStep("KeyA", false, "move", s, right(0))).toBeUndefined();
});
it("has no menu button that steps a move, a turn or a size", () => {
  // The owner's rule of 27 December 2026. Studio's own rows are the Studio branch's to change.
  const dir = new URL("../src/", import.meta.url), found: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && !/^(studio-|painted-model)/.test(f))) {
    readFileSync(new URL(file, dir), "utf8").split("\n").forEach((line, i) => { if (/label:.*"(Move [XYZ] ?[−+"]|Turn (left|right|−|\+)|Size [−+]|(Lift|Lower) \d)/.test(line)) found.push(file + ":" + (i + 1)); });
  }
  expect(found).toEqual([]);
});
