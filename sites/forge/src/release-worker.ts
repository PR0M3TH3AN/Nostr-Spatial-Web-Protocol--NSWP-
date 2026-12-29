import {packChanged, type PackedPage} from "./page-reuse.js";
import { unpackSpatial, decodeTiles, type Pin, assemble, split, type Release } from "./release-codec.js";
import type { Document } from "./library.js";

import {prepareCover,prepareShore,packPlants,type WorkerCover} from "./region-cover.js";
import type {Recipe} from "./voxel/recipe.js";
import type {ShoreGround} from "./voxel/shore-ground.js";
import {tilePlan,type Focus} from "./voxel/residency.js";
import {cutBeds} from "./beds-ahead.js";
import {handed,land,wayAgain,type Body,type LandAsk} from "./landing-job.js";
type Job = {beds:Recipe} | {land:LandAsk;n:number} | {way:Body;n:number} | {terrain:Recipe;focus:Focus} | {cover:Recipe;packPlants?:boolean;shore?:boolean} | {shoreGround:ShoreGround|undefined} | {spatial:true; parts:Pin[]; bodies:Uint8Array[]} | {seed:number; parts:Pin[]; bodies:Uint8Array[]} | { doc: Document; tiled?:boolean; previous?:PackedPage[] } | { release: Release; bodies: Uint8Array[] };
// The ground of the shore is read by other workers and comes once they have it.
let arrived!:(ground?:ShoreGround)=>void;
const ground=new Promise<ShoreGround|undefined>(done=>(arrived=done));
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if("shoreGround" in data)return arrived(data.shoreGround);
    // A builder's changes: this worker stays for the next one (landing.ts), so each answer says what it answers.
    if("land" in data){
      const value=await land(data.land);
      self.postMessage({n:data.n,value},{transfer:handed(value)});
      return;
    }
    if("way" in data)return self.postMessage({n:data.n,value:wayAgain(data.way)});
    if("beds" in data)return self.postMessage({value:cutBeds(data.beds)});
    if("terrain" in data){
      self.postMessage({value:tilePlan(data.terrain,[data.focus])});
      return;
    }
    if("cover" in data){
      const value:WorkerCover=prepareCover(data.cover);
      const shore=data.shore?await ground:undefined;
      if(shore)value.shore=prepareShore(data.cover,value.plan,shore);
      const transfer=value.plan.transferCover();
      if(value.shore){
        const {data,levels,ground,known,hollow,puddles,reach}=value.shore;
        for(const a of [data,levels,ground,known,hollow,puddles,reach?.data,reach?.wet,reach?.high,reach?.lakes?.ids])if(a)transfer.push(a.buffer as ArrayBuffer);
      }
      transfer.push(value.heights.buffer as ArrayBuffer,value.clear.buffer as ArrayBuffer);
      if(data.packPlants && value.plants.length>=512){
        value.packedPlants=packPlants(value.plants);
        transfer.push(value.packedPlants.rows.buffer);
        value.plants=[];
      }
      if(value.canopy)transfer.push(value.canopy.buffer as ArrayBuffer);
      if(value.roots)transfer.push(value.roots.rows.buffer as ArrayBuffer);
      if(value.roots?.wood)transfer.push(value.roots.wood.data.buffer as ArrayBuffer);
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
