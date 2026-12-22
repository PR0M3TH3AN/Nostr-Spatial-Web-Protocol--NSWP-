import { sketchGrid, type Sketch } from "./elevation-draft.js";
import { FORMAT, type Recipe } from "./voxel/recipe.js";
import { device } from "./device.js";
import { sharing, stateOf, type State } from "./drafts.js";
import { followLandscape } from "./landscape-follow.js";
import { MAX_BYTES, verify, type Revision } from "./library.js";
import { generateLandscape } from "./landscape-generation.js";
import { reliefPreview } from "./landscape-preview.js";
import { worldPreview } from "./world-preview.js";

// The thumbnail is optional. Never run a world, load dependencies or let a
// malformed local revision interfere with opening the saved-world list.
self.onmessage = async ({ data }: MessageEvent<{sketch:Sketch}|{drafts:{prefix:string;roots:string[];texts:Record<string,string>}}|{follow:{before:Recipe;after:Recipe}}|{info:Revision; text:string}|{landscape:Parameters<typeof generateLandscape>}|{generate:Parameters<typeof generateLandscape>}>) => {
  try {
    if ("sketch" in data) {
      const grid=sketchGrid(data.sketch);
      self.postMessage(grid,{transfer:[grid.buffer]});
      return;
    }
    if ("drafts" in data) {
      const { prefix, roots, texts } = data.drafts, states: [string, State|null][] = [], share = sharing();
      for (const root of roots) {
        const text = texts[root] ?? await device.body(prefix + root);
        const state = text ? stateOf(root, text, FORMAT) : null;
        states.push([root, state && share(state)]);
      }
      const buffers = new Set(states.flatMap(([, s]) => s ? Object.values(s.lists).flatMap(({ all }) => [all.each.buffer, all.chain.buffer]) : []));
      self.postMessage(states, { transfer: [...buffers] });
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
