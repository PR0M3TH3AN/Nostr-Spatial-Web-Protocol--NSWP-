import type { Pose } from "@nswp/core";
import * as THREE from "three";
import type { DoorSurface } from "./portal-threshold.js";

/** One per room. Heartbeats carry the last safe head, never hands or positions from a different room. */
export function transitPose() {
  let safe: Pose | undefined;
  return {
    reset() { safe = undefined; },
    next(held: boolean, current: () => Pose): Pose | undefined {
      if (held) return safe;
      const pose = current();
      safe = { head: pose.head };
      return pose;
    },
  };
}

/**
 * Conservative fallback for a remote avatar whose shaders and depth passes are not ours to cut.
 * Hide the whole figure, including mounted objects, when a part straddles an aperture. No material
 * mutations. Checked after interpolation, once per display frame regardless of eye and shadow count.
 */
export function doorPrivacy() {
  const current = new THREE.Vector3(), before = new THREE.Vector3(), hit = new THREE.Vector3();
  const local = new THREE.Matrix4(), box = new THREE.Box3();
  const frames = new WeakMap<THREE.Object3D,{ world: THREE.Matrix4; inv: THREE.Matrix4; pad: number }>();
  const positions = new WeakMap<THREE.Object3D,THREE.Vector3>();
  function overlaps(object: THREE.Object3D, inv: THREE.Matrix4, r: number, h: number): boolean {
    if (!object.visible) return false;
    if ((object as THREE.Mesh).isMesh || (object as THREE.Sprite).isSprite || (object as THREE.Line).isLine) {
      const mesh = object as THREE.Mesh;
      const geometry = mesh.geometry;
      if (geometry) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (!geometry.boundingBox) return true;
        local.multiplyMatrices(inv, mesh.matrixWorld);
        box.copy(geometry.boundingBox).applyMatrix4(local);
        if (box.min.z<=0 && box.max.z>=0 && box.min.x<=r && box.max.x>=-r && box.min.y<=h && box.max.y>=0) return true;
      }
    }
    for (const child of object.children) if (overlaps(child,inv,r,h)) return true;
    return false;
  }
  return (root: THREE.Object3D, head: THREE.Vector3, gates: readonly DoorSurface[]): boolean => {
    let previous = positions.get(root);
    if (!previous) {
      previous = head.clone();
      positions.set(root, previous);
    }
    let hide = false, fresh = false;
    for (const gate of gates) {
      if (!gate.eligible || !gate.frame.visible || gate.pane?.visible===false) continue;
      // The host has already updated gate transforms for the threshold this frame.
      const matrix = gate.frame.matrixWorld;
      let f = frames.get(gate.frame);
      if (!f || !f.world.equals(matrix)) {
        if (Math.abs(matrix.determinant())<1e-10) continue;
        const inv = matrix.clone().invert();
        f = { world: matrix.clone(), inv, pad: 2 * inv.getMaxScaleOnAxis() };
        frames.set(gate.frame, f);
      }
      const r = gate.profile.width/2, h = gate.profile.height;
      current.copy(head).applyMatrix4(f.inv);
      before.copy(previous).applyMatrix4(f.inv);
      if (current.z * before.z < 0) {
        hit.lerpVectors(before,current,before.z/(before.z-current.z));
        if (Math.abs(hit.x)<=r && hit.y>=0 && hit.y<=h) { hide = true; break; }
      }
      // Only visit the mesh tree of a person within reach of a pane.
      if (Math.abs(current.z)>f.pad || Math.abs(current.x)>r+f.pad || current.y < -f.pad || current.y>h+f.pad) continue;
      if (!fresh) { root.updateWorldMatrix(true, true); fresh = true; }
      if (overlaps(root,f.inv,r,h)) { hide = true; break; }
    }
    previous.copy(head);
    return hide;
  };
}
