/**
 * One skeleton for a figure's meshes that move with the same bones.
 *
 * A model's skinned meshes often share one skin: a Docent's three levels of detail, each in three pieces, are all
 * bound to the same 57 bones. Three's loader and its skinned clone still give each mesh a skeleton of its own, and the
 * renderer works out every skeleton's bones and sends them to the graphics card once a frame for each one in view: a
 * Docent did it three times a frame for the level shown (the performance session's measure: 36 sends a frame for the
 * Cathedral's twelve singers). Meshes whose skeletons have the same bones, in the same order, at the same rests are
 * given one of them, so the bones are worked out and sent once. What is drawn is the same: a mesh keeps its own bind.
 */
import type * as THREE from "three";

/** How close two rests must be to count as the same. */
const SAME_REST = 1e-6;

function sameSkeleton(a: THREE.Skeleton, b: THREE.Skeleton): boolean {
  if (a === b) return true;
  if (a.bones.length !== b.bones.length || a.boneInverses.length !== b.boneInverses.length) return false;
  for (let i = 0; i < a.bones.length; i++) if (a.bones[i] !== b.bones[i]) return false;
  for (let i = 0; i < a.boneInverses.length; i++) {
    const x = a.boneInverses[i]!.elements;
    const y = b.boneInverses[i]!.elements;
    for (let k = 0; k < 16; k++) if (Math.abs(x[k]! - y[k]!) > SAME_REST) return false;
  }
  return true;
}

/**
 * Give the skinned meshes under `root` that move with the same bones at the same rests one skeleton between them.
 * Call it on a model before it is first drawn. Returns how many meshes were given another's skeleton.
 */
export function shareSkeletons(root: THREE.Object3D): number {
  const kept: THREE.Skeleton[] = [];
  let shared = 0;
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton) return;
    const same = kept.find((s) => sameSkeleton(s, mesh.skeleton));
    if (!same) {
      kept.push(mesh.skeleton);
      return;
    }
    if (same === mesh.skeleton) return;
    // Its own is dropped before it was ever drawn: nothing was sent for it yet.
    mesh.skeleton.dispose();
    mesh.skeleton = same;
    shared++;
  });
  return shared;
}
