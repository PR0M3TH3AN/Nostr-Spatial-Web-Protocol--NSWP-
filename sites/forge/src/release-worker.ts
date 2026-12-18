import { unpackSpatial, decodeTiles, type Pin, assemble, split, type Release } from "./release-codec.js";
import type { Document } from "./library.js";

import {prepareCover} from "./region-cover.js";
import type {Recipe} from "./voxel/recipe.js";
type Job = {cover:Recipe} | {spatial:true; parts:Pin[]; bodies:Uint8Array[]} | {seed:number; parts:Pin[]; bodies:Uint8Array[]} | { doc: Document; tiled?:boolean } | { release: Release; bodies: Uint8Array[] };
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if("cover" in data){
      const value=prepareCover(data.cover);
      const transfer=value.plan.transferCover();
      transfer.push(value.heights.buffer as ArrayBuffer,value.clear.buffer as ArrayBuffer);
      if(value.water){
        transfer.push(value.water.index.buffer as ArrayBuffer);
        for(const {data} of value.water.attributes)transfer.push(data.buffer as ArrayBuffer);
      }
      if(value.bed)for(const page of value.bed.pages?.values()??[value.bed]){
        for(const a of [page.cut,page.fill,page.banks,page.rim])if(a)transfer.push(a.buffer as ArrayBuffer);
      }
      self.postMessage({value},{transfer});
      return;
    }
    if("spatial" in data){
      self.postMessage({value:await unpackSpatial(data.parts,data.bodies)});
      return;
    }
    if("seed" in data){
      self.postMessage({value:await decodeTiles(data.seed,data.parts,data.bodies)});
      return;
    }
    const value = "doc" in data ? await split(data.doc,data.tiled) : await assemble(data.release, data.bodies);
    self.postMessage({ value }, { transfer: Array.isArray(value) ? value.map((p) => p.body.buffer) : [] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Invalid release." });
  }
};
