/**
 * The first of a world's shapes a ray meets, for what is asked often (a bullet's step, a laser's dot). It gives what
 * `Raycaster.intersectObjects(shapes)[0]` gives, for much less: three goes through every triangle of every shape whose
 * sphere the ray enters, however far behind the first one met that is.
 */
import * as THREE from "three";

/** A shape of fewer triangles than this isn't worth asking its box first. */
const MANY = 300;
const boxesKnown = new WeakMap<THREE.BufferGeometry, { box: THREE.Box3; position: unknown; version: number }>();
const [inverted, local, corner] = [new THREE.Matrix4(), new THREE.Ray(), new THREE.Vector3()];

/** Whether the ray is in the shape's own box before `far`. One that moves in itself, or has its own way to be met, is always asked. */
function reaches(mesh: THREE.Mesh, ray: THREE.Raycaster): boolean {
  if (mesh.raycast !== THREE.Mesh.prototype.raycast || (mesh as THREE.SkinnedMesh).isSkinnedMesh || mesh.morphTargetInfluences?.length) return true;
  const { geometry } = mesh;
  const position = geometry.attributes.position as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
  if (!position || (geometry.index?.count ?? position.count) < MANY * 3) return true;
  const version = (position as THREE.BufferAttribute).version ?? (position as THREE.InterleavedBufferAttribute).data?.version ?? 0;
  let known = boxesKnown.get(geometry);
  // Kept here and not on the geometry: three would go by a box there even once its points have moved.
  if (!known || known.position !== position || known.version !== version) boxesKnown.set(geometry, (known = { box: new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute), position, version }));
  local.copy(ray.ray).applyMatrix4(inverted.copy(mesh.matrixWorld).invert());
  if (known.box.containsPoint(local.origin)) return true;
  if (!local.intersectBox(known.box, corner)) return false;
  return corner.applyMatrix4(mesh.matrixWorld).distanceTo(ray.ray.origin) <= ray.far;
}

/** `likely`: what was met the last time, asked first, so that nearly everything behind it is left out at once. */
export function firstShape(shapes: readonly THREE.Object3D[], ray: THREE.Raycaster, likely?: THREE.Object3D | null): THREE.Intersection | undefined {
  const { far } = ray;
  let first: THREE.Intersection | undefined;
  const met: THREE.Intersection[] = [];
  const ask = (shape: THREE.Object3D): void => {
    if (!shape.layers.test(ray.layers) || !reaches(shape as THREE.Mesh, ray)) return;
    met.length = 0;
    shape.raycast(ray, met);
    for (const hit of met) if (hit.distance <= far && (!first || hit.distance < first.distance)) first = hit;
    if (first) ray.far = first.distance;
  };
  if (likely && shapes.includes(likely)) ask(likely);
  for (const shape of shapes) if (shape !== likely) ask(shape);
  ray.far = far;
  return first;
}
