import type { Recipe } from "./voxel/recipe.js";

/** What a world can have set before anything stands in it: its air, its rules, and where one arrives. */
const setup = new Set(["sky", "fill", "sun", "azimuth", "elevation", "atmosphere", "light", "climate", "wind", "sounds", "entities", "visitors", "motion", "inputs", "rules", "game"]);

/**
 * A new world: its ground flat and gray as it came, and nothing built, planted or painted. There the measured lines are all there is to
 * walk by, so they stay in Explore too. Whatever a world learns to hold later counts as something until it is named above.
 */
export function stillBare({ edits, terrain, studio }: Recipe): boolean {
  if (edits.length || terrain.preset !== "rolling-hills" || terrain.map || terrain.heightMm) return false;
  if (!studio) return true;
  if (studio.surface !== "gray") return false;
  // Asked in every frame of a walk: no lists made for it.
  for (const k in studio) {
    const v = studio[k as keyof typeof studio];
    if (k !== "surface" && !setup.has(k) && v !== undefined && !(Array.isArray(v) && !v.length)) return false;
  }
  return true;
}
