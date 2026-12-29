/**
 * In a headset the menu stays with the arm (console.ts, `ON_THE_WRIST`): what a page opens while no wrist is up waits at
 * the wrist and says so, what is opened with one up is on that arm at once, and while a trigger is held on the menu it
 * stands still. The whole console, without a browser.
 */
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ON_THE_WRIST } from "../src/arm-up.js";
import { createConsole } from "../src/console.js";
import { createControls } from "../src/ui/model.js";

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
});
afterEach(() => {
  delete g.document;
  delete g.Path2D;
  delete g.addEventListener;
  delete g.removeEventListener;
});

const DT = 0.05;
const act = () => {};
function room({ session = { inputSources: [] }, ...own }: { session?: object; [more: string]: unknown } = {}, hands = true) {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  const grips = [new THREE.Group(), new THREE.Group()] as const;
  rig.add(camera, ...grips);
  scene.add(rig);
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => session } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  controls.addSection({ id: "play", label: "Play", icon: "bag" });
  controls.addSection({ id: "later", label: "Later", icon: "bag" });
  for (const section of ["play", "later"]) for (let i = 0; i < 4; i++) controls.add({ id: `${section}${i}`, section, icon: "door", label: `${section} ${i}`, act });
  const con = createConsole(controls, { renderer, rig, ...own });
  scene.add(con.group);
  const [left, right] = grips;
  const down = () => {
    left.position.set(-0.25, 0.9, -0.2);
    left.quaternion.identity();
  };
  const up = (x = -0.06) => {
    left.position.set(x, 1.3, -0.35);
    left.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  };
  down();
  right.position.set(0.25, 0.9, -0.2);
  if (hands) ["left", "right"].forEach((handedness, i) => grips[i]!.dispatchEvent({ type: "connected", data: { handedness } } as never));
  else for (const x of grips) x.visible = false;
  const frames = (s = DT) => {
    for (let t = 0; t < s - 1e-6; t += DT) {
      scene.updateMatrixWorld(true);
      con.update(DT, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  frames();
  const now = () => {
    const d = con.describe();
    return { open: d.open, mount: d.mount, section: d.section, waits: controls.rowsNow!.waits };
  };
  /** The right hand in front of the menu, its ray on the row called this. */
  const pointAt = (label: string) => {
    const at = new THREE.Vector3(...con.sheet.whereIs(label)!);
    right.position.copy(at).add(new THREE.Vector3(0.05, 0.12, 0.2));
    right.updateWorldMatrix(true, false);
    return con.pick(new THREE.Raycaster(right.position.clone(), at.clone().sub(right.position).normalize()));
  };
  return { scene, rig, left, right, controls, con, frames, now, up, down, pointAt };
}

describe("what a page opens with no wrist up waits at the wrist", () => {
  it("nothing stands in the air, a line says where it is, and it is there on its tab as the wrist comes up", () => {
    const r = room();
    r.controls.signal("show:play");
    r.frames();
    expect(r.now()).toMatchObject({ open: false, waits: "" });
    r.frames(ON_THE_WRIST.sayAfterS);
    expect(r.now()).toMatchObject({ open: false, waits: ON_THE_WRIST.line });
    r.up();
    r.frames(0.5);
    expect(r.now()).toEqual({ open: true, mount: "wrist", section: "play", waits: "" });
  });

  it("with a wrist up it is on that arm in the same frame, and nothing is said", () => {
    const r = room();
    r.up();
    r.frames(0.5);
    r.controls.signal("show:play");
    expect(r.now()).toEqual({ open: true, mount: "wrist", section: "play", waits: "" });
  });

  it("a wrist just on its way up hears no line", () => {
    const r = room();
    r.controls.signal("show:play");
    r.up();
    const said = new Set<string>();
    for (let i = 0; i < 12; i++) r.frames(), said.add(r.now().waits);
    expect([...said]).toEqual([""]);
    expect(r.now()).toMatchObject({ open: true, mount: "wrist" });
  });

  it("another one opened takes its place; put away, or after a while, nothing waits", () => {
    const r = room();
    r.controls.signal("show:play");
    r.controls.signal("show:later");
    r.controls.signal("hide:play");
    r.frames(1);
    expect(r.now().waits).toBe(ON_THE_WRIST.line);
    r.controls.signal("hide:later");
    expect(r.now().waits).toBe("");
    r.controls.signal("show:play");
    r.frames(1);
    r.controls.signal("closeMenu");
    expect(r.now().waits).toBe("");
    r.controls.signal("show:play");
    r.frames(ON_THE_WRIST.forS + 0.2);
    expect(r.now().waits).toBe("");
    r.up();
    r.frames(0.5);
    expect(r.now().open).toBe(false);
  });

  it("the page's own setOpen waits as well, unless it says here", () => {
    const r = room();
    r.con.setOpen(true);
    r.frames(1);
    expect(r.now()).toMatchObject({ open: false, waits: ON_THE_WRIST.line });
    r.con.setOpen(false);
    expect(r.now().waits).toBe("");
    r.con.setOpen(true, "here");
    r.frames();
    expect(r.now()).toMatchObject({ open: true, mount: "floating" });
  });

  it("with no hand and no controller it opens in front of the eyes, as before", () => {
    const r = room({}, false);
    r.controls.signal("show:play");
    r.frames();
    expect(r.now()).toMatchObject({ open: true, mount: "floating", section: "play" });
    // And where they were put down just before: once they have been gone a while.
    const gone = room();
    gone.left.visible = gone.right.visible = false;
    gone.controls.signal("show:play");
    gone.frames(1);
    expect(gone.now().open).toBe(false);
    gone.frames(4);
    expect(gone.now()).toMatchObject({ open: true, mount: "floating", section: "play", waits: "" });
  });

  it("a workspace that stays on the arm is there from its first frame, the arm up or down", () => {
    const r = room({ keepWrist: (section: string) => section === "play" });
    r.controls.signal("show:play");
    r.frames();
    expect(r.now()).toMatchObject({ open: true, mount: "wrist", section: "play" });
    r.frames(2);
    expect(r.now()).toMatchObject({ open: true, mount: "wrist" });
  });

  it("the kit's first-time note still floats up by itself", () => {
    const r = room();
    r.controls.addSection({ id: "how-you-move", label: "How you move" });
    r.controls.add({ id: "how-casual", section: "how-you-move", label: "Steps", act });
    r.controls.signal("show:how-you-move");
    r.frames();
    expect(r.now()).toMatchObject({ open: true, mount: "floating", section: "how-you-move" });
  });

  it("the line is the one the docs name", () => {
    expect(ON_THE_WRIST.line).toBe("It's on your wrist.");
    expect(readFileSync(new URL("../../../docs/controls-kit.md", import.meta.url), "utf8")).toContain(ON_THE_WRIST.line);
  });
});

describe("under a held trigger the menu on the arm stands still", () => {
  const opened = () => {
    const r = room();
    r.up();
    r.frames(0.5);
    r.controls.signal("show:play");
    r.frames(1);
    const at = () => r.con.group.position.clone();
    const pull = (type: "selectstart" | "selectend", hand = r.right) => hand.dispatchEvent({ type, data: {} } as never);
    return { ...r, at, pull };
  };

  it("from the pull to the release, while the arm moves; then it goes on to the arm", () => {
    const r = opened();
    expect(r.pointAt("play 1")).toBe("sheet:act:play1");
    const from = r.at();
    r.pull("selectstart");
    r.up(-0.02);
    r.frames(0.4);
    expect(r.at().distanceTo(from)).toBeLessThan(1e-6);
    r.pull("selectend");
    r.frames(0.5);
    expect(r.at().distanceTo(from)).toBeGreaterThan(0.03);
  });

  it("for a second at the most, however long it is held", () => {
    const r = opened();
    r.pointAt("play 1");
    const from = r.at();
    r.pull("selectstart");
    r.up(-0.02);
    r.frames(ON_THE_WRIST.stillS - DT);
    expect(r.at().distanceTo(from)).toBeLessThan(1e-6);
    r.frames(0.5);
    expect(r.at().distanceTo(from)).toBeGreaterThan(0.03);
  });

  it("still for them, not for the room: it comes along as they walk", () => {
    const r = opened();
    r.pointAt("play 1");
    const from = r.at();
    r.pull("selectstart");
    r.rig.position.x += 1;
    r.frames(0.2);
    expect(r.at().distanceTo(from.add(new THREE.Vector3(1, 0, 0)))).toBeLessThan(1e-6);
  });

  it("not for a trigger pulled elsewhere, nor for the wearing hand's own", () => {
    for (const hand of ["right", "left"] as const) {
      const r = opened();
      if (hand === "left") r.pointAt("play 1");
      const from = r.at();
      r.pull("selectstart", r[hand]);
      r.up(-0.02);
      r.frames(0.4);
      expect(r.at().distanceTo(from), hand).toBeGreaterThan(0.02);
    }
  });
});

describe("the arm that wears the menu is lost", () => {
  const worn = (own: { session?: object } = {}) => {
    const r = room(own);
    r.up();
    r.frames(0.5);
    r.controls.signal("show:play");
    r.frames(1);
    return { ...r, at: () => r.con.group.position.toArray() };
  };

  it("for a moment, as under the other hand: the menu keeps its place, and goes on", () => {
    const r = worn();
    const before = r.at();
    r.left.visible = false;
    r.frames(0.3);
    expect(r.now()).toMatchObject({ open: true, mount: "wrist" });
    expect(r.at()).toEqual(before);
    r.left.visible = true;
    r.frames(1);
    expect(r.now()).toMatchObject({ open: true, mount: "wrist", section: "play" });
    r.at().forEach((n, i) => expect(n).toBeCloseTo(before[i]!, 3));
  });

  it("for longer: it is put away, at no time up in the air, with the other hand there or not", () => {
    for (const other of [true, false]) {
      const r = worn();
      const before = r.at();
      r.left.visible = false;
      r.right.visible = other;
      for (let i = 0; i < 20; i++) {
        r.frames();
        if (r.now().open) expect(r.at()).toEqual(before);
      }
      expect(r.now()).toMatchObject({ open: false, waits: "" });
    }
  });

  it("under a window of the browser's, which has the hands: it stays open, as before", () => {
    const session = { inputSources: [], visibilityState: "visible" };
    const r = worn({ session });
    session.visibilityState = "visible-blurred";
    r.left.visible = r.right.visible = false;
    r.frames(2);
    expect(r.now()).toMatchObject({ open: true, section: "play" });
  });
});
