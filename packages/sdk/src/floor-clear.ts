import * as THREE from "three";

/** What `floorIsClear` is told besides the ray and the floor point. */
export interface FloorClearOptions {
  /** Something never in the way, with all it holds: the place's sky and ground, the reticle. */
  skip?: (o: THREE.Object3D) => boolean;
  /** How far short of the floor point something must be to stand in the way, in metres: 0.05 if not said. */
  short?: number;
  /**
   * A mesh this large (its box's longest side, in metres) or larger is tried triangle by triangle, as is one whose box
   * holds the eye (a hall's own walls round the visitor): its box says too little. Anything smaller stands in the way
   * if its box does. 6 if not said.
   */
  large?: number;
  /** How far a figure's box reaches past its bones, in metres, for the flesh round them: 0.15 if not said. */
  flesh?: number;
}

const boxOf = new THREE.Box3();
const at = new THREE.Vector3();
const bonesAt = new Map<THREE.Skeleton, THREE.Box3>();
const hits: THREE.Intersection[] = [];

/**
 * Whether a ray reaches a point on the floor with nothing shown standing in the way: for a ring on the floor where a
 * press would take the visitor, looked for while a pointer hovers. Every shown, opaque mesh under `roots` (nothing in a
 * hidden group) is tried by its box in the world first, and most are done with there:
 * - a figure (a skinned mesh) by the box round its bones, worked out once for each skeleton: none of its corners is
 *   moved by its bones to be tried;
 * - anything smaller than `large` stands in the way where its box does;
 * - only a large mesh, or one whose box holds the eye, is tried triangle by triangle, and only as far as the floor.
 * Trying every triangle of every mesh took 36–40% of a desk's time with a mouse over the Cathedral (2026-12-09).
 * A box is a little larger than what it holds: just round something, the ring may not show where a triangle would
 * have let it.
 */
export function floorIsClear(raycaster: THREE.Raycaster, floorPoint: THREE.Vector3, roots: readonly THREE.Object3D[], o: FloorClearOptions = {}): boolean {
  const ray = raycaster.ray;
  const reach = ray.origin.distanceTo(floorPoint) - (o.short ?? 0.05);
  if (reach <= 0) return true;
  const large = o.large ?? 6;
  const flesh = o.flesh ?? 0.15;
  const far = raycaster.far;
  raycaster.far = reach;
  bonesAt.clear();
  let clear = true;
  const tryOne = (mesh: THREE.Mesh): boolean => {
    const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
    if (skinned?.skeleton) {
      let box = bonesAt.get(skinned.skeleton);
      if (!box) {
        box = new THREE.Box3();
        for (const bone of skinned.skeleton.bones) box.expandByPoint(at.setFromMatrixPosition(bone.matrixWorld));
        box.expandByScalar(flesh);
        bonesAt.set(skinned.skeleton, box);
      }
      return !(ray.intersectBox(box, at) && ray.origin.distanceTo(at) < reach);
    }
    const g = mesh.geometry;
    if (!g) return true;
    if (!g.boundingBox) g.computeBoundingBox();
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      // Each copy by its own box.
      const copies = mesh as THREE.InstancedMesh;
      const m = new THREE.Matrix4();
      for (let i = 0; i < copies.count; i++) {
        copies.getMatrixAt(i, m);
        boxOf.copy(g.boundingBox!).applyMatrix4(m.premultiply(mesh.matrixWorld));
        if (!blocksBy(boxOf, mesh)) continue;
        return false;
      }
      return true;
    }
    boxOf.copy(g.boundingBox!).applyMatrix4(mesh.matrixWorld);
    return !blocksBy(boxOf, mesh);
  };
  /** Whether a mesh, its box in the world `box`, stands in the way: by its box, or for a large one by its triangles. */
  const blocksBy = (box: THREE.Box3, mesh: THREE.Mesh): boolean => {
    if (!ray.intersectBox(box, at) || ray.origin.distanceTo(at) >= reach) return false;
    const size = box.getSize(at);
    if (Math.max(size.x, size.y, size.z) < large && !box.containsPoint(ray.origin)) return true;
    hits.length = 0;
    mesh.raycast(raycaster, hits);
    return hits.some((h) => h.distance < reach);
  };
  const walk = (obj: THREE.Object3D): void => {
    if (!clear || !obj.visible || o.skip?.(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !(mesh.material && (mesh.material as THREE.Material).transparent) && !tryOne(mesh)) {
      clear = false;
      return;
    }
    for (const c of obj.children) walk(c);
  };
  try {
    for (const r of roots) walk(r);
  } finally {
    raycaster.far = far;
    bonesAt.clear();
    hits.length = 0;
  }
  return clear;
}
