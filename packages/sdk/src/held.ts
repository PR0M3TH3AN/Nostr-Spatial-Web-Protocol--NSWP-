/**
 * How a thing is held: core's (`howHeld`, protocol/17-items.md, "Where it is held from"), as the item says and worked
 * out where it doesn't, the same in every reader. Kept here under the names the kit gave it first, with what puts a
 * thing in a palm by its grip: a Docent's (docent.ts) and a visitor's own hand in a headset (presence.ts).
 *
 * A palm here is a node as the artist set them up (the Docent's `leftPalm`/`rightPalm`, the visitor's hands' `palm`):
 * its -Y out of the palm, its -Z the way the fingers run.
 */
import * as THREE from "three";
import type { HeldGrip, HowHeld } from "@nswp/core";
import { hypot } from "@nswp/core";

export { howHeld, HELD_CLOSED, HELD_ONE_HAND, type HowHeld, type HeldCarry, type HeldClose, type HeldGrip } from "@nswp/core";

/**
 * How a held thing is turned in the palm node's space: its grip's palm (out of the palm, toward the thing) along the
 * node's -Y, and its fingers along the node's -Z.
 */
export function heldTurn(grip: HeldGrip): THREE.Quaternion {
  const p = new THREE.Vector3(...grip.palm).normalize();
  const f = new THREE.Vector3(...grip.fingers).projectOnPlane(p);
  if (f.lengthSq() < 1e-9) f.set(0, 0, -1).projectOnPlane(p);
  f.normalize();
  // The node's own axes in the thing's space; the turn is the other way.
  const nodeInThing = new THREE.Matrix4().makeBasis(p.clone().cross(f), p.clone().negate(), f.clone().negate());
  return new THREE.Quaternion().setFromRotationMatrix(nodeInThing).invert();
}

/**
 * A grip for the left hand where it was said for the right (protocol/17-items.md: one grip is the main hand's): turned
 * over across the thing's middle, its points' and ways' x the other way.
 */
export function mirroredGrip(grip: HeldGrip): HeldGrip {
  const flip = (way: readonly number[]) => [-way[0]!, way[1]!, way[2]!] as [number, number, number];
  return { ...grip, at: flip(grip.at), palm: flip(grip.palm), fingers: flip(grip.fingers), ...(grip.trigger ? { trigger: flip(grip.trigger) } : {}) };
}

const inPalmQ = new THREE.Quaternion();
const inPalmP = new THREE.Vector3();
const inPalmS = new THREE.Vector3();
/**
 * Put `thing`, a child of `palm`, in it by its grip: the grip's point on the palm, the thing its own size whatever the
 * palm's scale. Turned as the grip says; or, with `along`, turned on (the least way) so its front runs that way in the
 * world (a thing aimed along a ray); or, with `facing`, upright and facing that way, flat (a thing hanging from a
 * hand, or carried level).
 */
export function heldInPalm(thing: THREE.Object3D, palm: THREE.Object3D, grip: HeldGrip, o: { along?: THREE.Vector3; facing?: THREE.Vector3 } = {}): void {
  palm.updateWorldMatrix(true, false);
  palm.matrixWorld.decompose(inPalmP, inPalmQ, inPalmS);
  let turn = inPalmQ.clone().multiply(heldTurn(grip));
  if (o.along && o.along.lengthSq() > 1e-9) {
    const front = new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
    turn = new THREE.Quaternion().setFromUnitVectors(front, o.along.clone().normalize()).multiply(turn);
  } else if (o.facing && hypot(o.facing.x, o.facing.z) > 1e-6) {
    turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-o.facing.x, -o.facing.z));
  }
  const at = inPalmP.clone().sub(new THREE.Vector3(...grip.at).applyQuaternion(turn));
  thing.quaternion.copy(inPalmQ.clone().invert().multiply(turn));
  thing.position.copy(palm.worldToLocal(at));
  thing.scale.set(1 / inPalmS.x, 1 / inPalmS.y, 1 / inPalmS.z);
}

/**
 * Put a thing in a hand by its grip, the way the kit holds a visitor's item in a headset (presence.ts): for a world's
 * own held things too, a blaster of the world's rather than the Bag's. `how` is the thing's `howHeld` (an item's, or a
 * world's own `HowHeld`). Its first grip is the main hand's, the right: in the left it is turned over
 * (`mirroredGrip`). `thing` is put in `palm` (the kit's held hand's `palm`, or `palmOnGrip(side)` on a controller's
 * grip) if it isn't in it. With `points`, the way the holding hand points in the world, a thing carried `aimed` is
 * turned along it, so it points where its shots go, and anything else hangs upright facing that way; without, it is
 * turned as its grip says. Call it each frame the hand moves. Gives the grip used, for the hand to close round.
 */
export function holdInHand(thing: THREE.Object3D, palm: THREE.Object3D, how: Pick<HowHeld, "grips" | "carry">, side: "left" | "right", points?: THREE.Vector3 | null): HeldGrip {
  const grip = side === "left" ? mirroredGrip(how.grips[0]!) : how.grips[0]!;
  if (thing.parent !== palm) palm.add(thing);
  heldInPalm(thing, palm, grip, points ? (how.carry === "aimed" ? { along: points } : { facing: points }) : {});
  return grip;
}

/**
 * A palm for a hand drawn with none of its own (a controller that isn't a Quest's, a tracked hand), on its grip
 * (WebXR's grip space): at the grip's middle, the fingers along its -Y, the palm facing its -X on a right hand and +X on
 * a left, as the Docent's palm is put on a grip (slice 3).
 */
export function palmOnGrip(side: "left" | "right"): THREE.Group {
  const palm = new THREE.Group();
  palm.name = "nswp-palm-on-grip";
  const s = side === "right" ? 1 : -1;
  palm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, s), new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, 1, 0)));
  return palm;
}
