import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { PaintedWorkbench } from "../src/mesh-bench-painted.js";
import { trialBench } from "../src/mesh-bench.js";

afterEach(() => vi.unstubAllGlobals());

function stand(xr = false) {
  const hand = new T.Group(), camera = new T.PerspectiveCamera(65, 1.6, .01, 30);
  const tracked = { visible: false, joints: { "index-finger-tip": hand, "thumb-tip": hand } };
  const f = { panel: "studio", view: { active: true }, group: new T.Group(), blockout: { state: {} },
    editorCamera: camera, inXR: xr, warning: vi.fn() };
  const kit = {
    scene: new T.Scene(), head: new T.Vector3(0, 1.6, 0), controls: { add() {} },
    editorXR: () => ({ getController: () => hand, getHand: () => tracked, getSession: () => ({ visibilityState: "visible" }) }),
    editorRayBlocked: vi.fn(() => false),
  };
  const mesh = new T.Mesh(new T.PlaneGeometry(.3, .4)), source = mesh.geometry;
  const root = new T.Group(), outline = new T.Box3Helper(new T.Box3().setFromObject(mesh));
  root.add(mesh, outline);
  const model = {
    root, outline, dragSelection: { mesh, ids: Uint32Array.of(0, 1) }, revision: 0,
    canUndo: false, canRedo: false,
    pick: vi.fn((ray: T.Raycaster) => { root.updateWorldMatrix(true, true); return ray.intersectObject(mesh).length > 0; }),
    reshape: vi.fn(() => { model.canUndo = true; model.revision++; }),
    history: vi.fn((redo: boolean) => { model.canUndo = redo; model.canRedo = !redo; }),
    beginStroke: vi.fn(() => true), dragStroke: vi.fn(), endStroke: vi.fn(),
  };
  class Bench extends PaintedWorkbench {
    model = model;
    axis = 1;
    painting = false;
    pointMode = false;
    ink = 0x123456;
    radius = 3;
    changed() {}
  }
  const bench = new Bench(f as never, kit as never);
  bench.frame();
  bench.view!.root.add(root);
  root.scale.setScalar(.5);
  root.rotation.y = .32;
  const ray = (y = 0) => {
    const at = root.localToWorld(new T.Vector3(0, y, .4));
    const direction = root.localToWorld(new T.Vector3(0, y, 0)).sub(at).normalize();
    hand.position.copy(at);
    hand.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), direction);
    return new T.Raycaster(at, direction);
  };
  const grip = (a: T.Vector3 | null, b: T.Vector3 | null = null, blocked = false) => bench.grab(a, b, false, blocked);
  if (xr) grip(null);
  return { bench, model, source, mesh, ray, hand, tracked, grip, kit, f };
}

it("keeps one desk owner, restores the source before one commit and routes empty history locally", () => {
  const { bench, model, source, mesh, ray } = stand();
  const down = (pointerId: number, button = 0) => bench.down({ pointerId, button } as PointerEvent, ray());
  const history = bench.importedHistory!;
  history.stepHistory(false);
  down(4);
  down(5, 1);
  bench.release(5);
  expect(bench.brushPointer).toBe(4);
  bench.dragPaint(ray(.025));
  bench.dragPaint(ray(.05));
  expect(mesh.geometry.attributes.position.getY(0)).toBeCloseTo(.25);
  expect(mesh.geometry.attributes.position.getY(2)).toBeCloseTo(-.2);
  expect(source.attributes.position.getY(0)).toBeCloseTo(.2);
  bench.release(4);
  bench.release(4);
  expect(mesh.geometry).toBe(source);
  expect(model.reshape).toHaveBeenCalledExactlyOnceWith("y", 50);
  down(8);
  history.stepHistory(false);
  bench.dragPaint(ray(-.03));
  bench.finishTransform(true);
  expect(model.history).not.toHaveBeenCalled();
  expect(mesh.geometry).toBe(source);
  history.stepHistory(false);
  history.stepHistory(true);
  expect(model.history.mock.calls).toEqual([[false], [true]]);
  expect(bench.draft.past).toHaveLength(0);
});

