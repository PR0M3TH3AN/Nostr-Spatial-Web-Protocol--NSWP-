/**
 * Where each of the visitor's own hands grips (WebXR's grip space): what the room is told of a hand, and what a reach
 * is read from (docs/plans/docent-figure.md, slice 3). The middle of the curled fingers, +Y back along the arm, -Z
 * toward the thumb, the back of a right hand toward +X and of a left toward -X: whether the hand holds a controller
 * or is tracked itself, as protocol/06 says.
 *
 * - **Holding a controller,** three.js keeps the grip (`renderer.xr.getControllerGrip(i)`), and that is used.
 * - **A tracked hand** has a grip space too, but three.js reads it only where no hand is drawn for that input: once
 *   `getHand(i)` has been asked for (the kit asks, to draw a tracked hand's joints), it reads the joints instead and
 *   leaves the grip hidden. So the grip space of a tracked hand is read here, each frame, from the frame being drawn,
 *   and kept beside three's grip, in the same space.
 * - **Which hand is which** comes from each input's own handedness, not its slot; until one says, the first slot is
 *   taken as the left.
 */
import type { HandClosed } from "@nswp/core";
import * as THREE from "three";

/** What the grips are read from: a Three.js renderer, or anything that answers the same questions. */
export interface OwnGripsOptions {
  renderer: { xr: { getControllerGrip?(i: number): THREE.Object3D; getFrame?(): XRFrame | null; getReferenceSpace?(): XRReferenceSpace | null; getSession?(): XRSession | null } };
  /** The controllers' target rays (`renderer.xr.getController(i)`): one slot each. */
  controllers: readonly THREE.Object3D[];
  /** Where a grip with no parent is put: the visitor's rig. */
  rig: THREE.Object3D;
  /** The grips, where a world has its own. Left out, the renderer's own. */
  grips?: readonly THREE.Object3D[];
}

export interface OwnGrips {
  /**
   * What a controller's slot (three's, and the page's `controllers`) carries now. Never read by its place in the session's
   * own list: a controller put down and taken up again comes back at the end of that list, and in the slot it had.
   * A slot that hasn't been told what it carries takes what no other slot has, in the list's order.
   */
  source(slot: number): XRInputSource | undefined;
  /** The slot of the hand on this side, or -1. */
  slot(side: "left" | "right"): number;
  /** A hand's grip, where it is tracked: in the world, as an object to read its place and turn from. Null where not. */
  of(side: "left" | "right"): THREE.Object3D | null;
  /** Each frame in a headset, from inside the frame's own drawing: a tracked hand's grip read afresh. */
  tend(): void;
  /**
   * How closed a hand is (docs/plans/docent-figure.md, phase 2, slice 3), as of the last `tend`: from a controller,
   * its trigger and squeeze; from a tracked hand, its pinch and the curl of its other three fingers. Null where it
   * isn't tracked.
   */
  closed(side: "left" | "right"): HandClosed | null;
  /**
   * Where a tracked hand pinches, in the world, as of the last `tend`: the point between its thumb's and index's tips.
   * Null for a controller, or a hand whose tips can't be read. What its pinch takes is measured from here.
   */
  pinchAt(side: "left" | "right"): THREE.Vector3 | null;
}

/**
 * How a tracked hand's closing is read from its joints, in metres and shares. The pinch: the thumb's and the index's
 * tips this far apart is fully closed, and `pinchOpen` open. A finger's curl: its tip's distance from its knuckle at
 * the palm (the metacarpal) against the finger's own length, `curlOpen` straight and `curlClosed` in a fist.
 */
export const HAND_READING = { pinchClosed: 0.015, pinchOpen: 0.06, curlOpen: 0.95, curlClosed: 0.5 } as const;

const fingerJoints = (finger: string) => [`${finger}-metacarpal`, `${finger}-phalanx-proximal`, `${finger}-phalanx-intermediate`, `${finger}-phalanx-distal`, `${finger}-tip`];

/** A tracked hand's closing, from its joints' places this frame: null where they can't all be read. */
function handClosedOf(frame: XRFrame, hand: XRHand, space: XRReferenceSpace): HandClosed | null {
  const at = (name: string): THREE.Vector3 | null => {
    const joint = hand.get(name as XRHandJoint);
    let pose: XRJointPose | undefined;
    try {
      pose = joint ? frame.getJointPose?.(joint, space) : undefined;
    } catch {
      pose = undefined;
    }
    const p = pose?.transform.position;
    return p ? new THREE.Vector3(p.x, p.y, p.z) : null;
  };
  const R = HAND_READING;
  const share = (v: number, open: number, closed: number) => Math.min(1, Math.max(0, (open - v) / (open - closed)));
  const thumb = at("thumb-tip");
  const index = at("index-finger-tip");
  if (!thumb || !index) return null;
  const curls: number[] = [];
  for (const finger of ["middle-finger", "ring-finger", "pinky-finger"]) {
    const points = fingerJoints(finger).map(at);
    if (points.some((p) => !p)) return null;
    const ps = points as THREE.Vector3[];
    let length = 0;
    for (let i = 1; i < ps.length; i++) length += ps[i]!.distanceTo(ps[i - 1]!);
    if (length < 1e-4) return null;
    curls.push(share(ps[ps.length - 1]!.distanceTo(ps[0]!) / length, R.curlOpen, R.curlClosed));
  }
  return { trigger: share(thumb.distanceTo(index), R.pinchOpen, R.pinchClosed), squeeze: curls.reduce((a, b) => a + b, 0) / curls.length };
}

