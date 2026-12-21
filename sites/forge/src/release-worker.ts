import {packChanged, type PackedPage} from "./page-reuse.js";
import { unpackSpatial, decodeTiles, type Pin, assemble, split, type Release } from "./release-codec.js";
import type { Document } from "./library.js";

import {prepareCover,packPlants,type WorkerCover} from "./region-cover.js";
import type {Recipe} from "./voxel/recipe.js";
import {tilePlan,type Focus} from "./voxel/residency.js";
type Job = {terrain:Recipe;focus:Focus} | {cover:Recipe;packPlants?:boolean} | {spatial:true; parts:Pin[]; bodies:Uint8Array[]} | {seed:number; parts:Pin[]; bodies:Uint8Array[]} | { doc: Document; tiled?:boolean; previous?:PackedPage[] } | { release: Release; bodies: Uint8Array[] };
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if("terrain" in data){
      self.postMessage({value:tilePlan(data.terrain,[data.focus])});
      return;
    }
    if("cover" in data){
      const value:WorkerCover=prepareCover(data.cover);
      const transfer=value.plan.transferCover();
      transfer.push(value.heights.buffer as ArrayBuffer,value.clear.buffer as ArrayBuffer);
      if(data.packPlants && value.plants.length>=512){
        value.packedPlants=packPlants(value.plants);
        transfer.push(value.packedPlants.rows.buffer);
        value.plants=[];
      }
      if(value.canopy)transfer.push(value.canopy.buffer as ArrayBuffer);
      if(value.roots)transfer.push(value.roots.rows.buffer as ArrayBuffer);
      if(value.contacts)transfer.push(value.contacts.data.buffer as ArrayBuffer);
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
    if("doc" in data && data.previous){
      const value=await packChanged(data.previous,pack=>split(data.doc,data.tiled,pack));
      const transfer=new Set<ArrayBuffer>();
      for(const page of value.pages)transfer.add(page.raw.buffer as ArrayBuffer);
      for(const part of value.files)transfer.add(part.body.buffer as ArrayBuffer);
      self.postMessage({value},{transfer:[...transfer]});
      return;
    }
    const value = "doc" in data ? await split(data.doc,data.tiled) : await assemble(data.release, data.bodies);
    self.postMessage({ value }, { transfer: Array.isArray(value) ? value.map((p) => p.body.buffer) : [] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Invalid release." });
  }
};
