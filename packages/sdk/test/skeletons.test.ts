// One skeleton for meshes that move with the same bones (skeletons.ts): shared where the bones and their rests are the
// same, never where they differ, and what a mesh draws is unchanged.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { shareSkeletons } from "../src/skeletons.js";

/** Two bones, the second a metre above the first, and a mesh of three corners: one on each bone and one between. */
const rig = () => {
  const root = new THREE.Bone();
  const tip = new THREE.Bone();
  tip.position.y = 1;
  root.add(tip);
  const model = new THREE.Group();
  model.add(root);
  model.updateMatrixWorld(true);
  return { model, bones: [root, tip] };
};
const piece = (bones: THREE.Bone[], inverses?: THREE.Matrix4[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0.5, 0], 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0], 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0], 4));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial());
  // Bound without a bind matrix, a mesh works its rests out again from where the bones are: given rests keep theirs.
  if (inverses) m.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  else m.bind(new THREE.Skeleton(bones));
  return m;
};
const where = (m: THREE.SkinnedMesh, i: number) => m.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute, i));

describe("one skeleton for meshes that move with the same bones", () => {
  it("is shared by meshes with the same bones at the same rests, and what each draws is the same", () => {
    const { model, bones } = rig();
    const [a, b, c] = [piece(bones), piece(bones), piece(bones)];
    model.add(a, b, c);
    // Each was given a skeleton of its own, as a loader and a skinned clone give them.
    expect(new Set([a.skeleton, b.skeleton, c.skeleton]).size).toBe(3);
    // Where the tip's corner and the middle one are once the tip is bent, with a skeleton of its own.
    bones[1]!.rotation.z = 0.7;
    model.updateMatrixWorld(true);
    a.skeleton.update();
    const before = [1, 2].map((i) => where(a, i));
    expect(shareSkeletons(model)).toBe(2);
    expect(b.skeleton).toBe(a.skeleton);
    expect(c.skeleton).toBe(a.skeleton);
    a.skeleton.update();
    for (const [k, i] of [1, 2].entries()) for (const m of [a, b, c]) expect(where(m, i).distanceTo(before[k]!)).toBeLessThan(1e-9);
    // Asked again, nothing more is shared.
    expect(shareSkeletons(model)).toBe(0);
  });

  it("is never shared by meshes on other bones, or on the same bones at other rests", () => {
    const { model, bones } = rig();
    const other = rig();
    const moved = bones.map((bone) => bone.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.25, 0)).invert());
    const [a, b, c] = [piece(bones), piece(other.bones), piece(bones, moved)];
    model.add(a, b, c, other.model);
    expect(shareSkeletons(model)).toBe(0);
    expect(new Set([a.skeleton, b.skeleton, c.skeleton]).size).toBe(3);
  });
});