it("keeps trigger paint through a competing grip, cancels lost tracking and latches until release", () => {
  const { bench, model, ray, hand, grip, tracked } = stand(true);
  bench.painting = true;
  bench.pick(ray(), -1);
  expect(grip(hand.position)).toBe(false);
  bench.pick(ray(), -2);
  bench.dragPaint(ray(.02));
  bench.release(-1);
  expect(grip(hand.position)).toBe(true);
  expect(model.beginStroke).toHaveBeenCalledTimes(1);
  expect(model.endStroke).toHaveBeenCalledExactlyOnceWith(false);
  grip(null);
  tracked.visible = true;
  grip(hand.position);
  hand.visible = false;
  grip(null);
  hand.visible = true;
  grip(hand.position);
  expect(model.endStroke.mock.calls).toEqual([[false], [true]]);
  expect(model.beginStroke).toHaveBeenCalledTimes(2);
});

it("converts a grip to a two-hand lift without committing the pull or moving the eye", () => {
  const { bench, ray, hand, grip, mesh, source, model, f } = stand(true);
  const at = ray().ray.origin.clone(), eye = f.editorCamera.position.clone();
  grip(at);
  ray(.03);
  grip(hand.position);
  expect(mesh.geometry).not.toBe(source);
  const left = at.clone().addScalar(-.1), right = at.clone().addScalar(.1);
  grip(left, right);
  const y = bench.view!.root.position.y;
  grip(left.setY(left.y + .1), right.setY(right.y + .1));
  grip(left);
  grip(null);
  expect(bench.view!.root.position.y).toBeCloseTo(y + .1);
  expect(f.editorCamera.position).toEqual(eye);
  expect(model.pick).toHaveBeenCalledTimes(1);
  expect(mesh.geometry).toBe(source);
  expect(model.reshape).not.toHaveBeenCalled();
});

it("finishes a released pull before switching studies and discards a still-held preview", async () => {
  const { HandDriver } = await import("../src/mesh-hands-driver.js");
  const { BenchSession } = await import("../src/mesh-bench-session.js");
  const worker = new BenchSession();
  const replies: Array<() => void> = [];
  const hands = new HandDriver({
    send(id, job) { replies.push(() => hands.receive({ id, result: worker.request(job) })); },
    show() {}, changed() {}, highlight() {},
  });
  const drain = () => { while (replies.length) replies.shift()!(); };
  const bytes = () => Buffer.from(new Uint8Array(hands.committed!.skin.position.buffer));
  const pull = () => {
    hands.down({ origin: [0, 60, 260], direction: [0, 0, -1], radius: 6 });
    hands.move({ origin: [8, 60, 260], direction: [0, 0, -1], radius: 6 });
  };
  hands.open("Mug");
  drain();
  const before = bytes();
  pull();
  hands.release();
  hands.open("Chair");
  hands.choose("cut"); // A change of tool must not reinterpret the pending pull.
  hands.open("Hand");
  drain();
  expect(hands.name).toBe("Hand");
  expect(hands.canUndo).toBe(false);
  hands.open("Mug");
  drain();
  const edited = bytes();
  expect(edited.equals(before)).toBe(false);
  expect(hands.canUndo).toBe(true);
  hands.history();
  drain();
  expect(bytes().equals(before)).toBe(true);
  pull();
  replies.shift()!(); // Pick has returned, preview is still in flight.
  hands.open("Hand");
  hands.release();
  drain();
  expect(hands.name).toBe("Hand");
  hands.open("Mug");
  drain();
  expect(hands.canUndo).toBe(false);
  expect(hands.canRedo).toBe(true);
  hands.history(true);
  drain();
  expect(bytes().equals(edited)).toBe(true);
});

it.each([false, true])("discards a late release before the first frame after leaving XR=%s", xr => {
  const { bench, model, ray, f, mesh, source } = stand(xr);
  const id = xr ? -1 : 13;
  bench.painting = xr;
  bench.pick(ray(), id);
  bench.dragPaint(ray(.04));
  f.inXR = !xr;
  bench.release(id);
  bench.frame();
  if (xr) expect(model.endStroke).toHaveBeenCalledExactlyOnceWith(true);
  expect(mesh.geometry).toBe(source);
  expect(model.reshape).not.toHaveBeenCalled();
  expect(bench.gestureActive).toBe(false);
});

