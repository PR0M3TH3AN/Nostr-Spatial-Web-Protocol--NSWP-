/**
 * What a comment's pen meets in the world (comment-tool.ts): the nearest solid thing on a ray. Only asked while
 * somebody points with the pen, and never more than a small share of the time: a big world has hundreds of meshes, and
 * one with half a million triangles is tried run by run (floor-clear.ts), not corner by corner.
 */
import * as THREE from "three";
import { RUN, runsFor } from "./floor-clear.js";
import type { RayHit } from "./press-pointer.js";

/** How far the pen reaches, in metres, and the most of the time looking may take: after a look that took 2 ms, none for 16. */
export const COMMENT_REACH = { far: 400, restFor: 8, large: 3000, lookAgainMs: 1500 } as const;

const reachRay = new THREE.Ray();
const reachBack = new THREE.Matrix4();
const reachBox = new THREE.Box3();
const reachNormals = new THREE.Matrix3();
const [reachA, reachB, reachC, reachAt] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/** Whether a mesh is something to draw on: shown, solid, and neither a person, a sky nor a light's glow. */
function isCommentable(mesh: THREE.Mesh): boolean {
  if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || !mesh.geometry?.getAttribute("position")) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  // What keeps no place in depth isn't a thing with a surface: skies, glows, words that float.
  return materials.some((m) => m && m.visible && m.depthWrite && m.colorWrite);
}

/** The nearest triangle of one large mesh, its runs' boxes tried first; into `into`, nearer than `most`. How far, or null. */
function commentMeshHit(mesh: THREE.Mesh, ray: THREE.Ray, most: number, into: RayHit): number | null {
  const g = mesh.geometry;
  const { boxes, triangles } = runsFor(g);
  reachRay.copy(ray).applyMatrix4(reachBack.copy(mesh.matrixWorld).invert());
  const position = g.getAttribute("position") as THREE.BufferAttribute;
  const side = (mesh.material as THREE.Material).side;
  let nearest: number | null = null;
  for (let r = 0; r * RUN < triangles; r++) {
    reachBox.min.fromArray(boxes, r * 6);
    reachBox.max.fromArray(boxes, r * 6 + 3);
    if (!reachRay.intersectsBox(reachBox)) continue;
    for (let t = r * RUN; t < Math.min(triangles, (r + 1) * RUN); t++) {
      const corner = (k: number) => (g.index ? g.index.getX(t * 3 + k) : t * 3 + k);
      reachA.fromBufferAttribute(position, corner(0));
      reachB.fromBufferAttribute(position, corner(1));
      reachC.fromBufferAttribute(position, corner(2));
      const hit = side === THREE.BackSide ? reachRay.intersectTriangle(reachC, reachB, reachA, true, reachAt) : reachRay.intersectTriangle(reachA, reachB, reachC, side === THREE.FrontSide, reachAt);
      if (!hit) continue;
      const far = reachAt.applyMatrix4(mesh.matrixWorld).distanceTo(ray.origin);
      if (far >= (nearest ?? most)) continue;
      nearest = far;
      into.point.copy(reachAt);
      into.facing.crossVectors(reachB.sub(reachA), reachC.sub(reachA)).applyMatrix3(reachNormals.getNormalMatrix(mesh.matrixWorld)).normalize();
    }
  }
  return nearest;
}

export interface CommentReach {
  /** The nearest thing on this ray now. */
  cast(raycaster: THREE.Raycaster): RayHit | null;
  /** The same, at most a small share of the time: `undefined` where it isn't the moment to look. */
  look(raycaster: THREE.Raycaster, now?: () => number): RayHit | null | undefined;
}

/** `skip`: what is never drawn on, with all it holds (the visitor's own hands, the tool's own things). */
export function createCommentReach(scene: THREE.Object3D, skip: (o: THREE.Object3D) => boolean): CommentReach {
  let things: THREE.Mesh[] = [];
  let gatheredAt = -Infinity;
  let restUntil = -Infinity;
  const clock = () => performance.now();
  const one: THREE.Intersection[] = [];
  const spare: RayHit = { point: new THREE.Vector3(), facing: new THREE.Vector3() };
  const gather = (o: THREE.Object3D): void => {
    if (!o.visible || skip(o)) return;
    if (isCommentable(o as THREE.Mesh)) things.push(o as THREE.Mesh);
    for (const c of o.children) gather(c);
  };
  const cast = (raycaster: THREE.Raycaster): RayHit | null => {
    const now = clock();
    // Things come and go: gathered again now and then, not at every look.
    if (now - gatheredAt > COMMENT_REACH.lookAgainMs) {
      gatheredAt = now;
      things = [];
      gather(scene);
    }
    let far: number = COMMENT_REACH.far;
    let found: RayHit | null = null;
    const was = raycaster.far;
    for (const mesh of things) {
      const g = mesh.geometry;
      const count = (g.index ?? g.getAttribute("position")).count / 3;
      raycaster.far = far;
      const plain = !(mesh as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(mesh.material) && g.groups.length < 2 && !g.morphAttributes.position && g.drawRange.start === 0 && g.drawRange.count === Infinity;
      if (count > COMMENT_REACH.large && plain) {
        const at = commentMeshHit(mesh, raycaster.ray, far, spare);
        if (at === null) continue;
        far = at;
        found ??= { point: new THREE.Vector3(), facing: new THREE.Vector3() };
        found.point.copy(spare.point);
        found.facing.copy(spare.facing);
        continue;
      }
      one.length = 0;
      mesh.raycast(raycaster, one);
      for (const hit of one) {
        if (hit.distance >= far) continue;
        far = hit.distance;
        found ??= { point: new THREE.Vector3(), facing: new THREE.Vector3() };
        found.point.copy(hit.point);
        found.facing.copy(raycaster.ray.direction).negate();
        if (!hit.face) continue;
        found.facing.copy(hit.face.normal);
        if (hit.instanceId !== undefined) {
          (mesh as THREE.InstancedMesh).getMatrixAt(hit.instanceId, reachBack);
          found.facing.applyMatrix3(reachNormals.getNormalMatrix(reachBack));
        }
        found.facing.applyMatrix3(reachNormals.getNormalMatrix(mesh.matrixWorld)).normalize();
      }
    }
    raycaster.far = was;
    // The side the pen is on.
    if (found && found.facing.dot(raycaster.ray.direction) > 0) found.facing.negate();
    return found;
  };
  return {
    cast,
    look(raycaster, now = clock) {
      const from = now();
      if (from < restUntil) return undefined;
      const hit = cast(raycaster);
      const to = now();
      restUntil = to + (to - from) * COMMENT_REACH.restFor;
      return hit;
    },
  };
}
