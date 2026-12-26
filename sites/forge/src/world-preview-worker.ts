import { model } from "./landscape-model.js";
import type { ModelRequest, ModelReply } from "./new-world-view.js";
import { landscapeWorld } from "./landscape-world.js";
import { sketchGrid, type Sketch } from "./elevation-draft.js";
import { FORMAT, type Recipe } from "./voxel/recipe.js";
import { device } from "./device.js";
import { sharing, stateOf, type State } from "./drafts.js";
import { followLandscape } from "./landscape-follow.js";
import { MAX_BYTES, verify, type Revision } from "./library.js";
import { generateLandscape } from "./landscape-generation.js";
import { newLandscape } from "./new-landscape.js";
import { reliefPreview } from "./landscape-preview.js";
import { worldPreview } from "./world-preview.js";

let last: {key:string;recipe:Recipe}|undefined;
function render(request:ModelRequest):ModelReply {
  const {settings,turn,tilt,quality}=request;
  const [seed,side,kind,relief,roughness,options]=settings;
  if(quality==="tile" || quality==="draft"){
    const r=landscapeWorld(seed,side,kind,relief,roughness);
    if(r.terrain.map && options?.curve)r.terrain.map.curve=options.curve;
    if(r.studio && options?.sea!==undefined)r.studio.sea=options.sea??undefined;
    return {frame:model(r,turn,tilt,quality==="tile"?280:360,quality==="tile"?48:32)};
  }
  const key=JSON.stringify(settings);
  if(last?.key!==key)last={key,recipe:newLandscape(...settings)};
  return {recipe:last.recipe,frame:model(last.recipe,turn,tilt,840,128)};
}

// The thumbnail is optional. Never run a world, load dependencies or let a
// malformed local revision interfere with opening the saved-world list.
self.onmessage = async ({ data }: MessageEvent<{model:ModelRequest}|{sketch:Sketch}|{drafts:{prefix:string;roots:string[];texts:Record<string,string>}}|{follow:{before:Recipe;after:Recipe}}|{info:Revision; text:string}|{landscape:Parameters<typeof generateLandscape>}|{generate:Parameters<typeof generateLandscape>}>) => {
  try {
    if ("model" in data) {
      const reply=render(data.model);
      self.postMessage(reply,{transfer:[reply.frame!.pixels.buffer]});
      return;
    }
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
  } catch (error) {// Only the new-world caller displays generation errors.
    self.postMessage("model" in data && error instanceof Error ? {error:error.message} : null);
  }
};
