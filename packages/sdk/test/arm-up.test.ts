import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ARM_LEAN, ARM_UP, armPlace, FOREARM, createArmKeeper, palmUpNow, type ArmHand } from "../src/arm-up.js";

/**
 * Which forearm the arch is on in a headset (docs/backlog/headset-menu-on-the-arm.md): the same test and timing in
 * the kit's own worlds (console.ts) and in a world of another engine (engine-hands.ts, `arm`).
 */
const head = [0, 1.6, 0] as const;
const facing = [0, 0, -1] as const;
const hand = (side: "left" | "right", o: Partial<ArmHand> = {}): ArmHand => ({ side, at: [0, 1.3, -0.35], palm: [0, 1, 0], busy: false, ...o });

describe("a palm turned up", () => {
  it("is near, in view and up: a hand held out in front, palm up", () => {
    expect(palmUpNow([hand("left")], head, facing, "")).toBe("left");
    expect(palmUpNow([hand("left", { palm: [0, -1, 0] })], head, facing, "")).toBe("");
    expect(palmUpNow([hand("left", { at: [0, 1.3, -0.9] })], head, facing, ""), "too far").toBe("");
    expect(palmUpNow([hand("left", { at: [0, 1.3, 0.35] })], head, facing, ""), "behind").toBe("");
  });

  it("isn't a busy hand, unless it is the arm already; and the arm already is held on to more loosely", () => {
    expect(palmUpNow([hand("left", { busy: true })], head, facing, "")).toBe("");
    expect(palmUpNow([hand("left", { busy: true })], head, facing, "left")).toBe("left");
    const tilted = hand("left", { palm: [0, 0.5, 0.866] });
    expect(tilted.palm[1]).toBeLessThan(ARM_UP.up);
    expect(palmUpNow([tilted], head, facing, "")).toBe("");
    expect(palmUpNow([tilted], head, facing, "left")).toBe("left");
  });
});

describe("the arm from frame to frame", () => {
  it("comes after a moment up, moves to the other hand after a moment, and goes after a moment down, saying so once", () => {
    const k = createArmKeeper();
    expect(k.frame(0.2, "left").arm).toBe("");
    expect(k.frame(0.2, "left").arm).toBe("left");
    expect(k.frame(0.2, "right").arm).toBe("left");
    expect(k.frame(0.2, "right").arm).toBe("right");
    expect(k.frame(0.3, "")).toEqual({ arm: "right", dropped: false });
    expect(k.frame(0.3, "")).toEqual({ arm: "", dropped: true });
    expect(k.frame(0.3, "")).toEqual({ arm: "", dropped: false });
  });
});

/**
 * A Quest's left grip, from where its ray is: the ray's pose times Meta's grip offset for the Touch Plus controllers
 * of the Quest 3 and 3S (as iwer carries it, meta-quest-touch-plus, left; the same as oculus-touch-v3's): the grip turned 45° down from the ray, a few centimetres back). Built so,
 * the grip here is a real controller's, not one made up to suit the placement (the owner's Quest 3S, 2026-12-11).
 */
const GRIP_OFFSET_LEFT = new THREE.Matrix4().fromArray([0.9925461411476135, 2.08e-8, -0.12186937034130096, 0, 0.08617465198040009, 0.7071067094802856, 0.701836109161377, 0, 0.08617466688156128, -0.7071067690849304, 0.7018360495567322, 0, -0.003979838453233242, -0.015857907012104988, 0.04964181408286095, 1]);
const questLeftGrip = (rayAt: THREE.Vector3, rayTurn: THREE.Quaternion) => {
  const g = new THREE.Matrix4().compose(rayAt, rayTurn, new THREE.Vector3(1, 1, 1)).multiply(GRIP_OFFSET_LEFT);
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  g.extractBasis(x, y, z);
  const at = new THREE.Vector3().setFromMatrixPosition(g);
  return { at: at.toArray() as [number, number, number], palm: x.normalize().toArray() as [number, number, number], z: z.normalize().toArray() as [number, number, number] };
};
const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
/** The left hand held out 35 cm ahead and 30 cm below the eyes, its ray level and forward, turned palm up. */
const eyes = new THREE.Vector3(0, 1.6, 0);
const palmUpRay = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), -Math.PI / 2);
const leftPalmUp = questLeftGrip(new THREE.Vector3(-0.1, 1.3, -0.35), palmUpRay);
const looking = v([0, -0.6, -0.8]).normalize().toArray() as [number, number, number];

