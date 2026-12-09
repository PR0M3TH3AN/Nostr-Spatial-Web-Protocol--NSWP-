/**
 * A held thing drawn over the world at a desk and on a phone (docs/backlog/held-thing-never-clips.md; nswp-agents
 * D273): standing square against a wall pushed the held blaster into it. The usual first-person way, in the same pass:
 * its depth is squeezed into the nearest share of the depth buffer (`HELD_OVER.share`), so nothing of the world can be
 * nearer than it and cut into it, while its own parts still hide each other as before (the squeeze keeps their order).
 * Its light is the world's own, and its shadow is drawn from its own place, as before: only where it is drawn changes.
 *
 * On its own copies of the materials: a model held is a clone of the item's (`items.model`), which shares materials
 * with every other copy, and none of those may be drawn over. In a headset it is put back to true depth: held in a
 * real hand, it meets a wall as the hand does. `drawnOver` is called each frame by the kit, and does nothing where it is
 * already as asked.
 */
import * as THREE from "three";

export const HELD_OVER = {
  /** The share of the depth range nearest the eye that a held thing is drawn in. */
  share: 0.01,
} as const;

/** The squeeze, after the vertex is placed: z from [-w, w] to [-w, -w + 2·share·w], in order. */
export const HELD_OVER_LINE = `gl_Position.z = mix(-gl_Position.w, gl_Position.z, ${HELD_OVER.share.toFixed(4)});`;

/** Each copy made for drawing over, and the material it was made from. */
const madeFrom = new WeakMap<THREE.Material, THREE.Material>();

/** Whether this material is a copy drawn over the world. */
export const isDrawnOver = (m: THREE.Material): boolean => madeFrom.has(m);

const heldOverCopy = (from: THREE.Material): THREE.Material => {
  const copy = from.clone();
  const before = from.onBeforeCompile;
  const key = from.customProgramCacheKey.bind(from);
  copy.onBeforeCompile = (shader, renderer) => {
    before.call(from, shader, renderer);
    // Every material three draws a mesh with places its vertex in this chunk; one that doesn't is left as it is.
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n\t${HELD_OVER_LINE}`);
  };
  copy.customProgramCacheKey = () => `${key()}|nswp-held-over`;
  madeFrom.set(copy, from);
  return copy;
};

const trueDepthAgain = (copy: THREE.Material): THREE.Material => {
  const from = madeFrom.get(copy);
  if (!from) return copy;
  // A tint changed while it was held (items.ts, applyTints) is kept: it went to the copy.
  const c = copy as THREE.MeshStandardMaterial;
  const f = from as THREE.MeshStandardMaterial;
  if (c.userData?.nswpTint) {
    if (c.color && f.color) f.color.copy(c.color);
    if (c.emissive && f.emissive) f.emissive.copy(c.emissive);
  }
  copy.dispose();
  return from;
};

/**
 * Draw a held thing over the world (`drawOver`), or at true depth again. Only its meshes' own materials change, each for a
 * copy of its own; points, lines and sprites are left as they are.
 */
export function drawnOver(root: THREE.Object3D, drawOver: boolean): void {
  // One copy for each material, however many of its meshes share it.
  const copies = new Map<THREE.Material, THREE.Material>();
  const made = (m: THREE.Material): THREE.Material => copies.get(m) ?? copies.set(m, heldOverCopy(m)).get(m)!;
  const done = new Map<THREE.Material, THREE.Material>();
  const undone = (m: THREE.Material): THREE.Material => done.get(m) ?? done.set(m, trueDepthAgain(m)).get(m)!;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const one = (m: THREE.Material): THREE.Material => (drawOver ? (madeFrom.has(m) || (m as THREE.RawShaderMaterial).isRawShaderMaterial ? m : made(m)) : undone(m));
    // Each frame asks again: nothing is made or swapped where it is already as asked.
    const now = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (now.every((m) => madeFrom.has(m) === drawOver || (drawOver && (m as THREE.RawShaderMaterial).isRawShaderMaterial))) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
}
