import { sceneryMesh } from "./scenery.js";
import type { Recipe } from "./voxel/recipe.js";

self.onmessage = ({ data }: MessageEvent<Recipe>) => {
  try {
    const m = sceneryMesh(data);
    self.postMessage(m, { transfer: [m.positions.buffer, m.normals.buffer, m.colors.buffer, m.indices.buffer] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
