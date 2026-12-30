import { expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import * as T from "three";
import { Workbench } from "../src/studio-bench.js";
import { cage, elements } from "../src/studio-cage.js";
import { decodeDraft } from "../src/studio-model.js";

function fixture(yaw = 0) {
  const said: string[] = [];
  const f = { panel: "studio", inXR: false, studioShell: true, headset: new EventTarget(), group: new T.Group(), view: { active: true },
    editorCamera: new T.PerspectiveCamera(), blockout: { state: { blocks: [], lights: [] } }, warning: (m: string) => { said.push(m); }, refuse: (m: string) => { said.push(m); } };
  const kit = { scene: new T.Scene(), head: new T.Vector3(0, 1.6, 0), controls: { add() {} } };
  const bench = new Workbench(f as never, kit as never), actions = new Map<string, UiAction>();
  bench.actions(a => actions.set(a.id, a));
  bench.frame();
  const run = (id: string, value?: string) => actions.get("fg-studio-" + id)!.act(value as never);
  run("new");
  bench.draft.transform({ x: 0, y: 50, z: 0, width: 100, height: 100, depth: 200, yaw });
  bench.update();
  const d = bench.draft, edit = bench.edit as never as { choose(i: number, add: boolean): void };
  const shape = () => cage(d.part.shape, d.part.edits);
  const size = () => [d.part.width, d.part.height, d.part.depth];
  /** The corner points of an element, in millimetres. */
  const mm = (ids: number[]) => ids.map(i => shape().points[i].map((n, k) => Math.round(n * size()[k] / 1000)));
  const height = (ids: number[]) => ids.reduce((s, i) => s + shape().points[i][1], 0) / ids.length;
  const top = () => { const faces = shape().faces, i = faces.reduce((best, ids, at) => height(ids) > height(faces[best]) + .5 ? at : best, 0); edit.choose(i, false); bench.update(); return i; };
  const range = (id: string) => { const s = actions.get("fg-studio-" + id)!.slider as { value(): number; studio: { min: number } }; return s.value() + s.studio.min; };
  return { bench, d, run, said, shape, mm, top, range, actions, edit, set: (id: string, n: number) => run(id, String(n - (actions.get("fg-studio-" + id)!.slider as { studio?: { min: number } }).studio!.min)) };
}

it("puts the arrows, the ring and the cube on a face, an edge and a point", () => {
  const { bench, run, top } = fixture();
  expect(bench.handleSubject()!.axes).toBe("xyzrs");
  run("mesh-Face");
  top();
  const face = bench.handleSubject()!;
  expect(face.axes).toBe("xyzrs");
  expect(face.center.toArray().map(n => Math.round(n * 1000))).toEqual([0, 100, 0]);
  const before = bench.edit.picked;
  run("mesh-Edge");
  expect(bench.edit.picked).not.toBe(before);
  expect(bench.handleSubject()!.axes).toMatch(/^xyzr?s$/);
  run("mesh-Vertex");
  // One point has no size and no direction.
  expect(bench.handleSubject()!.axes).toBe("xyz");
});

it("moves, scales and turns a face in one undo step each, with steps a saved model already knows", () => {
  const { bench, d, run, mm, top, shape, said } = fixture();
  run("mesh-Face");
  const at = top(), past = d.past.length, plain = JSON.stringify(d.model);
  bench.handleSubject()!.commit("y", 20);
  expect(new Set(mm(shape().faces[at]).map(p => p[1]))).toEqual(new Set([70]));
  bench.handleSubject()!.commit("size", .5);
  expect(mm(shape().faces[at]).map(p => [Math.abs(p[0]), Math.abs(p[2])])).toEqual(Array(4).fill([25, 50]));
  bench.handleSubject()!.commit("turn", 30);
  // Every corner stays as far from the middle, 30° farther round.
  const [x, , z] = mm(shape().faces[at]).reduce((a, b) => b[0] > a[0] ? b : a);
  expect(Math.hypot(x, z)).toBeCloseTo(Math.hypot(25, 50), 0);
  expect(Math.atan2(x, z) * 180 / Math.PI).toBeCloseTo(Math.atan2(25, 50) * 180 / Math.PI + 30, 0);
  expect(d.past.length).toBe(past + 3);
  expect(decodeDraft(JSON.stringify(d.model))).toEqual(d.model);
  for (let i = 0; i < 3; i++) d.history();
  expect(JSON.stringify(d.model)).toBe(plain);
  expect(said).toEqual([]);
  // So far a turn would fold the sides over: it says so and changes nothing.
  bench.handleSubject()!.commit("turn", 120);
  expect(said).toHaveLength(1);
  expect(JSON.stringify(d.model)).toBe(plain);
});

it("shows a drag of the widgets without a change, and gives the mesh back when it is let go of", () => {
  const { bench, d, run, top } = fixture();
  run("mesh-Face");
  top();
  const plain = JSON.stringify(d.model), mesh = bench.view!.parts.meshes[0], s = bench.handleSubject()!;
  s.preview!("y", 30);
  expect(mesh.visible).toBe(false);
  expect(JSON.stringify(d.model)).toBe(plain);
  s.restore!();
  expect(bench.view!.parts.meshes[0].visible).toBe(true);
});

it("follows a turned part", () => {
  const { bench, run, top, mm, shape } = fixture(90);
  run("mesh-Face");
  const at = top(), s = bench.handleSubject()!;
  expect(s.basis).toBeCloseTo(Math.PI / 2);
  s.commit("x", 10);
  expect(Math.max(...mm(shape().faces[at]).map(p => p[0]))).toBe(60);
});

it("sets the distance of the tool just used by a drag or a number, as part of the same undo step", () => {
  const { bench, d, run, top, mm, shape, actions, set } = fixture();
  run("mesh-Face");
  const at = top(), past = d.past.length;
  expect(actions.get("fg-studio-mesh-tool")!.hidden!()).toBe(true);
  run("mesh-Extrude");
  expect(actions.get("fg-studio-mesh-tool")!.hidden!()).toBe(false);
  const high = () => mm(shape().faces[at])[0][1];
  expect(high()).toBe(65);
  run("mesh-step", "39");
  expect(high()).toBe(90);
  // Up by 20 mm on the stand, seen from the front.
  const mesh = bench.view!.parts.meshes[0], centre = new T.Vector3(0, .9, 0).applyMatrix4(mesh.matrixWorld);
  bench.view!.root.updateMatrixWorld(true);
  const up = new T.Vector3(0, 1, 0).transformDirection(mesh.matrixWorld), front = new T.Vector3(0, 0, -1).transformDirection(mesh.matrixWorld);
  const mmLong = new T.Vector3().setFromMatrixColumn(mesh.matrixWorld, 1).length() / 100;
  const eye = centre.clone().addScaledVector(front, -1), ray = new T.Ray(eye, front);
  const hit = { point: centre, distance: 1, object: mesh } as unknown as T.Intersection;
  bench.edit.start(1, ray, hit, mesh);
  bench.edit.move(1, new T.Ray(eye.clone().addScaledVector(up, 20 * mmLong), front), false);
  expect(high()).toBe(90);
  bench.edit.end(1);
  expect(high()).toBe(110);
  expect(d.past.length).toBe(past + 1);
  expect(d.part.edits).toHaveLength(1);
  // The next thing done ends it.
  bench.handleSubject()!.commit("x", 5);
  expect(actions.get("fg-studio-mesh-tool")!.hidden!()).toBe(true);
  // A typed place is exact and measured from the middle of the stand.
  set("mesh-at-y", 200);
  expect(high()).toBe(150);
});

it("goes on after 48 steps by writing the mesh once", () => {
  const { bench, d, run, top, said, shape } = fixture();
  run("mesh-Face");
  top();
  for (let i = 0; i < 50; i++) bench.handleSubject()!.commit("y", 1);
  expect(said).toEqual([]);
  expect(d.part.edits!.length).toBeLessThan(10);
  expect(d.part.edits![0][0]).toBe("Mesh");
  expect(Math.max(...shape().points.map(p => p[1]))).toBe(1000);
  expect(elements(shape(), "Face")).toHaveLength(6);
});

it("lets go of the part at a press on empty space, but not at a drag that turns the view", () => {
  const { bench, d, run } = fixture();
  run("new-Box");
  const mesh = bench.view!.parts.meshes[0], ray = (hit: boolean) => {
    bench.view!.root.updateMatrixWorld(true);
    const to = new T.Vector3().setFromMatrixPosition(mesh.matrixWorld), from = to.clone().add(new T.Vector3(0, hit ? 0 : 5, 2));
    return new T.Raycaster(from, new T.Vector3(0, 0, -1));
  };
  const at = (x: number, more = {}) => ({ button: 0, pointerId: 1, clientX: x, clientY: 0, detail: 1, ...more }) as PointerEvent;
  const press = (hit: boolean, to = 0, more = {}, cancel = false) => { bench.down(at(0, more), ray(hit)); if (to) bench.move(at(to, more)); bench.release(1, cancel); };
  vi.stubGlobal("window", { innerWidth: 1000, innerHeight: 800 });
  const part = () => { d.selection.depth = 9; };
  part(); press(true);
  expect(d.selection.depth).toBe(9);
  for (const [to, more, cancel] of [[60, {}, false], [0, { ctrlKey: true }, false], [0, { shiftKey: true }, false], [0, { button: 1 }, false], [0, {}, true]] as const) {
    press(false, to, more, cancel);
    expect(d.selection.depth, JSON.stringify([to, more, cancel])).toBe(9);
  }
  // A hand is never quite still.
  press(false, 2);
  expect(d.selection.depth).toBe(0);
  // Faces and points stay open.
  part(); run("mesh-Face"); press(false);
  expect(bench.edit.editing).toBe(true);
  expect(d.selection.depth).toBe(9);
  vi.unstubAllGlobals();
});
