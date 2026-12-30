import type { Recipe } from "./voxel/recipe.js";

export const triangleLimit = 32000;
// The worker reports the submitted index count. Never persist an estimate.
const counts = new WeakMap<Recipe, number>();
export function countScenery(source: Recipe, triangles: number) {
  counts.set(source, triangles);
  return triangles;
}
export const sceneryCount = (source: Recipe) => counts.get(source);