it("cancels a pull and retires the old history even if the next model has edits", () => {
  const { bench, model, ray, mesh, source } = stand();
  const next = stand().model;
  const old = bench.importedHistory!;
  bench.pick(ray(), 2);
  bench.dragPaint(ray(.04));
  expect(mesh.geometry).not.toBe(source);
  next.canUndo = true;
  bench.model = next;
  bench.frame();
  bench.release(2);
  expect(mesh.geometry).toBe(source);
  expect(model.reshape).not.toHaveBeenCalled();
  expect(old.canUndo).toBe(false);
  old.stepHistory(false);
  expect(next.history).not.toHaveBeenCalled();
  const undo = bench.importedHistory!.stepHistory;
  undo(false);
  expect(next.history).toHaveBeenCalledExactlyOnceWith(false);
});

it("ends a two-hand lift at a model switch and waits for fresh grips", () => {
  const { bench, grip } = stand(true);
  const left = new T.Vector3(-.2, 1, 0), right = new T.Vector3(.2, 1, 0);
  grip(left, right);
  expect(bench.gestureActive).toBe(true);
  bench.model = stand(true).model;
  bench.frame();
  const at = bench.view!.root.position.clone();
  grip(left.setY(1.2), right.setY(1.2));
  grip(left);
  expect(bench.gestureActive).toBe(false);
  expect(bench.view!.root.position).toEqual(at);
  grip(null);
  grip(left, right);
  expect(bench.gestureActive).toBe(true);
  grip(null);
});

it("cancels over the wrist, ignores a competing trigger and recovers from a rejected point move", () => {
  const { bench, ray, hand, grip, mesh, source, model, kit, f } = stand(true);
  bench.pointMode = true;
  grip(ray().ray.origin);
  bench.pick(ray(), -1);
  expect(model.pick).toHaveBeenCalledTimes(1);
  grip(ray(.03).ray.origin);
  kit.editorRayBlocked.mockReturnValueOnce(true);
  grip(hand.position);
  grip(hand.position);
  grip(null);
  expect(mesh.geometry).toBe(source);
  expect(model.reshape).not.toHaveBeenCalled();
  model.reshape.mockImplementationOnce(() => { throw Error("Folded face"); });
  grip(ray().ray.origin);
  grip(ray(.03).ray.origin);
  grip(null);
  expect(f.warning).toHaveBeenCalledExactlyOnceWith("Folded face");
  expect(mesh.geometry).toBe(source);
  expect(bench.gestureActive || bench.canUndo).toBe(false);
});

it("leaves the Tidekeeper route to the importer and owns empty history for a mesh trial", () => {
  vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("__paintedModels", true);
  vi.stubGlobal("location", { pathname: "/", search: "?studio=tidekeeper" });
  expect(trialBench({} as never)).toBeUndefined();
  vi.stubGlobal("location", { pathname: "/", search: "?mesh=1" });
  const mesh = trialBench({} as never)!;
  expect(mesh.canUndo || mesh.canRedo).toBe(false);
  mesh.stepHistory(false);
  expect(mesh.hands.busy).toBe(false);
});

it("offers a temporary mesh study only on its own tour link, with no draft or import actions", async () => {
  vi.stubGlobal("__questTour", true);
  vi.stubGlobal("__roomFittings", false);
  vi.stubGlobal("__forgePreview", false);
  for (const [pathname, search] of [["/other", "?mesh=1"], ["/", "?mesh=1&studio=tidekeeper"], ["/", "?tour=worlds"]]) {
    vi.stubGlobal("location", { pathname, search });
    expect(trialBench({} as never)).toBeUndefined();
  }
  vi.stubGlobal("location", { pathname: "/", search: "?mesh=1" });
  const { PaintedBench } = await import("../src/painted-model-bench.js");
  const f = { panel: "studio", view: { active: true } };
  const bench = new PaintedBench(f as never, { controls: { add() {} } } as never);
  expect(bench.mesh).toBeDefined();
  expect(bench.importedHistory).toBe(bench.mesh);
  const rows: string[] = [];
  bench.actions(row => rows.push(row.id));
  expect(rows).toContain("fg-studio-mesh-bench-undo");
  expect(rows.every(id => id.startsWith("fg-studio-mesh-bench-"))).toBe(true);
  const original = JSON.stringify(bench.draft.model);
  await expect(bench.openModel(new Blob())).rejects.toThrow("Finish the current edit first.");
  bench.importedHistory!.stepHistory(false);
  expect(JSON.stringify(bench.draft.model)).toBe(original);
  vi.stubGlobal("__forgePreview", true);
  expect(trialBench({} as never)).toBeUndefined();
  vi.stubGlobal("__forgePreview", false);
  vi.stubGlobal("__questTour", false);
  expect(trialBench({} as never)).toBeUndefined();
});
