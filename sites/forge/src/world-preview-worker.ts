import { sketchGrid, type Sketch } from "./elevation-draft.js";
import type { Recipe } from "./voxel/recipe.js";
import { followLandscape } from "./landscape-follow.js";
import { MAX_BYTES, verify, type Revision } from "./library.js";
import { generateLandscape } from "./landscape-generation.js";
import { reliefPreview } from "./landscape-preview.js";
import { worldPreview } from "./world-preview.js";

// The thumbnail is optional. Never run a world, load dependencies or let a
// malformed local revision interfere with opening the saved-world list.
self.onmessage = async ({ data }: MessageEvent<{sketch:Sketch}|{follow:{before:Recipe;after:Recipe}}|{info:Revision; text:string}|{landscape:Parameters<typeof generateLandscape>}|{generate:Parameters<typeof generateLandscape>}>) => {
  try {
    if ("sketch" in data) {
      const grid=sketchGrid(data.sketch);
      self.postMessage(grid,{transfer:[grid.buffer]});
      return;
    }
    if ("follow" in data) {
      self.postMessage({recipe:followLandscape(data.follow.before,data.follow.after)});
      return;
    }
    if ("generate" in data) {
      self.postMessage({recipe:generateLandscape(...data.generate)});
      return;
    }
    if ("landscape" in data) {
      const recipe=generateLandscape(...data.landscape);
      const bitmap=reliefPreview(recipe).transferToImageBitmap();
      self.postMessage({bitmap,recipe},{transfer:[bitmap]});
      return;
    }
    if (data.text.length > MAX_BYTES) throw Error("Oversized preview source.");
    const { recipe } = await verify(data.info, JSON.parse(data.text));
    const bitmap = worldPreview(recipe).transferToImageBitmap();
    self.postMessage(bitmap, { transfer: [bitmap] });
  } catch {
    self.postMessage(null);
  }
};
