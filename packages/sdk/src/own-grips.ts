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
import * as THREE from "three";

/** What the grips are read from: a Three.js renderer, or anything that answers the same questions. */
export interface OwnGripsOptions {
  renderer: { xr: { getControllerGrip?(i: number): THREE.Object3D; getFrame?(): XRFrame | null; getReferenceSpace?(): XRReferenceSpace | null } };
  /** The controllers' target rays (`renderer.xr.getController(i)`): one slot each. */
  controllers: readonly THREE.Object3D[];
  /** Where a grip with no parent is put: the visitor's rig. */
  rig: THREE.Object3D;
  /** The grips, where a world has its own. Left out, the renderer's own. */
  grips?: readonly THREE.Object3D[];
}

export interface OwnGrips {
  /** A hand's grip, where it is tracked: in the world, as an object to read its place and turn from. Null where not. */
  of(side: "left" | "right"): THREE.Object3D | null;
  /** Each frame in a headset, from inside the frame's own drawing: a tracked hand's grip read afresh. */
  tend(): void;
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
    const slot = { grip, held, source: null as XRInputSource | null };
    if (grip !== ray) {
      // What it is comes with it; a slot changes hands as controllers are put down and hands taken up.
      grip.addEventListener("connected" as never, ((e: { data?: XRInputSource }) => void (slot.source = e.data ?? null)) as never);
      grip.addEventListener("disconnected" as never, (() => {
        slot.source = null;
        held.visible = false;
      }) as never);
    }
    return slot;
  });
  const sideOf = (s: (typeof slots)[number]) => (s.source?.handedness === "left" || s.source?.handedness === "right" ? s.source.handedness : null);
  return {
    of(side) {
      const said = slots.findIndex((s) => sideOf(s) === side);
      const i = said >= 0 ? said : slots.every((s) => sideOf(s) === null) ? (side === "left" ? 0 : 1) : -1;
      const s = i >= 0 ? slots[i] : undefined;
      if (!s) return null;
      if (s.grip.visible) return s.grip;
      return s.held.visible ? s.held : null;
    },
    tend() {
      const frame = o.renderer.xr.getFrame?.() ?? null;
      const space = o.renderer.xr.getReferenceSpace?.() ?? null;
      for (const s of slots) {
        const source = s.source;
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
