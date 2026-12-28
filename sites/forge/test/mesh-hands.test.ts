import { Workbench } from "../src/studio-bench.js";
import { Wrist } from "../src/wrist.js";
import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { BenchSession, type Job, type Mark, type Picture, type Probe } from "../src/mesh-bench-session.js";
import { study } from "../src/mesh-bench-studies.js";
import { trialBench } from "../src/mesh-bench.js";
import { HandDriver } from "../src/mesh-hands-driver.js";
import { displacement, Lift, probe, stroke } from "../src/mesh-hands.js";
import { chair, hand } from "../src/mesh/studies.js";
import { check, crossings, ends, evaluate, type V } from "../src/mesh/index.js";
import type { UiAction } from "nswp-sdk/ui";

afterEach(() => vi.unstubAllGlobals());
const front = (x: number, y: number): Probe => ({ origin: [x, y, 260], direction: [0, 0, -1], radius: 6 });
const touch = (tip: V): Probe => ({ ...front(0, 60), tip });
function bytes(p: Picture) {
  return Buffer.concat([p.skin, p.wire].flatMap(group =>
    Object.values(group).filter(ArrayBuffer.isView).map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
}

function stand() {
  const worker = new BenchSession(), queue: { id: number; job: Job }[] = [];
  let shown: Picture, mark: Mark | undefined;
  const hands = new HandDriver({
    send(id, job) { queue.push({ id, job }); },
    show(p) { shown = p; },
    highlight(m) { mark = m; },
    changed() {},
  });
  function next() {
    const { id, job } = queue.shift()!;
    hands.receive({ id, result: worker.request(job) });
    return job;
  }
  hands.open("Mug");
  next();
  return { hands, queue, next, mark: () => mark, shown: () => shown };
}

it("needs both the trial build and the link switch", () => {
  vi.stubGlobal("location", { search: "?mesh=1" });
  expect(trialBench({} as never)).toBeUndefined();
  vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("location", { search: "?mesh=0" });
  expect(trialBench({} as never)).toBeUndefined();
  vi.stubGlobal("location", { search: "?mesh=1" });
  expect(trialBench({} as never)).toBeDefined();
});

it("opens the actual review command lists and only starts the chair with mirror", () => {
  const { hands, next } = stand();
  for (const [name, make] of [["Chair", chair], ["Hand", hand]] as const) {
    expect(JSON.parse(JSON.stringify(make()))).toEqual(JSON.parse(readFileSync("sites/forge/review/figures/" + name.toLowerCase() + ".commands.json", "utf8")));
    hands.open(name);
    next();
    expect(hands.mirror).toBe(name === "Chair");
    expect(hands.committed!.skin.index.length).toBeGreaterThan(1000);
    expect(hands.canUndo).toBe(false);
    const probe = front(0, name === "Chair" ? 470 : 0);
    hands.hover([probe]);
    next();
    hands.down(probe);
    next();
    expect(hands.selected?.selection.kind).toBe("face");
    hands.cancel();
  }
});

it("has a hollow cup with a joined handle, consistent winding and no crossings", () => {
  const cup = study("Mug");
  for (const m of [cup, evaluate(cup)]) {
    expect(check(m)).toMatchObject({ border: [], nonManifold: [], winding: [], folded: [], unused: [], thin: [] });
    expect(crossings(m)).toEqual({ faces: [], truncated: false });
  }
});

it("prefers a touching hand, shows real face boundaries and snaps to points and lines before grip", () => {
  const { hands, next, mark } = stand();
  const probes = [front(1, 73), touch([49, 89, 0])];
  hands.hover(probes);
  next();
  const face = mark()!;
  expect(face.slot).toBe(1);
  expect(face.outline.length).toBe(4);
  expect(face.normal[0]).toBeCloseTo(1);
  for (const tool of ["edge", "point"] as const) {
    hands.choose(tool);
    hands.hover(probes);
    next();
    const hit = mark()!;
    expect(hit.selection.kind).toBe(tool);
    expect(hit.outline.every(p => face.outline.includes(p))).toBe(true);
    if (tool === "edge") expect(ends(hit.selection.ids[0])).toHaveLength(2);
    expect(hands.canUndo).toBe(false);
  }
  hands.hover([front(200, 200)]);
  next();
  expect(mark()).toBeUndefined();
});

it("tracks a fingertip in millimetres through a scaled, rotated bench and a desk ray on its original plane", () => {
  const m = new T.Group();
  m.position.set(1, 2, 3);
  m.rotation.y = Math.PI / 2;
  m.scale.setScalar(2);
  const ray = new T.Ray(new T.Vector3(1.52, 2.12, 3), new T.Vector3(-1, 0, 0));
  const p = probe(m, ray, new T.Vector3(1.1, 2.12, 3));
  expect(p.tip![2]).toBeCloseTo(50);
  expect(p.radius).toBeCloseTo(9);
  const { hands, next, mark } = stand();
  hands.hover([p]);
  next();
  const hit = mark()!;
  expect(displacement(p, probe(m, ray, new T.Vector3(1.14, 2.12, 3)), hit)[2]).toBeCloseTo(20);
  expect(displacement(front(0, 60), front(8, 60), hit)[0]).toBeCloseTo(8);
});

it("sends one preview, drops superseded motion and ignores a late result on release", () => {
  const { hands, shown, next, queue } = stand();
  const before = bytes(shown());
  hands.down(front(0, 60));
  next();
  for (let i = 1; i <= 20; i++) hands.move(front(i, 60));
  expect(queue.length).toBe(1);
  const id = queue[0].id;
  expect(next()[0]).toBe("preview");
  expect(bytes(shown()).equals(before)).toBe(false);
  expect(hands.canUndo).toBe(false);
  expect(queue).toHaveLength(1);
  const last = shown();
  hands.release();
  hands.receive({ id, error: "old reply" });
  expect(next()[0]).toBe("preview");
  expect(shown()).toBe(last);
  const run = next();
  expect(run).toEqual(["run", [expect.anything(), ["brush", expect.objectContaining({ direction: [20, 0, expect.closeTo(0, 9)] })]]]);
  expect(queue).toHaveLength(0);
  expect(hands.canUndo).toBe(true);
  hands.history();
  next();
  expect(bytes(shown()).equals(before)).toBe(true);
  expect(hands.canUndo).toBe(false);
});

it("keeps the last good preview, cancels or refuses without touching history and recovers on a fresh worker", () => {
  const { hands, shown, next, queue } = stand();
  const start = shown();
  hands.down(front(0, 60));
  next();
  hands.move(front(8, 60));
  next();
  const preview = shown();
  hands.move(front(12, 60));
  hands.receive({ id: queue.shift()!.id, error: "bad preview" });
  expect(shown()).toBe(preview);
  hands.cancel();
  expect(shown()).toBe(start);
  hands.down(front(0, 60));
  hands.move(front(10, 60));
  hands.release();
  next();
  hands.receive({ id: queue.shift()!.id, error: "bad release" });
  expect(shown()).toBe(start);
  expect(hands.canUndo).toBe(false);
  hands.down(front(1, 60));
  hands.move(front(12, 60));
  hands.release();
  next();
  next();
  const accepted = bytes(shown());
  hands.lost();
  expect(hands.ready).toBe(false);
  hands.open("Mug");
  const { job, id } = queue.shift()!;
  hands.receive({ id, result: new BenchSession().request(job) });
  expect(bytes(shown()).equals(accepted)).toBe(true);
});

it("cuts once on a quick squeeze, pulls out the lip and restores each version byte for byte", () => {
  const { hands, next, shown } = stand();
  const mug = bytes(shown());
  hands.choose("cut");
  hands.down(front(8, 73));
  hands.release();
  next();
  expect(next()[0]).toBe("run");
  const cut = bytes(shown());
  expect(cut.length).toBeGreaterThan(mug.length);
  hands.choose("extrude");
  hands.down(touch([47, 119, 0]));
  next();
  hands.move(touch([68, 133, 0]));
  next();
  hands.release();
  next();
  const jug = bytes(shown());
  expect(jug.length).toBeGreaterThan(cut.length);
  for (const expected of [cut, mug]) {
    hands.history();
    next();
    expect(bytes(shown()).equals(expected)).toBe(true);
  }
  for (const expected of [cut, jug]) {
    hands.history(true);
    next();
    expect(bytes(shown()).equals(expected)).toBe(true);
  }
});

it("uses distance for clay pressure, leaves taps out of history and mirrors both sides", () => {
  const { hands, next, shown, mark } = stand();
  hands.down(touch([49, 89, 0]));
  hands.release();
  next();
  expect(hands.canUndo).toBe(false);
  for (const tool of ["smooth", "pinch", "crease", "inflate"] as const) {
    const cmd = stroke(tool, mark()!, [0, 13, 0], 40, true);
    expect(cmd[1]).toEqual(["brush", expect.objectContaining({ pressure: .5, tool, mirror: true })]);
  }
  hands.mirror = true;
  const before = shown().wire.position;
  hands.down(touch([49, 111, 0]));
  hands.move(touch([57, 111, 0]));
  hands.release();
  next();
  next();
  const after = shown().wire.position;
  expect(after[11 * 20 * 3]).toBeGreaterThan(before[11 * 20 * 3]);
  expect(after[(11 * 20 + 10) * 3]).toBeLessThan(before[(11 * 20 + 10) * 3]);
});

it("lifts around the two-hand midpoint without changing the parent", () => {
  const stage = new T.Group(), parent = new T.Group();
  parent.add(stage);
  stage.position.set(.1, .2, 0);
  const lift = new Lift(stage, new T.Vector3(-.1, 0, 0), new T.Vector3(.1, 0, 0));
  lift.move(new T.Vector3(0, .3, .2), new T.Vector3(0, .3, -.2));
  expect(stage.scale.x).toBeCloseTo(2);
  expect(stage.position.y).toBeCloseTo(.7);
  expect(stage.position.z).toBeCloseTo(-.2);
  expect(parent.position.length()).toBe(0);
});

// Exercise the actual Studio routes, including the wrist's page filtering.
// Only the worker transport and input devices are stand-ins.

class LocalWorker {
  private session = new BenchSession();
  onmessage?: (e: { data: unknown }) => void;
  postMessage({ id, job }: { id: number; job: Job }) {
    queueMicrotask(() => {
      try {
        const result = this.session.request(structuredClone(job));
        this.onmessage?.({ data: structuredClone({ id, result }) });
      } catch (e) { this.onmessage?.({ data: { id, error: String(e) } }); }
    });
  }
  terminate() {}
}

async function studio(xr: boolean) {
  vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("location", { search: "?mesh=1" });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", {});
  vi.stubGlobal("Worker", LocalWorker);
  const camera = new T.PerspectiveCamera(66, 1.6, .01, 100);
  camera.position.y = 1.6;
  camera.updateMatrixWorld();
  const f = {
    panel: "studio", view: { active: true }, group: new T.Group(), blockout: { state: {} },
    editorCamera: camera, inXR: xr, pen: { enabled: false },
  };
  const ray = new T.Group(), absent = new T.Group();
  absent.visible = false;
  const kit = {
    scene: new T.Scene(), head: camera.position.clone(), controls: { add() {} },
    drawnWith: { camera, renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }) } } },
    editorXR: () => ({
      getController: (slot: number) => slot ? ray : absent,
      getHand: () => ({ visible: false, joints: {} }),
      getSession: () => ({ visibilityState: "visible" }),
    }),
  };
  const bench = new Workbench(f as never, kit as never), wrist = new Wrist(f as never);
  Object.assign(f, { bench, wrist });
  const original = bench.draft.model;
  const rows: UiAction[] = [];
  bench.actions(a => rows.push(a));
  const actions = [...wrist.navigation(), ...wrist.rows(...rows)];
  const press = (key: string) => {
    const row = actions.find(a => a.id === (key === "edit" ? "fg-wrist-mesh" : "fg-studio-mesh-bench-" + key));
    expect(row, key).toBeDefined();
    expect(row!.hidden?.(), key).toBeFalsy();
    row!.act();
  };
  if (xr) { wrist.open(); press("edit"); }
  bench.frame();
  const { hands, view } = bench.mesh!;
  await vi.waitFor(() => expect(hands.name, hands.error).toBe("Chair"), { timeout: 3000 });
  expect(view.stage.parent).toBe(bench.view?.root);
  press("mug");
  await vi.waitFor(() => expect(hands.name, hands.error).toBe("Mug"));
  return { f, kit, bench, hands, view, camera, ray, original, press, actions };
}

