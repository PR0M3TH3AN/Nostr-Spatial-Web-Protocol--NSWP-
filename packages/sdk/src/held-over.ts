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
  // Faint just now: what is asked is of the materials under that. `drawnFaint` is asked again each frame.
  heldSolidAgain(root);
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

type HeldPart = THREE.Object3D & { material: THREE.Material | THREE.Material[] };
type Faint = { copies: Map<THREE.Material, THREE.Material>; under: Map<HeldPart, THREE.Material | THREE.Material[]> };
/** What is held and has been faint, by its root: its see-through copies, and what each part is drawn with otherwise. */
const heldFaints = new WeakMap<THREE.Object3D, Faint>();

const heldFaintCopy = (from: THREE.Material): THREE.Material => {
  const copy = from.clone() as THREE.Material & Record<string, unknown>;
  const was = from as THREE.Material & Record<string, unknown>;
  copy.onBeforeCompile = from.onBeforeCompile.bind(from);
  copy.customProgramCacheKey = from.customProgramCacheKey.bind(from);
  // Its colours are the same objects, so a tint changed meanwhile is both's.
  for (const k of Object.keys(was)) if ((was[k] as THREE.Color | null)?.isColor || k === "uniforms") copy[k] = was[k];
  copy.depthWrite = false;
  if ((from as THREE.MeshPhysicalMaterial).transmission) (copy as unknown as THREE.MeshPhysicalMaterial).transmission = 0;
  if (from.transparent) {
    // See-through by its own opacity. A shader of its own may know none: left out for as long.
    if ((from as THREE.ShaderMaterial).isShaderMaterial) copy.visible = false;
  } else {
    // By a share of the blend, not of the material: every shader has it, a world's own too.
    copy.transparent = true;
    copy.blending = THREE.CustomBlending;
    copy.blendSrc = THREE.ConstantAlphaFactor;
    copy.blendDst = THREE.OneMinusConstantAlphaFactor;
  }
  return copy;
};

function heldSolidAgain(root: THREE.Object3D): void {
  const f = heldFaints.get(root);
  if (!f?.under.size) return;
  // Not where something else was put there meanwhile.
  const ours = new Set(f.copies.values());
  for (const [part, m] of f.under) if ([part.material].flat().every((x) => ours.has(x))) part.material = m;
  f.under.clear();
}

/**
 * Draw a held thing at this share of itself, 0 to 1, so that what is behind it can be read; 1 is as it was. Over the world
 * or at true depth, as it is. Asked each frame it is less than 1, after `drawnOver`. Its copies are kept for the next time:
 * `null` lets them go.
 */
export function drawnFaint(root: THREE.Object3D, share: number | null): void {
  heldSolidAgain(root);
  const f = heldFaints.get(root) ?? { copies: new Map(), under: new Map() };
  if (share === null) {
    for (const copy of f.copies.values()) copy.dispose();
    heldFaints.delete(root);
    return;
  }
  if (share >= 1) return;
  heldFaints.set(root, f);
  const one = (m: THREE.Material): THREE.Material => {
    const copy = f.copies.get(m) ?? f.copies.set(m, heldFaintCopy(m)).get(m)!;
    if (m.transparent) copy.opacity = m.opacity * share;
    else copy.blendAlpha = share;
    return copy;
  };
  root.traverse((o) => {
    const part = o as HeldPart;
    if (!part.material) return;
    f.under.set(part, part.material);
    part.material = Array.isArray(part.material) ? part.material.map(one) : one(part.material);
  });
}
