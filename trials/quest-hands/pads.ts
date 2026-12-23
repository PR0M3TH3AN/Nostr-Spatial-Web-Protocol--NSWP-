// Where the thumb's pad meets the control under it, for trials/quest-hands.mjs and packages/sdk/test/held-thumb.test.ts:
// a button that goes in has to take the pad with it.
import * as THREE from "three";

/** The part of the controller under the thumb on each control. */
export const UNDER: Record<"stick" | "lower" | "upper", readonly string[]> = { stick: ["thumbstick"], lower: ["a_button", "x_button"], upper: ["b_button", "y_button"] };
/** Where the thumb's pad meets the control under it, as both now stand: a point of the control's, and of the thumb's last bone. */
export interface Pad {
  control: THREE.Object3D;
  onControl: THREE.Vector3;
  bone: THREE.Object3D;
  onBone: THREE.Vector3;
}
export function padOn(controller: THREE.Object3D, hand: THREE.Object3D, on: "stick" | "lower" | "upper"): Pad {
  controller.updateMatrixWorld(true);
  hand.updateMatrixWorld(true);
  const control = UNDER[on].map((n) => controller.getObjectByName(n)).find((o) => o)!;
  const bone = hand.getObjectByName("thumb-phalanx-distal")!;
  const middle = new THREE.Box3().setFromObject(control, true).getCenter(new THREE.Vector3());
  const inside = new THREE.Line3(bone.getWorldPosition(new THREE.Vector3()), hand.getObjectByName("thumb-tip")!.getWorldPosition(new THREE.Vector3())).closestPointToPoint(middle, true, new THREE.Vector3());
  // From inside the thumb towards the control, about half a thumb's thickness.
  const pad = inside.clone().add(middle.sub(inside).clampLength(0, 0.01));
  return { control, onControl: control.worldToLocal(pad.clone()), bone, onBone: bone.worldToLocal(pad.clone()) };
}
/** How far the pad is from where it met the control, in mm. */
export function padOff(p: Pad): number {
  return p.control.localToWorld(p.onControl.clone()).distanceTo(p.bone.localToWorld(p.onBone.clone())) * 1000;
}
/** The stick's 25 tilts, in the order of the ride's keys: left to right, and forward to back. */
export const RIDE: readonly (readonly [number, number])[] = Array.from({ length: 25 }, (_, k) => [-1 + 0.5 * (k % 5), -1 + 0.5 * Math.floor(k / 5)] as const);