it("keeps selection and history live without repainting a closed XR wrist or detached bench", async () => {
  const { f, kit, bench, hands, view, actions, press } = await studio(true);
  const mesh = bench.mesh!;
  let open = false;
  Object.assign(kit, { editorPaletteOpen: () => open });
  const repaint = vi.spyOn(kit.controls, "add");
  const visible = (id: string) => actions.some(a => a.id === "fg-studio-mesh-bench-" + id && !a.hidden?.());

  press("mode");
  hands.down(touch([49, 89, 0]));
  hands.release();
  await vi.waitFor(() => expect(mesh.handleSubject()?.axes).toBe("xyzrs"));
  expect(view.mark).toBe(hands.selected);
  expect(repaint).not.toHaveBeenCalled();
  open = true;
  expect(visible("ask")).toBe(true);
  expect(visible("undo")).toBe(false);

  open = false;
  mesh.handleSubject()!.commit("x", 4);
  await vi.waitFor(() => expect(mesh.canUndo).toBe(true));
  expect(view.skin.geometry.attributes.position.array).toBe(hands.committed!.skin.position);
  expect(view.mark).toBeUndefined();
  expect(repaint).not.toHaveBeenCalled();
  open = true;
  expect(visible("ask")).toBe(false);
  expect(visible("undo")).toBe(true);
  press("undo");
  await vi.waitFor(() => expect(mesh.canRedo).toBe(true));
  expect(repaint).toHaveBeenCalledOnce();

  // A late worker result still belongs to the model after Studio closes.
  repaint.mockClear();
  press("redo");
  f.panel = "terrain";
  bench.frame();
  expect(view.stage.parent).toBeNull();
  await vi.waitFor(() => expect(mesh.canUndo).toBe(true));
  expect(repaint).not.toHaveBeenCalled();
  f.panel = "studio";
  f.inXR = false;
  open = false;
  bench.frame();
  expect(view.skin.geometry.attributes.position.array).toBe(hands.committed!.skin.position);
  repaint.mockClear();
  mesh.stepHistory(false);
  await vi.waitFor(() => expect(mesh.canRedo).toBe(true));
  expect(repaint).toHaveBeenCalledOnce();
});