/** The point between a tracked hand's thumb and index tips this frame, in the reference space: null where unread. */
function pinchOf(frame: XRFrame, hand: XRHand, space: XRReferenceSpace): THREE.Vector3 | null {
  const tips: THREE.Vector3[] = [];
  for (const name of ["thumb-tip", "index-finger-tip"] as const) {
    const joint = hand.get(name);
    let pose: XRJointPose | undefined;
    try {
      pose = joint ? frame.getJointPose?.(joint, space) : undefined;
    } catch {
      pose = undefined;
    }
    const p = pose?.transform.position;
    if (!p) return null;
    tips.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  return tips[0]!.add(tips[1]!).multiplyScalar(0.5);
}

export function createOwnGrips(o: OwnGripsOptions): OwnGrips {
  const slots = o.controllers.map((ray, i) => {
    const grip = o.grips?.[i] ?? o.renderer.xr.getControllerGrip?.(i) ?? ray;
    if (grip !== ray && !grip.parent) (ray.parent ?? o.rig).add(grip);
    // A tracked hand's grip, read here: in the same space as three's grip, so it is placed the same way.
    const held = new THREE.Object3D();
    held.name = "nswp-hand-grip";
    held.matrixAutoUpdate = false;
    held.visible = false;
    (grip.parent ?? o.rig).add(held);
    const slot = { grip, held, source: null as XRInputSource | null, closed: null as HandClosed | null, pinch: null as THREE.Vector3 | null };
    if (grip !== ray) {
      // What it is comes with it; a slot changes hands as controllers are put down and hands taken up.
      grip.addEventListener("connected" as never, ((e: { data?: XRInputSource }) => void (slot.source = e.data ?? null)) as never);
      grip.addEventListener("disconnected" as never, (() => {
        slot.source = null;
        slot.closed = null;
        slot.pinch = null;
        held.visible = false;
      }) as never);
    }
    return slot;
  });
  const sideOf = (s: (typeof slots)[number]) => (s.source?.handedness === "left" || s.source?.handedness === "right" ? s.source.handedness : null);
  const slotOf = (side: "left" | "right") => {
    const said = slots.findIndex((s) => sideOf(s) === side);
    const i = said >= 0 ? said : slots.every((s) => sideOf(s) === null) ? (side === "left" ? 0 : 1) : -1;
    return i >= 0 ? slots[i] : undefined;
  };
  const carried = (i: number): XRInputSource | undefined => {
    const list = [...(o.renderer.xr.getSession?.()?.inputSources ?? [])];
    // One that is no longer in the session's list is carried by nobody: its controllers were taken for a moment.
    const known = (s: (typeof slots)[number]) => (s.source && list.includes(s.source) ? s.source : undefined);
    const own = slots[i] && known(slots[i]!);
    if (own || !slots[i]) return own;
    const free = list.filter((source) => !slots.some((s) => known(s) === source));
    return free[slots.slice(0, i).filter((s) => !known(s)).length];
  };
  return {
    source: carried,
    slot: (side) => slots.findIndex((_, i) => carried(i)?.handedness === side),
    of(side) {
      const s = slotOf(side);
      if (!s) return null;
      if (s.grip.visible) return s.grip;
      return s.held.visible ? s.held : null;
    },
    closed(side) {
      const s = slotOf(side);
      return s && (s.grip.visible || s.held.visible) ? s.closed : null;
    },
    pinchAt(side) {
      const s = slotOf(side);
      if (!s?.pinch || !s.held.visible) return null;
      // Read in the reference space, as the hand's grip is: placed the same way, under the same parent.
      const parent = s.held.parent ?? o.rig;
      parent.updateMatrixWorld(true);
      return parent.localToWorld(s.pinch.clone());
    },
    tend() {
      const frame = o.renderer.xr.getFrame?.() ?? null;
      const space = o.renderer.xr.getReferenceSpace?.() ?? null;
      for (const s of slots) {
        const source = s.source;
        // How closed it is: a controller's trigger and squeeze (xr-standard: buttons 0 and 1), or a tracked hand's.
        const buttons = source?.gamepad?.buttons;
        s.closed = source?.hand
          ? frame && space
            ? handClosedOf(frame, source.hand, space)
            : null
          : buttons
            ? { trigger: buttons[0]?.value ?? 0, squeeze: buttons[1]?.value ?? 0 }
            : null;
        s.pinch = source?.hand && frame && space ? pinchOf(frame, source.hand, space) : null;
        if (!frame || !space || !source?.hand || !source.gripSpace) {
          s.held.visible = false;
          continue;
        }
        let pose: XRPose | undefined;
        try {
          pose = frame.getPose(source.gripSpace, space);
        } catch {
          pose = undefined;
        }
        s.held.visible = !!pose;
        if (!pose) continue;
        s.held.matrix.fromArray(pose.transform.matrix);
        s.held.matrix.decompose(s.held.position, s.held.quaternion, s.held.scale);
        s.held.matrixWorldNeedsUpdate = true;
      }
    },
  };
}
