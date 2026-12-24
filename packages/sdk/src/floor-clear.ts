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

/** Triangles in a run, for a large still mesh: runs of them in order, each with its box, are tried before them. */
export const RUN = 128;
interface Runs {
  /** Each run's box, in the geometry's own space, six numbers a run (min xyz, max xyz). */
  boxes: Float32Array;
  triangles: number;
}
const runsOf = new WeakMap<THREE.BufferGeometry, Runs>();
/** A large still mesh's triangles cut into runs, worked out once for its geometry. */
export const runsFor = (g: THREE.BufferGeometry): Runs => {
  const known = runsOf.get(g);
  const position = g.attributes.position as THREE.BufferAttribute;
  const triangles = (g.index ? g.index.count : position.count) / 3;
  if (known && known.triangles === triangles) return known;
  const runs = Math.ceil(triangles / RUN);
  const boxes = new Float32Array(runs * 6);
  for (let r = 0; r < runs; r++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let t = r * RUN; t < Math.min(triangles, (r + 1) * RUN); t++)
      for (let k = 0; k < 3; k++) {
        const v = g.index ? g.index.getX(t * 3 + k) : t * 3 + k;
        const x = position.getX(v), y = position.getY(v), z = position.getZ(v);
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (z < z0) z0 = z;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
        if (z > z1) z1 = z;
      }
    boxes.set([x0, y0, z0, x1, y1, z1], r * 6);
  }
  const made = { boxes, triangles };
  runsOf.set(g, made);
  return made;
};
const localRay = new THREE.Ray();
const inverse = new THREE.Matrix4();
const runBox = new THREE.Box3();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vc = new THREE.Vector3();
const hitAt = new THREE.Vector3();
/**
 * Whether a large still mesh has a triangle on the ray nearer than `reach`, its runs' boxes tried first. As three's own
 * `Mesh.raycast` decides it, but for one material on the whole: a mesh with groups, morphs or more than one material
 * is left to three.
 */
const crossedNearer = (mesh: THREE.Mesh, ray: THREE.Ray, reach: number, raycaster: THREE.Raycaster): boolean => {
  const g = mesh.geometry;
  const material = mesh.material as THREE.Material | THREE.Material[];
  if (Array.isArray(material) || g.groups.length > 1 || g.morphAttributes.position || g.drawRange.count !== Infinity || g.drawRange.start !== 0) {
    hits.length = 0;
    mesh.raycast(raycaster, hits);
    return hits.some((h) => h.distance < reach);
  }
  const { boxes, triangles } = runsFor(g);
  inverse.copy(mesh.matrixWorld).invert();
  localRay.copy(ray).applyMatrix4(inverse);
  const position = g.attributes.position as THREE.BufferAttribute;
  const side = material.side;
  for (let r = 0; r * RUN < triangles; r++) {
    runBox.min.fromArray(boxes, r * 6);
    runBox.max.fromArray(boxes, r * 6 + 3);
    if (!localRay.intersectsBox(runBox)) continue;
    for (let t = r * RUN; t < Math.min(triangles, (r + 1) * RUN); t++) {
      const a = g.index ? g.index.getX(t * 3) : t * 3;
      const b = g.index ? g.index.getX(t * 3 + 1) : t * 3 + 1;
      const c = g.index ? g.index.getX(t * 3 + 2) : t * 3 + 2;
      va.fromBufferAttribute(position, a);
      vb.fromBufferAttribute(position, b);
      vc.fromBufferAttribute(position, c);
      const hit = side === THREE.BackSide ? localRay.intersectTriangle(vc, vb, va, true, hitAt) : localRay.intersectTriangle(va, vb, vc, side === THREE.FrontSide, hitAt);
      if (!hit) continue;
      hitAt.applyMatrix4(mesh.matrixWorld);
      const d = ray.origin.distanceTo(hitAt);
      if (d >= raycaster.near && d < reach) return true;
    }
  }
  return false;
};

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
 * - only a large mesh, or one whose box holds the eye, is tried triangle by triangle, and only as far as the floor:
 *   its triangles in runs of 128 in order, each run's box worked out once for its geometry and tried first.
 * Trying every triangle of every mesh took a third of a desk's time with a mouse over the Cathedral; this, under 4%
 * (2026-12-09).
 * A box is a little larger than what it holds: just round something, the ring may not show where a triangle would
 * have let it.
 * Anything marked `userData.nswpFar` is passed over whole: scenery far off that is never between the eye and the
 * floor, such as the environment's skyline (one shape round the whole place, whose box always holds the eye).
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
      // The eye in its box (standing in someone): tried by its triangles, as three tries them.
      if (box.containsPoint(ray.origin)) {
        hits.length = 0;
        skinned.raycast(raycaster, hits);
        return !hits.some((h) => h.distance < reach);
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
    // A box round the eye is always tried by its triangles: three's `intersectBox` from inside a box gives where the ray
    // leaves it, which says nothing of what it passes on the way.
    const round = box.containsPoint(ray.origin);
    if (!round) {
      if (!ray.intersectBox(box, at) || ray.origin.distanceTo(at) >= reach) return false;
      const size = box.getSize(at);
      if (Math.max(size.x, size.y, size.z) < large) return true;
    }
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      hits.length = 0;
      mesh.raycast(raycaster, hits);
      return hits.some((h) => h.distance < reach);
    }
    return crossedNearer(mesh, ray, reach, raycaster);
  };
  const walk = (obj: THREE.Object3D): void => {
    if (!clear || !obj.visible || obj.userData.nswpFar || o.skip?.(obj)) return;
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