it("lights the mug under the XR ray, cancels on tracking loss, then pulls and undoes from the wrist", async () => {
  const { bench, camera, view, hands, ray, press, original } = await studio(true);
  const before = bytes(hands.committed!), eye = camera.matrixWorld.clone();
  const at = view.model.localToWorld(new T.Vector3(.037, .049, .031));
  ray.position.set(.23, 1.6, -.22);
  ray.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), at.sub(ray.position).normalize());
  const grip = (on: boolean) => bench.grab(null, on ? ray.position : null, false, false);
  grip(false);
  await vi.waitFor(() => expect(view.mark?.selection.kind).toBe("face"));
  grip(true);
  ray.position.x += .04;
  grip(true);
  await vi.waitFor(() => expect(view.skin.geometry.attributes.position.array === hands.committed?.skin.position).toBe(false));
  ray.visible = false;
  grip(false);
  expect(hands.canUndo).toBe(false);
  expect(view.skin.geometry.attributes.position.array).toBe(hands.committed?.skin.position);
  ray.visible = true;
  ray.position.x -= .04;
  grip(false);
  grip(true);
  ray.position.x += .04;
  grip(true);
  grip(false);
  await vi.waitFor(() => expect(hands.canUndo, hands.error).toBe(true));
  expect(bytes(hands.committed!).equals(before)).toBe(false);
  expect(bench.safeToRefresh).toBe(false);
  press("undo");
  await vi.waitFor(() => expect(hands.canRedo).toBe(true));
  expect(bytes(hands.committed!).equals(before)).toBe(true);
  expect(bench.draft.model).toBe(original);
  expect(camera.matrixWorld.equals(eye)).toBe(true);
});

