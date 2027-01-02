/** Local adapters for legacy item grips, controller input and one reusable
 * pinch on a moving part. No ownership decisions or animation clock here. */
import * as THREE from "three";
import { HELD_CLOSED } from "@nswp/core";
import { eased } from "./own-hands-move.js";
import { jointsOf, mirrored } from "./own-hands-pose.js";

export interface OwnGrip {
  at: readonly number[];
  /** Optional handle orientation, xyzw. An unturned handle runs along +Y. */
  turn?: readonly number[];
  /** howHeld() supplies these axes, for the right-leading arrangement. */
  palm?: readonly number[];
  fingers?: readonly number[];
  close?: "wrap" | "pinch" | "flat" | "trigger";
  closed?: number;
  amount?: number;
  trigger?: readonly number[];
}
export interface MovingContact {
  /** An evaluated descendant of the item. Position and rotation are local to this node. */
  node: THREE.Object3D;
  at: readonly number[];
  turn?: readonly number[];
  /** Time on the accepted action, 0..1. Remove the contact to cancel it. */
  progress: number;
}
export interface FreeGrip {
  /** Physical controller grip space, not a ray, palm or optical hand. Omit on tracking loss. */
  grip: THREE.Object3D;
  trigger?: number;
  squeeze?: number;
  /** Final controller help weight, 0..1. Only a free hand can fade. */
  guide?: number;
}

export const unit = (n = 0): number => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
const finite = (v: readonly number[], count = 3) => v?.length === count && v.every(Number.isFinite);
export const validGrip = (g?: OwnGrip): g is OwnGrip => !!g && finite(g.at);
const validTurn = (q?: readonly number[]) => !!q && finite(q, 4) && Math.hypot(...q) > 1e-6;

// Kit assets/hands/hand-right.glb. The hold wrist and digit clips sampled
// relative to each joint's rest parent, in BENDS order (YXZ, degrees).
// Using the same wrist on every rig keeps the controller transition still.
const CONTROLLER = new THREE.Matrix4().makeRotationFromQuaternion(
  new THREE.Quaternion(-.30847353, -.36194023, -.58344209, .65836060).normalize()
).setPosition(.03111797, .06797250, .07066992);
const OPEN = [16, 11, 59.5, 34.5, 48.5, 11, 88, 38.5, 62.5, 0, 96.5, 41, 73.5, -10.5, 89.5, 52, -2.65, -9.52, 8.37, 22.06, 13.8];
const SQUEEZED = [16, 11, 67.38, 35.62, 48.5, 11, 83.88, 53.88, 63.5, 0, 98, 42, 74.5, -10.5, 91, 53, -2.65, -9.52, 8.37, 22.06, 13.8];
const RELAXED = [11.46, 0, 13.18, 7.45, 14.32, 0, 16.47, 9.31, 17.19, 0, 19.77, 11.17, 20.05, 0, 23.06, 13.03, 2.8, 7.02, 0, 6.46, -30.31];
const POSES = {
  wrap: [88.81, 0, 102.13, 57.73, 88.81, 0, 102.13, 57.73, 88.81, 0, 102.13, 57.73, 88.81, 0, 102.13, 57.73, 25.98, 36.03, 0, 9.23, 100.48],
  pinch: [45.84, 0, 52.71, 29.79, 28.65, 0, 32.95, 18.62, 25.78, 0, 29.65, 16.76, 22.92, 0, 26.36, 14.9, 18.33, 13.47, 0, 29.88, 7.18],
  trigger: [0, 0, 0, 0, 91.67, 0, 105.42, 59.59, 91.67, 0, 105.42, 59.59, 91.67, 0, 105.42, 59.59, -11.76, -9.9, 0, 23.1, 54.47],
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -11.76, -9.9, 0, 23.1, 54.47],
};
const mix = (a: readonly number[], b: readonly number[], k: number, out: number[], start = 0, end = a.length) => {
  for (let i = start; i < end; i++) out[i] = a[i]! + (b[i]! - a[i]!) * k;
};
function closeOn(g: OwnGrip, trigger: number, out: number[]) {
  const pose = g.trigger ? "trigger" : g.close ?? "wrap";
  mix(RELAXED, POSES[pose], unit(g.closed ?? g.amount ?? HELD_CLOSED[pose]), out);
  if (pose === "trigger") mix(out, OPEN, trigger, out, 0, 4);
}