describe("where the arch and the menu sit on the forearm (the owner's Quest, 2026-12-11)", () => {
  it("palm up on a Quest's grip: the palm faces up, as the arm test needs", () => {
    expect(leftPalmUp.palm[1]).toBeGreaterThan(0.95);
  });

  it("the arch is on the forearm above the wrist, on the side the eyes see: not under the knuckles", () => {
    const p = armPlace(leftPalmUp, "left", eyes.toArray(), looking);
    const grip = v(leftPalmUp.at);
    // The forearm runs back along the ray, level with it: the ray here is level, and so is the forearm.
    expect(v(p.elbow).z, "the forearm runs back toward the visitor").toBeGreaterThan(0.95);
    expect(Math.abs(v(p.elbow).y), "level, as the ray is").toBeLessThan(0.05);
    // The arch: up the forearm from the wrist, on the side of it the eyes see (palm up: the upper side).
    expect(v(p.top).y, "the side seen is the upper side").toBeGreaterThan(0.6);
    const fromWrist = v(p.tiles).sub(v(p.wrist));
    expect(fromWrist.dot(v(p.elbow)), "5 cm up the forearm from the wrist").toBeCloseTo(0.05, 3);
    expect(fromWrist.dot(v(p.top)), "3.5 cm off its middle, on the side seen").toBeCloseTo(0.035, 3);
    expect(v(p.tiles).sub(grip).dot(v(p.elbow)), "further up the arm than the hand").toBeGreaterThan(0.08);
    // Where the kit put it before: the grip's +z, 10 cm, and 3.5 cm off the palm. On a Quest's grip that is off the
    // forearm altogether, by the hand (the owner's screenshots: below and outside the knuckles).
    const before = grip.clone().addScaledVector(v(leftPalmUp.z), 0.1).addScaledVector(v(leftPalmUp.palm), 0.035);
    const offArm = before.clone().sub(v(p.wrist));
    offArm.addScaledVector(v(p.elbow), -offArm.dot(v(p.elbow)));
    expect(offArm.length(), "where it was: well off the forearm").toBeGreaterThan(0.06);
  });

  it("the menu stands on the forearm: its lower edge just over it as seen, half a metre or more off, facing the eyes", () => {
    const p = armPlace(leftPalmUp, "left", eyes.toArray(), looking);
    const foot = v(p.menu.foot);
    const up = v(p.menu.up);
    // Facing the eyes from its middle, about FOREARM.menu.half over its lower edge.
    const middle = foot.clone().addScaledVector(up, FOREARM.menu.half);
    expect(v(p.menu.face).dot(eyes.clone().sub(middle).normalize()), "facing the eyes, within 5°").toBeGreaterThan(0.996);
    // Its right to the visitor's right, turned from level by no more than ARM_LEAN.
    const level = new THREE.Vector3(-looking[2], 0, looking[0]).normalize();
    level.addScaledVector(v(p.menu.face), -level.dot(v(p.menu.face))).normalize();
    expect(v(p.menu.right).angleTo(level), "within ARM_LEAN of level").toBeLessThanOrEqual(ARM_LEAN + 1e-6);
    expect(up.y, "upright").toBeGreaterThan(0.3);
    // Its lower edge just over the forearm as the eyes see it (a point 12 cm up it from the wrist), the arch and the
    // hand, whichever is seen highest: above them all in view, by no more than 8°, so none of the menu is behind them.
    const over = v(p.wrist).addScaledVector(v(p.elbow), 0.12).addScaledVector(v(p.top), 0.04);
    const hand = v(leftPalmUp.at).addScaledVector(v(p.top), FOREARM.menu.hand);
    const seenAt = (x: THREE.Vector3) => Math.asin(x.clone().sub(eyes).normalize().dot(up));
    const highest = Math.max(seenAt(over), seenAt(v(p.tiles)), seenAt(hand));
    expect(seenAt(foot) - highest, "over the forearm, the arch and the hand in view").toBeGreaterThan(0);
    expect(seenAt(foot) - highest, "and just over them").toBeLessThan((8 * Math.PI) / 180);
    expect(foot.distanceTo(eyes), "no nearer the eyes than half a metre").toBeGreaterThanOrEqual(0.5);
    expect(foot.distanceTo(eyes), "and further than the forearm: not on the near side").toBeGreaterThan(over.distanceTo(eyes));
    // Its axes a frame: right, up and face at right angles.
    expect(Math.abs(v(p.menu.right).dot(up))).toBeLessThan(1e-6);
    expect(Math.abs(v(p.menu.face).dot(up))).toBeLessThan(1e-6);
  });

  it("the right hand mirrored: the forearm and the side seen are the same, the menu's right still to the right", () => {
    const right = questLeftGrip(new THREE.Vector3(-0.1, 1.3, -0.35), palmUpRay);
    // A right grip mirrored across x from the left one: its palm faces the way the left's does here, x into the palm.
    const mirror = (a: [number, number, number]): [number, number, number] => [-a[0], a[1], a[2]];
    const r = { at: mirror(right.at), palm: mirror(right.palm), z: mirror(right.z) };
    const p = armPlace(r, "right", eyes.toArray(), looking);
    expect(v(p.elbow).z).toBeGreaterThan(0.95);
    expect(v(p.top).y).toBeGreaterThan(0.6);
    expect(v(p.menu.right).x).toBeGreaterThan(0);
  });

  it("the forearm across the body (the Pip-Boy way): the menu lies along it as seen, turned no more than ARM_LEAN", () => {
    // The left forearm across the chest, the hand to the right, the ray pointing right and a little up: thumb up.
    const across = (rise: number) => questLeftGrip(new THREE.Vector3(0.05, 1.25, -0.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rise)));
    const flat = armPlace(across(0), "left", eyes.toArray(), looking);
    const seen = (p: ReturnType<typeof armPlace>) => { const f = v(p.menu.face); const e = v(p.elbow); return e.addScaledVector(f, -e.dot(f)).normalize(); };
    expect(Math.abs(v(flat.menu.right).dot(seen(flat))), "along the forearm as seen").toBeCloseTo(1, 5);
    expect(v(flat.menu.up).y, "upright").toBeGreaterThan(0.5);
    // Raised steeply at the hand: turned with it as far as ARM_LEAN, no further.
    const steep = armPlace(across(Math.PI / 3), "left", eyes.toArray(), looking);
    const level = armPlace(across(0), "left", eyes.toArray(), looking);
    expect(v(steep.menu.right).angleTo(v(level.menu.right))).toBeLessThanOrEqual(ARM_LEAN + 0.05);
    expect(v(steep.menu.up).y, "still upright").toBeGreaterThan(0.3);
  });

  it("held straight out, seen upright: the menu is level; and it never flips as the forearm turns", () => {
    const p = armPlace(leftPalmUp, "left", eyes.toArray(), looking);
    const level = new THREE.Vector3(-looking[2], 0, looking[0]).normalize();
    level.addScaledVector(v(p.menu.face), -level.dot(v(p.menu.face))).normalize();
    // The hand is 10 cm left of the eyes, so the forearm is seen a little off upright: level within 10°.
    expect(v(p.menu.right).angleTo(level), "level, near enough").toBeLessThan(0.175);
    // Turned a degree at a time about the upright, all the way round: the menu's right never jumps.
    let was = p.menu.right;
    for (let deg = 1; deg <= 360; deg++) {
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180).multiply(palmUpRay);
      const now = armPlace(questLeftGrip(new THREE.Vector3(-0.1, 1.3, -0.35), turn), "left", eyes.toArray(), looking).menu.right;
      expect(v(now).angleTo(v(was)), `at ${deg}°`).toBeLessThan(0.06);
      was = now;
    }
  });
});
