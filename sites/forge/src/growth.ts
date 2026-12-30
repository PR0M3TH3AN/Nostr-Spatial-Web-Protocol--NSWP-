import { lowHeight } from "./bare-controls.js";
import { readSketch,type TreeSketch } from "./tree-sketch.js";
import { readSurface,type TreeSurface } from "./tree-surface.js";
import { controls, treeControls, isSlot, checkSlot } from "./tree-slots.js";
import { flora, isSpecies } from "./flora.js";
import type { Plant } from "./voxel/studio.js";

// Omitted style selects realistic at draw time, without rewriting saved kits.
export const oakStyle = (form?: Growth) => form?.style || (form && Object.keys(form).length ? 0 : 3);
/** An oak whose maker chose one of the first three drawings keeps it. Every other oak is drawn from the library (old-plants.ts). */
export const drawnOak = (form?: Growth) => !!form?.classic || form?.style === 1 || form?.style === 2;
export const oakStyles = ["Classic", "Low-poly", "Painterly", "Realistic"] as const;
export const growthRanges = {
  ...controls,
  classic: [0, 1, 0],
  style: [0, 3, 0],
  fixed: [0, 1, 0],
  forks: [4, 10, 7],
  droop: [0, 180, 100],
  crown: [0, 150, 100],
  seed: [0, 999, 359],
  height: [30, 180, 100],
  spread: [25, 190, 100],
  lean: [-65, 65, 0],
  hue: [-180, 180, 0],
  density: [2, 6, 4],
  roots: [0, 180, 0],
  twist: [-90, 90, 0],
  root: [1, 5, 1],
  reach: [25, 180, 100],
  bend: [-80, 80, 0],
} as const;
export type Growth = Partial<Record<keyof typeof growthRanges, number>> & { sketch?:TreeSketch; surface?:TreeSurface };
export type Garden = Partial<Record<Plant["kind"], Growth>>;
export const specimenLimit = 8;
export function growth(form: Growth, kind: Plant["kind"] = "oak") {
  if (!form || typeof form !== "object" || Array.isArray(form)) throw Error("Expected a plant design.");
  const out: Growth = {};
  for (const k of Object.keys(form).sort() as (keyof Growth)[]) {
    if(k==="sketch"){
      if(!isSlot(kind)||!kind.startsWith("tree"))throw Error("Choose a tree that supports drawn branches.");
      out.sketch=readSketch(form.sketch);
      continue;
    }
    if(k==="surface"){
      if(!isSlot(kind))throw Error("Choose a plant from the library.");
      out.surface=readSurface(form.surface);
      continue;
    }
    if (!Object.hasOwn(growthRanges, k)) throw Error("Unknown plant control.");
    if(Object.hasOwn(treeControls,k) && !kind.startsWith("tree"))throw Error("Choose a tree for this control.");
    if(Object.hasOwn(controls,k) && !isSlot(kind)) throw Error("This plant does not support that adjustment.");
    if (isSlot(kind) && ["classic","style","forks","droop","crown","root","reach","bend","density","twist"].includes(k))
      throw Error("Unknown plant control.");
    if (kind !== "oak" && !(k==="fixed" && isSlot(kind)) && ["classic", "style", "fixed", "forks", "droop", "crown"].includes(k))
      throw Error("Oak controls require an oak.");
    const low = k === "height" && isSlot(kind) && !kind.startsWith("tree"),
      [lo, hi, base] = low ? [...lowHeight, growthRanges.height[2]] : growthRanges[k],
      v = form[k]!;
    if (!Number.isSafeInteger(v) || v < lo || v > hi) throw Error("Invalid plant control.");
    if (v !== base) out[k] = v;
  }
  checkSlot(kind,out);
  if (out.style && out.classic) throw Error('Choose one oak style.');
  return out;
}
export function garden(g: Garden) {
  if (!g || typeof g !== "object" || Array.isArray(g)) throw Error("Expected plant designs.");
  const out: Garden = {};
  for (const k of Object.keys(g) as Plant["kind"][]) {
    if (!isSpecies(k)) throw Error("Unknown species.");
    out[k] = growth(g[k]!, k);
  }
  return out;
}
export function design(p: Plant, g?: Garden) {
  return p.form ?? g?.[p.kind];
}
export const plantHeight = (p: Plant, g?: Garden) =>
  (flora[p.kind].height * (p.scale ?? 100) * (design(p, g)?.height ?? 100)) / 10000;
