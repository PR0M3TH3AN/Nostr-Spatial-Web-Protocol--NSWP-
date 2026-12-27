import { captureLayers, reviewGround, type Ground, type HeightChoice, type LayerName, type LayerView, type Review } from "./layers-ground.js";
import { layersBuild, protect } from "./layers-seeds.js";
import type { Recipe } from "./voxel/recipe.js";

export type GroundJob = {
  layers: 1;
  source: Recipe | LayerView;
  ground: Ground;
  choices: Map<string,HeightChoice>;
  locked: Set<LayerName>;
};
export type GroundResult = { before:LayerView; preview:Review };

export function checkGround(job: GroundJob): GroundResult {
  if (!layersBuild || job.layers !== 1) throw Error("Layers are unavailable in this build.");
  const before = "world" in job.source ? job.source : captureLayers(job.source,{protect});
  return {before, preview:reviewGround(before,job.ground,job.choices,job.locked)};
}

if (typeof self!=="undefined" && typeof document==="undefined") {
  self.onmessage = ({data}: MessageEvent<GroundJob>)=>{
    try {
      const result=checkGround(data);
      // This worker has finished with its own copies. A repeated answer
      // may share the same original rows and shade map with its preview.
      const buffers=new Set<ArrayBuffer>();
      for (const view of [result.before,result.preview.view]) {
        for (const array of [view.soil,view.originalRows,view.roots?.rows,view.roots?.wood?.data]) {
          if (array?.buffer instanceof ArrayBuffer) buffers.add(array.buffer);
        }
      }
      self.postMessage(result,{transfer:[...buffers]});
    } catch (e) { self.postMessage({error:(e as Error).message}); }
  };
}