it("uses the pointer plane, ignores other pointers and cancels a held stroke on blur", async () => {
  const { bench, hands, view, camera, original, press } = await studio(false);
  const at = view.model.localToWorld(new T.Vector3(.037, .049, .031)).project(camera);
  const ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2(at.x, at.y), camera);
  const e = { pointerId: 7, button: 0, clientX: (at.x + 1) * 720, clientY: (1 - at.y) * 450 } as PointerEvent;
  bench.move(e);
  await vi.waitFor(() => expect(view.mark?.selection.kind).toBe("face"));
  bench.down(e, ray);
  bench.move({ ...e, clientX: e.clientX + 50 });
  bench.release(8);
  expect(hands.holding).toBe(true);
  window.dispatchEvent(new Event("blur"));
  expect(hands.holding).toBe(false);
  expect(hands.canUndo).toBe(false);
  press("mode");
  press("point");
  bench.down(e, ray);
  bench.move({ ...e, clientX: e.clientX + 6 });
  bench.release(7);
  await vi.waitFor(() => expect(hands.canUndo, hands.error).toBe(true));
  expect(bench.draft.model).toBe(original);
  expect(bench.draft.past.length).toBe(0);
});

it("hands the selected face to the shared move, turn and size callbacks and refuses a stale handle", async () => {
  const { bench, hands, press } = await studio(false);
  const mesh = bench.mesh!;
  press("mode");
  hands.down(touch([49, 89, 0]));
  hands.release();
  await vi.waitFor(() => expect(mesh.handleSubject()?.axes).toBe("xyzrs"));
  const subject = mesh.handleSubject()!;
  expect(subject.parent).toBe(mesh.view.model);
  const before = hands.committed!.skin.position;
  for (const [axis, value] of [["turn", 15], ["size", 1.1], ["x", 4]] as const) {
    subject.preview(axis, value);
    await vi.waitFor(() => expect(mesh.view.skin.geometry.attributes.position.array === before).toBe(false));
    subject.restore();
    expect(mesh.view.skin.geometry.attributes.position.array).toBe(before);
  }
  subject.commit("x", 4);
  await vi.waitFor(() => expect(hands.canUndo).toBe(true));
  subject.commit("x", 40);
  expect(hands.busy).toBe(false);
  press("undo");
  await vi.waitFor(() => expect(hands.canUndo).toBe(false));
  expect(hands.committed!.skin.position).toEqual(before);
});

