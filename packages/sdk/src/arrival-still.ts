/**
 * Whether someone who has arrived has done nothing yet: not moved, not turned, not touched anything. While that is so,
 * someone who was there first and is only now drawn, their connection having taken longer, still finds them arriving,
 * and they are stepped aside (`tendArrival` in presence.ts). After anything they do, they are never moved.
 */
import * as THREE from "three";
import { hypot } from "@nswp/core";
import { headYaw } from "./turn.js";

/**
 * How far a head may have gone from where it arrived, in metres, and how far round, in degrees. In a headset a head is
 * never quite still, so there it has a small allowance.
 */
export const ARRIVAL_STILL = { flat: { metres: 0.05, degrees: 3 }, headset: { metres: 0.25, degrees: 20 } } as const;
/** What counts as touching something, on the page and from a controller or a hand. */
const TOUCHES = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
const PRESSES = ["selectstart", "squeezestart"] as const;

export interface ArrivalStill {
  /** Asked each frame. Once no, it stays no, and nothing is listened to any more. */
  still(): boolean;
  end(): void;
}

export function watchArrival(o: { rig: THREE.Object3D; camera: THREE.Camera; controllers?: readonly THREE.Object3D[]; presenting?: () => boolean }): ArrivalStill {
  const at = new THREE.Vector3();
  const degrees = (a: number, b: number) => Math.abs(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(a - b), Math.cos(a - b))));
  const facing = new THREE.Quaternion();
  const yaw = () => headYaw(o.camera.getWorldQuaternion(facing));
  const from = { head: o.camera.getWorldPosition(new THREE.Vector3()), yaw: yaw(), x: o.rig.position.x, z: o.rig.position.z, turned: o.rig.rotation.y };
  let done = false;
  const touched = () => end();
  // The kit's own types for a controller name no events of a session's; three gives them.
  const pads = (o.controllers ?? []) as unknown as THREE.EventDispatcher<Record<string, object>>[];
  const end = () => {
    if (done) return;
    done = true;
    for (const name of TOUCHES) globalThis.removeEventListener?.(name, touched, true);
    for (const c of pads) for (const name of PRESSES) c.removeEventListener(name, touched);
  };
  for (const name of TOUCHES) globalThis.addEventListener?.(name, touched, { capture: true, passive: true });
  for (const c of pads) for (const name of PRESSES) c.addEventListener(name, touched);
  return {
    still() {
      if (done) return false;
      const most = o.presenting?.() ? ARRIVAL_STILL.headset : ARRIVAL_STILL.flat;
      const flat = ARRIVAL_STILL.flat;
      o.camera.getWorldPosition(at);
      const ok =
        hypot(o.rig.position.x - from.x, o.rig.position.z - from.z) <= flat.metres &&
        degrees(o.rig.rotation.y, from.turned) <= flat.degrees &&
        hypot(at.x - from.head.x, at.z - from.head.z) <= most.metres &&
        degrees(yaw(), from.yaw) <= most.degrees;
      if (!ok) end();
      return ok;
    },
    end,
  };
}