/** One rig's calibration. All poses returned in the caller's storage. */
export function gripFit(rest: ReadonlyMap<string, THREE.Matrix4>) {
  const toWrist = rest.get("palm")!.clone().invert();
  const pinch = jointsOf(POSES.pinch, rest);
  // Tip markers have no skin weights. Carry their offsets with the last
  // articulated joint, then centre the two pads on the moving target.
  const tip = (digit: string) => {
    const last = digit + "-phalanx-distal";
    return new THREE.Vector3().setFromMatrixPosition(rest.get(digit + "-tip")!)
      .applyMatrix4(rest.get(last)!.clone().invert()).applyMatrix4(pinch.get(last)!);
  };
  const pinchAt = tip("thumb").lerp(tip("index-finger"), .5);
  const handle = new THREE.Matrix4().makeRotationZ(-Math.PI / 2).multiply(toWrist);
  const latch = handle.clone().setPosition(pinchAt.clone().applyMatrix4(handle).negate().add(new THREE.Vector3().setFromMatrixPosition(handle)));
  const target = new THREE.Matrix4(), base = new THREE.Matrix4(), anchor = new THREE.Matrix4();
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const q = new THREE.Quaternion(), to = new THREE.Quaternion();
  const fingers = RELAXED.slice();
  function align(g: OwnGrip, left: boolean, leadingLeft: boolean, out: THREE.Matrix4) {
    const axes = g.palm && g.fingers && finite(g.palm) && finite(g.fingers);
    if (axes) {
      y.fromArray(g.palm!).negate().normalize();
      z.fromArray(g.fingers!).negate().projectOnPlane(y).normalize();
      x.crossVectors(y, z);
      if (x.lengthSq() > .99) {
        out.makeBasis(x, y, z).setPosition(y.fromArray(g.at));
        if (leadingLeft) mirrored(out);
        base.copy(toWrist);
        return out.multiply(left ? mirrored(base) : base);
      }
    }
    base.copy(handle);
    if (left) mirrored(base);
    if (validTurn(g.turn)) base.premultiply(anchor.makeRotationFromQuaternion(q.fromArray(g.turn!).normalize()));
    return out.copy(base).setPosition(x.setFromMatrixPosition(base).add(y.fromArray(g.at)));
  }
  /** Return the active phase or zero for an invalid, hidden or stale binding. */
  function read(model: THREE.Object3D, contact?: MovingContact): number {
    const t = unit(contact?.progress);
    if (!contact || !contact.node || t <= 0 || t >= 1 || !finite(contact.at)) return 0;
    if (validTurn(contact.turn)) anchor.makeRotationFromQuaternion(q.fromArray(contact.turn!).normalize());
    else anchor.identity();
    anchor.setPosition(x.fromArray(contact.at));
    for (let node: THREE.Object3D | null = contact.node; node !== model; node = node.parent) {
      if (!node?.visible) return 0;
      if (node.matrixAutoUpdate) node.updateMatrix();
      anchor.premultiply(node.matrix);
    }
    if (!anchor.elements.every(Number.isFinite) || anchor.determinant() <= 1e-12) return 0;
    // The part may have a unit conversion or a non-uniform mesh scale.
    // Carry its point and axes only; a glove never changes size with it.
    x.setFromMatrixColumn(anchor, 0).normalize();
    y.setFromMatrixColumn(anchor, 1).projectOnPlane(x).normalize();
    z.crossVectors(x, y);
    const p = new THREE.Vector3().setFromMatrixPosition(anchor);
    anchor.makeBasis(x, y, z).setPosition(p);
    return t;
  }
  return {
    grip(g: OwnGrip, left: boolean, leadingLeft: boolean, trigger: number, wrist: THREE.Matrix4, out: number[]) {
      align(g, left, leadingLeft, wrist);
      closeOn(g, trigger, out);
    },
    /** Reach, engage, follow, return. Start and end at the current support or below the view. */
    reach(model: THREE.Object3D, c: MovingContact | undefined, left: boolean, support: boolean, wrist: THREE.Matrix4, out: number[]) {
      const t = read(model, c);
      if (!t) return support;
      target.copy(latch);
      if (left) mirrored(target);
      target.premultiply(anchor);
      if (!support) {
        wrist.copy(target).setPosition(left ? -.24 : .24, -.45, .1);
        mix(RELAXED, RELAXED, 0, out);
      }
      const reach = eased(unit(Math.min(t / .4, (1 - t) / .2)));
      const pinch = eased(unit(Math.min((t - .2) / .2, (1 - t) / .12)));
      x.setFromMatrixPosition(wrist).lerp(y.setFromMatrixPosition(target), reach);
      x.x += (left ? -1 : 1) * .08 * 4 * reach * (1 - reach);
      q.setFromRotationMatrix(wrist).slerp(to.setFromRotationMatrix(target), reach);
      wrist.makeRotationFromQuaternion(q).setPosition(x);
      mix(out, RELAXED, eased(unit(Math.min(t / .2, (1 - t) / .2))), out);
      mix(out, POSES.pinch, pinch, out);
      return true;
    },
    /** Tracked hands never travel to a contact. Blend digits only within reach. */
    controller(sample: FreeGrip, inverse: THREE.Matrix4, left: boolean, wrist: THREE.Matrix4, out: number[],
               model?: THREE.Object3D, support?: OwnGrip, c?: MovingContact) {
      sample.grip.updateWorldMatrix(true, false);
      wrist.copy(CONTROLLER);
      if (left) mirrored(wrist);
      wrist.premultiply(sample.grip.matrixWorld).premultiply(inverse);
      mix(OPEN, SQUEEZED, unit(sample.trigger), out, 0, 4);
      mix(OPEN, SQUEEZED, unit(sample.squeeze), out, 4);
      const t = model ? read(model, c) : 0;
      if (t) {
        x.copy(pinchAt);
        if (left) x.x *= -1;
        const distance = x.applyMatrix4(wrist).distanceTo(y.setFromMatrixPosition(anchor));
        const k = eased(unit((.075 - distance) / .03)) * eased(unit(Math.min((t - .2) / .2, (1 - t) / .12)));
        mix(out, POSES.pinch, k, out, 0, 4);
        mix(out, POSES.pinch, k, out, 16);
      } else if (validGrip(support)) {
        x.setFromMatrixPosition(rest.get("palm")!);
        if (left) x.x *= -1;
        y.fromArray(support.at);
        if (support.palm && !left) y.x *= -1;
        const distance = x.applyMatrix4(wrist).distanceTo(y);
        closeOn(support, unit(sample.trigger), fingers);
        mix(out, fingers, eased(unit((.075 - distance) / .03)), out);
      }
    },
  };
}
