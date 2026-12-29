/**
 * With bare hands the headset's menu is on the arm too (console.ts, `bareGrips`). three.js hides a tracked hand's grip once
 * a page draws its joints, as the kit does, so the forearm comes from the wrist joint. The whole console, without a browser.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ARM_MENU, armGripFromWrist, armPlace, ON_THE_WRIST, type Vec3 } from "../src/arm-up.js";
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
type Side = "left" | "right";
/**
 * A hand forward, its palm up; and held naturally, its palm in, which shows the eyes neither face of the wrist (a flat hand
 * low before them shows its back, as at a watch). The joint's -z is toward the fingers, its y out of the back of the hand.
 */
const PALM_UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
const PALM_IN = { left: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), right: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2) };

function room() {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  const grips = [new THREE.Group(), new THREE.Group()] as const;
  rig.add(camera, ...grips);
  scene.add(rig);
  /** Each hand's wrist joint: where it is, or null while the headset doesn't see that hand. */
  const wrists: Record<Side, THREE.Matrix4 | null> = { left: null, right: null };
  const frame = {
    getJointPose: (joint: { side: Side }) => {
      const m = wrists[joint.side];
      return m ? { transform: { matrix: new Float32Array(m.elements) } } : undefined;
    },
  };
  const renderer = {
    xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [] }), getFrame: () => frame, getReferenceSpace: () => ({}) },
  } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  controls.addSection({ id: "play", label: "Play", icon: "bag" });
  for (let i = 0; i < 4; i++) controls.add({ id: `play${i}`, section: "play", icon: "door", label: `play ${i}`, act: () => {} });
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  const connect = (bare: boolean) =>
    (["left", "right"] as const).forEach((handedness, i) => {
      grips[i]!.dispatchEvent({ type: "disconnected" } as never);
      grips[i]!.dispatchEvent({ type: "connected", data: { handedness, ...(bare ? { hand: new Map([["wrist", { side: handedness }]]) } : {}) } } as never);
      // As three.js has it: a tracked hand whose joints are drawn has no grip.
      grips[i]!.visible = !bare;
    });
  const put = (side: Side, turn: THREE.Quaternion, at = new THREE.Vector3(side === "left" ? -0.1 : 0.1, 1.3, -0.35)) => (wrists[side] = new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)));
  const frames = (s = DT) => {
    for (let t = 0; t < s - 1e-6; t += DT) {
      scene.updateMatrixWorld(true);
      con.update(DT, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  const now = () => {
    const d = con.describe();
    return { open: d.open, mount: d.mount, buttons: d.open ? [] : d.buttons, waits: controls.rowsNow!.waits };
  };
  return { rig, grips, wrists, controls, con, connect, put, frames, now };
}
const LOST = { open: false, buttons: [], waits: "" };

describe("with bare hands the menu is on the arm", () => {
  it("a palm turned up brings the arch to that forearm, and a press on it the menu beside it", () => {
    for (const side of ["left", "right"] as const) {
      const r = room();
      r.connect(true);
      r.put("left", PALM_IN.left);
      r.put("right", PALM_IN.right);
      r.frames(1);
      expect(r.now(), "palms in").toMatchObject(LOST);
      const m = r.put(side, PALM_UP);
      r.frames(0.5);
      expect(r.now().buttons).toEqual(["Menu"]);
      const e = m.elements;
      const place = armPlace(armGripFromWrist({ at: [e[12], e[13], e[14]] as Vec3, y: [e[4], e[5], e[6]] as Vec3, z: [e[8], e[9], e[10]] as Vec3 }, side), side, [0, 1.6, 0]);
      const arch = r.con.group.getObjectByName("nswp-on-arm")!.getWorldPosition(new THREE.Vector3());
      place.tiles.forEach((n, i) => expect(arch.getComponent(i)).toBeCloseTo(n, 4));
      r.con.press("open");
      r.frames(1);
      expect(r.now()).toMatchObject({ open: true, mount: "wrist" });
      expect(r.con.describe().scale).toBeCloseTo(ARM_MENU.scale, 6);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(r.con.group.getWorldQuaternion(new THREE.Quaternion()));
      expect(Math.abs(right.dot(new THREE.Vector3(e[8], e[9], e[10]))), "lying along the forearm").toBeCloseTo(1, 3);
    }
  });

  it("it goes with them as they walk: the joint is read in the room they stand in", () => {
    const r = room();
    r.connect(true);
    r.put("left", PALM_UP);
    r.frames(0.5);
    const at = () => r.con.group.getObjectByName("nswp-on-arm")!.getWorldPosition(new THREE.Vector3());
    const before = at();
    r.rig.position.set(3, 0, -2);
    r.frames(0.5);
    expect(at().sub(before).distanceTo(new THREE.Vector3(3, 0, -2))).toBeLessThan(1e-3);
  });

  it("hands at rest, out of the headset's sight however long: nothing floats, and what a page opens waits at the wrist", () => {
    const r = room();
    r.connect(true);
    r.put("left", PALM_IN.left);
    r.frames(0.5);
    r.wrists.left = null;
    r.frames(ARM_MENU.waitS * 2);
    expect(r.now()).toMatchObject(LOST);
    r.controls.signal("show:play");
    r.frames(1);
    expect(r.now()).toMatchObject({ open: false, waits: ON_THE_WRIST.line });
    r.put("left", PALM_UP);
    r.frames(0.5);
    expect(r.now()).toMatchObject({ open: true, mount: "wrist", waits: "" });
  });

  it("the arm lost with the menu on it, as under the other hand: kept a moment, then put away and never in the air", () => {
    const r = room();
    r.connect(true);
    r.put("left", PALM_UP);
    r.frames(0.5);
    r.con.press("open");
    r.frames(0.5);
    r.wrists.left = null;
    r.frames(0.3);
    expect(r.now()).toMatchObject({ open: true, mount: "wrist" });
    r.frames(0.5);
    expect(r.now()).toMatchObject(LOST);
  });

  it("the controllers taken up again: their grip counts, and the wrist joint no more", () => {
    const r = room();
    r.connect(true);
    r.put("left", PALM_UP);
    r.frames(0.5);
    r.connect(false);
    r.frames(1);
    expect(r.now().buttons, "the grips hang palm down").toEqual([]);
    r.grips[0].position.set(-0.06, 1.3, -0.35);
    r.grips[0].quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    r.frames(0.5);
    expect(r.now().buttons).toEqual(["Menu"]);
  });

  it("the menu in front of the eyes stays there as the controllers are put down and bare hands point: a palm turned up takes it", () => {
    for (const pointing of ["left", "right"] as const) {
      const r = room();
      r.connect(false);
      r.frames(1);
      r.con.setOpen(true, "here");
      r.frames(0.5);
      expect(r.now()).toMatchObject({ open: true, mount: "floating" });
      const at = r.con.group.getWorldPosition(new THREE.Vector3());
      const still = () => r.con.group.getWorldPosition(new THREE.Vector3()).distanceTo(at);
      // A flat hand pointing ahead, low before the eyes: they see its back, as somebody does who looks at a watch.
      r.connect(true);
      r.put(pointing, new THREE.Quaternion());
      r.frames(2);
      expect(r.now(), "a hand that points").toMatchObject({ open: true, mount: "floating" });
      expect(still()).toBeLessThan(1e-6);
      // Lowered again, out of sight: it is where it was.
      r.wrists[pointing] = null;
      r.frames(ARM_MENU.waitS * 2);
      expect(r.now(), "no hand in sight").toMatchObject({ open: true, mount: "floating" });
      expect(still()).toBeLessThan(1e-6);
      r.put(pointing, PALM_UP);
      r.frames(0.5);
      expect(r.now(), "a palm turned up").toMatchObject({ open: true, mount: "wrist" });
    }
  });

  it("with the menu put away, a bare wrist looked at as a watch brings the arch, as with a controller", () => {
    const r = room();
    r.connect(true);
    r.put("left", new THREE.Quaternion());
    r.frames(0.5);
    expect(r.now().buttons).toEqual(["Menu"]);
  });

  it("with no hands at all the arch floats, as before", () => {
    const r = room();
    for (const x of r.grips) x.visible = false;
    r.frames(1);
    expect(r.now().buttons).toEqual(["Menu"]);
  });
});
