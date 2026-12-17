/**
 * Nothing worked out for what draws nothing.
 *
 * Each frame three goes through every object in view to choose what to draw. For each mesh or sprite it tests the
 * object against both eyes' views, gets its buffers ready and works out how far away it is, and only then looks at
 * whether its material is drawn at all. The kit keeps many objects that never draw themselves: every doorway's opening,
 * light and frame (drawn by the scene's shared draws), every offer tile (what rays meet) and its column, every label on
 * the atlas, every portal window while the shared draw draws it. In BitPortal's Cyberspace that was 228 of the 280
 * objects three went through each frame (the performance session, 2026-12-16), each costing what a drawn one does.
 *
 * `skipWhileHidden(object)` makes three's first question about it (`intersectsFrustum`) answer "not in view" while its
 * material is hidden, so none of the rest is done. Three would have drawn nothing of it anyway, in the scene and in a
 * shadow, and it still goes through the object's children; rays never ask this. The moment its material is shown again
 * it is drawn as before.
 */
import type * as THREE from "three";

type Culled = THREE.Object3D & { material?: THREE.Material | THREE.Material[]; intersectsFrustum(frustum: THREE.Frustum): boolean };

/** In place of the object's own `intersectsFrustum`: "not in view" while its one material is hidden. */
function hiddenSkipFrustum(this: Culled, frustum: THREE.Frustum): boolean {
  const material = this.material;
  if (material && !Array.isArray(material) && material.visible === false) return false;
  return Object.getPrototypeOf(this).intersectsFrustum.call(this, frustum);
}

/**
 * Three's choosing of what to draw passes over `object` while its material is hidden (`material.visible = false`).
 * For a mesh, sprite, line or points that is only ever hidden or shown, never drawn some other way: a ray target, a
 * collider, a stand-in drawn by a shared draw. A skinned mesh is left as it is (three works out its bones there, and a
 * ray through it reads them), so is a batched mesh (it culls its own) and one with several materials. Returns `object`.
 */
export function skipWhileHidden<T extends THREE.Object3D>(object: T): T {
  const o = object as unknown as Culled & { isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
  if (typeof o.intersectsFrustum !== "function" || o.isSkinnedMesh || o.isBatchedMesh) return object;
  o.intersectsFrustum = hiddenSkipFrustum;
  return object;
}

/** Whether `object` is passed over while hidden (for tests and the draw-budget trial). */
export function skipsWhileHidden(object: THREE.Object3D): boolean {
  return (object as Partial<Culled>).intersectsFrustum === hiddenSkipFrustum;
}
