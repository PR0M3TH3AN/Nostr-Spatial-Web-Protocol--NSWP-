/** One local action track. The item's owner supplies both the moving node
 * and time. Sampling never starts a clip, moves the item or changes a save. */
import * as THREE from "three";
import type { HeldByMe, MovingContact } from "./own-hands.js";

type Side = HeldByMe["side"];
export const OPEN_COVER = { id: "open-cover.v1", engage: .2, follow: .4, release: .8, end: 1 } as const;
const origin = [0, 0, 0] as const;

/** Sample after the part's pose has been evaluated. Omit the contact to cancel. */
export function openCover(node: THREE.Object3D, progress: number, at: readonly number[] = origin): MovingContact {
  return { node, at, progress };
}

const turn = new THREE.Quaternion();
const point = new THREE.Vector3();

/** Check the binding in the current item, optionally returning the evaluated
 * item-local transform. A detached or hidden part cannot retain a contact. */
export function validContact(model: THREE.Object3D, contact: MovingContact, out = new THREE.Matrix4()): boolean {
  const { progress, at, node } = contact;
  if (!node || !model.visible || !Number.isFinite(progress) || progress < 0 || progress > 1
      || at?.length !== 3 || !at.every(Number.isFinite)) return false;
  if (contact.turn) {
    if (contact.turn.length !== 4 || !contact.turn.every(Number.isFinite)) return false;
    turn.fromArray(contact.turn);
    if (turn.lengthSq() <= 1e-12 || !Number.isFinite(turn.lengthSq())) return false;
    out.makeRotationFromQuaternion(turn.normalize());
  } else out.identity();
  out.setPosition(point.fromArray(at));
  let remaining = 128;
  for (let n: THREE.Object3D | null = node; n !== model; n = n.parent) {
    if (!n?.visible || !remaining--) return false;
    if (n.matrixAutoUpdate) n.updateMatrix();
    out.premultiply(n.matrix);
  }
  return out.elements.every(Number.isFinite) && out.determinant() > 1e-12;
}

interface Markers {
  side: Side;
  palm: THREE.Vector3;
  thumb: THREE.Vector3;
  index: THREE.Vector3;
}
const markers = new WeakMap<THREE.Object3D, Markers>();

/** @internal Record unweighted GLB markers in the local coordinates of the
 * bones that carry them. Once per rig, independent of the current action. */
export function registerLandmarks(root: THREE.Object3D, side: Side, rest: ReadonlyMap<string, THREE.Matrix4>) {
  const local = (name: string, bone: string) => {
    const p = new THREE.Vector3().setFromMatrixPosition(rest.get(name)!).applyMatrix4(rest.get(bone)!.clone().invert());
    if (side === "left") p.x *= -1;
    return p;
  };
  markers.set(root, {
    side,
    palm: local("palm", "wrist"),
    thumb: local("thumb-tip", "thumb-phalanx-distal"),
    index: local("index-finger-tip", "index-finger-phalanx-distal"),
  });
}

/** For a local posing preview. The next placement replaces a preview offset. */
export function handWrist(root: THREE.Object3D, side: Side): THREE.Object3D | null {
  return root.children.find(child => markers.get(child)?.side === side) ?? null;
}

export interface HandFit {
  /** Leading side; the opposite side owns the pinch. Distances in item mm. */
  side: Side;
  phase: "idle" | "prepare" | "engage" | "follow" | "return";
  active: string | null;
  palmMm: number | null;
  /** Error of the designated pinch point halfway between both pad markers. */
  padMm: number | null;
  /** Individual tip marker distances to the shared contact, including pad separation. */
  thumbMm: number | null;
  indexMm: number | null;
  /** Tip centre inside a supplied item-space proxy. Null means untested. */
  proxyIntersection: boolean | null;
  fallback: boolean;
}

/** Preview diagnostic only. Read the actual posed bones, including any manual
 * calibration offset, instead of reporting the solver's requested target.
 * Nothing here advances animation or traverses a world to calculate bounds. */
export function handFit(root: THREE.Object3D, item: HeldByMe, proxies?: readonly THREE.Box3[]): HandFit {
  const { side, model, contact } = item;
  const t = contact?.progress ?? 0;
  const phase = !(t > 0 && t < 1) ? "idle" : t < OPEN_COVER.engage ? "prepare"
    : t < OPEN_COVER.follow ? "engage" : t < OPEN_COVER.release ? "follow" : "return";
  const result: HandFit = {
    side, phase, active: null, palmMm: null, padMm: null, thumbMm: null, indexMm: null,
    proxyIntersection: null, fallback: true,
  };
  const primary = handWrist(root, side), grip = item.grips[0];
  if (!root.visible || !model.visible || !primary?.visible || grip?.at?.length !== 3 || !grip.at.every(Number.isFinite)) return result;
  model.updateWorldMatrix(true, false);
  if (!model.matrixWorld.elements.every(Number.isFinite) || model.matrixWorld.determinant() <= 1e-12) return result;
  const inverse = model.matrixWorld.clone().invert();
  // A Studio gizmo may edit matrix elements directly on a manual bone.
  root.updateMatrixWorld(true);
  const read = (wrist: THREE.Object3D, bone: string, key: "palm" | "thumb" | "index") => {
    const joint = wrist.getObjectByName(bone);
    const p = markers.get(wrist)?.[key].clone();
    if (!joint || !p) return null;
    joint.localToWorld(p).applyMatrix4(inverse);
    return Number.isFinite(p.lengthSq()) ? p : null;
  };
  const palm = read(primary, "wrist", "palm");
  if (!palm) return result;
  const target = new THREE.Vector3().fromArray(grip.at);
  if (side === "left" && grip.palm && grip.fingers) target.x *= -1;
  result.palmMm = 1000 * palm.distanceTo(target);
  const anchor = new THREE.Matrix4();
  if (contact && !validContact(model, contact, anchor)) return result;
  result.fallback = false;
  if (!contact || phase === "idle") return result;
  result.active = contact.node.name || OPEN_COVER.id;
  const secondary = handWrist(root, side === "left" ? "right" : "left");
  if (!secondary?.visible) return { ...result, fallback: true };
  if (phase !== "follow") return result;
  const thumb = read(secondary, "thumb-phalanx-distal", "thumb");
  const index = read(secondary, "index-finger-phalanx-distal", "index");
  if (!thumb || !index) return { ...result, fallback: true };
  target.setFromMatrixPosition(anchor);
  result.thumbMm = 1000 * thumb.distanceTo(target);
  result.indexMm = 1000 * index.distanceTo(target);
  if (proxies?.length) result.proxyIntersection = proxies.some(box => box.containsPoint(thumb) || box.containsPoint(index));
  result.padMm = 1000 * thumb.lerp(index, .5).distanceTo(target);
  return result;
}
