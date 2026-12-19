import { checked } from "./library.js";
import { strokeBox } from "./voxel/field.js";
import { newRecipe, type Recipe } from "./voxel/recipe.js";

export const mapSides = [64, 320, 640] as const;
export type MapSide = typeof mapSides[number];

/** Keep metre coordinates, grid, seed and content. Only the outer boundary changes. */
export function resizedMap(r: Recipe, side: MapSide) {
  if (r.district) throw Error("Atlas districts use a fixed 640 m grid.");
  if (!mapSides.includes(side)) throw Error("Choose a map size from Settings.");
  const boundsMm = newRecipe(r.seed, side).boundsMm;
  const half = boundsMm[3];
  if (half < r.boundsMm[3]) {
    for (const stroke of r.edits) {
      const [x,,z,X,,Z] = strokeBox(stroke);
      if (Math.max(-x,-z,X,Z) > half)
        throw Error("Terrain strokes cross that boundary. Choose a larger map.");
    }
    for (const mark of r.studio?.marks ?? []) {
      if (mark.points.some(([x,z]) => Math.max(Math.abs(x), Math.abs(z)) + mark.radius > half))
        throw Error("Landscape paint crosses that boundary. Choose a larger map.");
    }
  }
  try {
    return checked({ ...r, boundsMm });
  } catch (e) {
    if (half < r.boundsMm[3]) throw Error("The current objects or edits won't fit. Choose a larger map.");
    throw e;
  }
}