for (const xr of [true, false]) it("makes the jug through Studio " + (xr ? "grips" : "pointers"), async () => {
  const { bench, hands, view, ray, camera, press } = await studio(xr);
  const mesh = bench.mesh!;
  const grip = (on: boolean) => bench.grab(null, on ? ray.position : null, false, false);
  const target = (p: V) => view.model.localToWorld(new T.Vector3(...p).multiplyScalar(.001));
  const pointer = (p: T.Vector3) => {
    const ndc = p.clone().project(camera);
    const rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(ndc.x, ndc.y), camera);
    const e = { pointerId: 7, button: 0, clientX: (ndc.x + 1) * 720, clientY: (1 - ndc.y) * 450 } as PointerEvent;
    return { e, rc };
  };
  if (xr) grip(false);
  const steps: [string, V, V][] = [
    ["grab", [37, 49, 31], [13, -3, 0]],
    ["smooth", [40, 48, 31], [13, 0, 0]],
    ["cut", [8, 73, 49], [0, 0, 0]],
    ["extrude", [46.9, 119, 0], [20, 13, 0]],
  ];
  for (const [tool, at, delta] of steps) {
    if (tool === "cut") press("mode");
    press(tool);
    const before = hands.committed!, from = target(at), to = target(at.map((v, i) => v + delta[i]) as V);
    if (xr) {
      ray.position.set(.23, 1.60, -.22);
      ray.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), from.clone().sub(ray.position).normalize());
      grip(false);
    } else bench.move(pointer(from).e);
    await vi.waitFor(() => expect(view.mark, tool).toBeDefined());
    if (tool === "extrude") expect(view.mark!.normal[1]).toBeCloseTo(1);
    if (xr) {
      grip(true);
      ray.position.add(to.sub(from));
      grip(true);
    } else {
      const { e, rc } = pointer(from);
      bench.down(e, rc);
      bench.move(pointer(to).e);
    }
    await vi.waitFor(() => expect(view.skin.geometry.attributes.position.array === before.skin.position).toBe(false));
    if (xr) grip(false);
    else bench.release(7);
    await vi.waitFor(() => expect(hands.ready && !hands.holding, hands.error).toBe(true));
    const kept = bytes(hands.committed!);
    expect(kept.equals(bytes(before))).toBe(false);
    press("undo");
    await vi.waitFor(() => expect(hands.canRedo, hands.error).toBe(true));
    expect(bytes(hands.committed!).equals(bytes(before))).toBe(true);
    press("redo");
    await vi.waitFor(() => expect(hands.canRedo, hands.error).toBe(false));
    expect(bytes(hands.committed!).equals(kept)).toBe(true);
  }
  expect(mesh.hands.committed!.skin.index.length).toBeGreaterThan(11520);
}, 8000);

