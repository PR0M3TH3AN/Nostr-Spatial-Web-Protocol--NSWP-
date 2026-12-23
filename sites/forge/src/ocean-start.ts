import { original } from "./catalog.js";
import { rollingSea } from "./environment.js";
import { newKinds } from "./new-kinds.js";
import type { Studio } from "./voxel/studio.js";

/** An ocean rolls from the start, a lake or a pond stays calm. Water that somebody has set already is left alone. */
export function oceanStarts(s: Studio) {
  if (!newKinds.open || !s.ocean || s.paint?.waterFX) return;
  s.paint = { ...(s.paint ?? structuredClone(original)), waterFX: rollingSea() };
}
/** Takes the ocean away, and with it the waves it came with. Waves that somebody changed stay for the water to come. */
export function oceanEnds(s: Studio) {
  delete s.ocean;
  if (JSON.stringify(s.paint?.waterFX) !== JSON.stringify(rollingSea())) return;
  s.paint = { ...s.paint! };
  delete s.paint.waterFX;
}