it("refuses an empty stroke or a collapsed wall without disturbing picks or consuming Undo", () => {
  const seat = new BenchSession();
  seat.request(["open", "Mug", []]);
  const aim: Job = ["pick", "face", [touch([49, 89, 0])]];
  const hit = seat.request(aim);
  if (!("mark" in hit) || !hit.mark) throw Error("No wall");
  const empty = stroke("grab", hit.mark, [10, 0, 0], .1, false);
  expect(() => seat.request(["run", empty])).toThrow("Nothing moved");
  const collapsed = stroke("extrude", hit.mark, [0, 5, 0], 40, false);
  for (const action of ["preview", "run"] as const) {
    expect(() => seat.request([action, collapsed])).toThrow("folded");
  }
  expect(seat.request(aim)).toEqual(hit);
  expect(() => seat.request(["undo"])).toThrow("No more steps");
});

it("hands a copy of a tapped selection to Ask Claude only on a press", async () => {
  const { bench, hands, press } = await studio(false);
  const ask = vi.fn();
  bench.mesh!.askClaude = ask;
  hands.down(touch([49, 89, 0]));
  hands.release();
  await vi.waitFor(() => expect(hands.holding).toBe(false));
  expect(ask).not.toHaveBeenCalled();
  press("ask");
  expect(ask).toHaveBeenCalledWith({ study: "Mug", mark: hands.selected });
  expect(ask.mock.calls[0][0].mark).not.toBe(hands.selected);
  expect(hands.canUndo).toBe(false);
});
