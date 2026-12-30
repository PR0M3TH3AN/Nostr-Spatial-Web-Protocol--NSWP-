import { onTallMaps } from "./heights.js";
import { decodeOrder, checkOrder, type Order } from "./page-order.js";
import { maxLeaves } from "./manifest-tree.js";
import { rowLayer, streamOrder, type StreamLayer } from "./stream-layers.js";
import type { Decal } from "./decal-data.js";
import {largeLimits} from "./regional-budget.js";
import { checked, checkBudget, countWork, READ_BUDGET, strokeWork, SCULPT_BUDGET } from "./library.js";
import type { Bounds, Pin } from "./release-codec.js";
import { nextStrokeId } from "./voxel/basins.js";
import { strokeBox } from "./voxel/field.js";
import { toPlan } from "./voxel/frame.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Studio, Mark, Block, Lamp, Plant } from "./voxel/studio.js";
import { isHex64 } from "@nswp/core";
import { readVersions } from "./studio-limits.js";
import { readDraft, type Model } from "./studio-model.js";
import { assetId, modelTriangles, readAssets, type Asset, type Pose } from "./studio-assets.js";
import { decorative, type Site } from "./fx-data.js";

// Preserve gesture order across files. No per-cell copies or clipping at borders.
// Keep connected architecture and references used by simulation in the base.
export type Row = ["edits",number,Stroke] | ["plants",number,Plant] | ["marks",number,Mark]
  | ["blocks",number,Block] | ["lights",number,Lamp] | ["models",number,Asset]
  | ["poses",number,Pose] | ["effects",number,Site] | ["decals",number,Decal];
// A model version is authenticated once, regardless of the number of pages
// using it. The original model slot and copy order survive partial reads.
type Definition = Omit<Asset,"poses"> & {slot:number; count:number};
type Reference = Omit<Definition,"model"> & {triangles:number};
const stride=64; // Up to 64 copies per model version.
export type Scene = {order?:Order; base:Recipe; next:number; work?:number; columnWork?:true; surfaceWork?:true; stripWork?:true; assets?:(Definition|Reference)[]; layered?:true; emitterCount?:number; decalCount?:number};
const keys=["edits","marks","plants","blocks","lights","models","poses","effects","decals"] as const;
const invalid=()=>{throw Error("Invalid spatial page.")};
const blank=():Bounds=>[Infinity,Infinity,-Infinity,-Infinity];
function extend(b:Bounds,x:number,z:number,r:number){
  b[0]=Math.min(b[0],Math.floor(x-r)); b[1]=Math.min(b[1],Math.floor(z-r));
  b[2]=Math.max(b[2],Math.ceil(x+r)); b[3]=Math.max(b[3],Math.ceil(z+r));
}
export function footprint(rows:Row[]){
  const box=blank();
  for(const [key,,v] of rows){
    switch(key){
      case "edits":{
        const [a,,b,c,,d]=strokeBox(v);
        // District gestures may keep a neighbouring endpoint outside
        // this map. Limit only the signed search box, never the gesture.
        extend(box,Math.max(-1400000,a),Math.max(-1400000,b),0);
        extend(box,Math.min(1400000,c),Math.min(1400000,d),0);break;
      }
      case "marks":
        for(const [x,z] of v.points)extend(box,x,z,v.radius+8000);
        for(const e of v.falls?.edits??[])if(e.x!==undefined)extend(box,e.x,e.z!,4000);
        break;
      case "blocks":
        for(const [a,b] of v.sketch?.points??[[0,0],[0,v.d],[v.w,v.d],[v.w,0]]){
          const {x,z}=toPlan(v.frame,v.x+a,v.z+b);
          extend(box,x,z,4000+(v.sketch?.width??0)+(v.blend??0));
        }
        break;
      case "plants": extend(box,v.x,v.z,4000);break;
      case "lights": extend(box,v.x,v.z,v.range);break;
      case "poses": extend(box,v.x,v.z,Math.ceil(16000*v.scale/100));break;
      case "decals": extend(box,v.x,v.z,v.size);break;
      case "effects": extend(box,v.x,v.z,Math.max(v.w,v.d)+8000);break;
      case "models":
        for(const p of v.poses)extend(box,p.x,p.z,Math.ceil(16000*p.scale/100));
        break;
    }
  }
  return box;
}
function owner(row:Row,half:number){
  const [a,b,c,d]=footprint([row]);
  // Each macrocell groups four neighbouring fine cells on a 640 m map.
  const cell=(x:number)=>Math.max(0,Math.min(4,Math.floor((x+half)/(half*2/5))));
  return cell((a+c)/2)+","+cell((b+d)/2);
}
export function partition(r:Recipe){
  const s=r.studio;
  const rows:Row[]=[], assets:Definition[]=[];
  // Broad height profiles are inexpensive at coarse spacing. Keep their real
  // silhouette on the horizon and interleave them by ID during refinement.
  let silhouettes=0;
  // One coarse stroke says that the map is a tall one (landscapeBounds). On a page of its own it left a base from -8 to 24 m, where
  // nothing that stands higher could be read.
  const tall=r.edits.find(e=>e.profile?.pitchMm);
  const edits=r.edits.filter(e=>{
    if(e===tall)return true;
    if(e.profile && e.radiusMm>=16000)return true;
    // Cap extra ridges so a dense sculpting history stays streamable.
    if(r.boundsMm[3]===320000 && e.profile && e.radiusMm>=8000 &&
        e.pointsMm.length<=4 && silhouettes<128){
      silhouettes++;
      return true;
    }
    rows.push(["edits",e.id,e]);return false;
  });
  let studio:Studio|undefined;
  if(s){
    studio={...s,lights:[]};
    s.plants?.forEach((v,i)=>rows.push(["plants",i,v]));
    s.marks?.forEach((v,i)=>rows.push(["marks",i,v]));
    s.lights.forEach((v,i)=>rows.push(["lights",i,v]));
    s.decals?.forEach((v,i)=>rows.push(["decals",i,v]));
    delete studio.decals;
    delete studio.plants; delete studio.marks;
    if(!s.joints?.length){
      s.blocks.forEach((v,i)=>rows.push(["blocks",i,v]));
      studio.blocks=[];
    }
    // Any linked copy requires stable indices for the entire version.
    const pinned=s.models?.filter(({hash,model,poses},slot)=>{
      if(poses.some(p=>p.track) || s.effects?.some(e=>e.studioBody?.hash===hash || e.studioFace?.hash===hash))return true;
      assets.push({hash,model,slot,count:poses.length});
      poses.forEach((pose,i)=>rows.push(["poses",slot*stride+i,pose]));
      return false;
    });
    if(pinned?.length)studio.models=pinned;
    else delete studio.models;
    if(s.effects?.every(e=>decorative(s,e))){
      s.effects.forEach((v,i)=>rows.push(["effects",i,v]));
      delete studio.effects;
    }
  }
  const base={...r,edits,...(studio?{studio}:{})};
  // Keep existing manifests byte-compatible when the old reservation fits.
  const work=countWork(r);
  const columns=r.edits.reduce((sum,s)=>sum+strokeWork(r,s,"columns"),0);
  const volume=r.edits.reduce((sum,s)=>sum+strokeWork(r,s,"volume"),0);
  const scene:Omit<Scene,"assets"> & {assets?:Definition[]}={base,next:nextStrokeId(r),...(volume<=SCULPT_BUDGET?{work:volume}:columns<=SCULPT_BUDGET?{work:columns,columnWork:true}:work<=SCULPT_BUDGET?{work,surfaceWork:true}:{work:checkBudget(r,"strip",READ_BUDGET),stripWork:true}),...(assets.length?{assets}:{}),
    ...(s?.decals?.length?{decalCount:s.decals.length}:{}),
    ...(s?.effects?.length && !studio?.effects?{emitterCount:s.effects.length}:{})};
  const buckets=new Map<string,Row[]>();
  for(const row of rows){
    const cell=owner(row,r.boundsMm[3]);
    if(!buckets.has(cell))buckets.set(cell,[]);
    buckets.get(cell)!.push(row);
  }
  type Page={cell:string;part:number;layer?:StreamLayer;rows:Row[]};
  const pages:Page[]=[];
  const encoder=new TextEncoder();
  const target=r.boundsMm[3]===320000?32768:262144;
  function pack(rows:Row[],cell:string,part:number,layer?:StreamLayer){
    let size=2,batch:Row[]=[];
    for(const row of rows){
      const n=encoder.encode(JSON.stringify(row)).length+1;
      if(n+2>262144)throw Error("One object exceeds a streaming page.");
      if(batch.length && size+n>target){pages.push({cell,part:part++,layer,rows:batch});batch=[];size=2;}
      batch.push(row);size+=n;
    }
    pages.push({cell,part,layer,rows:batch});
    return part+1;
  }
  const cells=[...buckets.keys()].sort();
  for(const cell of cells){
    const layers=new Map<StreamLayer,Row[]>();
    for(const row of buckets.get(cell)!){
      const layer=rowLayer(row);
      if(!layers.has(layer))layers.set(layer,[]);
      layers.get(layer)!.push(row);
    }
    // Keep v3/v4 contiguous part numbering. A modified row only changes
    // its own layer's bytes. Directory order doesn't enter the leaf hash.
    let part=0;
    for(const layer of [...layers.keys()].sort())part=pack(layers.get(layer)!,cell,part,layer);
  }
  // On a dense map combine optional layers first, never different cells.
  // Mixed pages use the full radius. Keep stable page hashes for other
  // layers and preserve contiguous part numbering for earlier readers.
  for(let order=3;order>=0 && pages.length>maxLeaves;order--){
    const previous=pages.splice(0);
    for(const cell of cells){
      const group=previous.filter(p=>p.cell===cell);
      const keep=group.filter(p=>p.layer && streamOrder(p.layer)<order);
      keep.forEach((p,part)=>pages.push({...p,part}));
      const merged=group.filter(p=>!keep.includes(p));
      if(merged.length===1)pages.push({...merged[0],part:keep.length});
      else if(merged.length)pack(merged.flatMap(p=>p.rows),cell,keep.length);
    }
  }
  return {scene,pages};
}
// The signed scene names each reusable Studio definition once. A missing
// (or corrupt) definition blocks only the region that needs a copy.
export function detachModels(scene:Omit<Scene,"assets"> & {assets?:Definition[]}){
  const assets=scene.assets?.map(({model,...entry})=>({...entry,triangles:modelTriangles(model)}));
  return {...scene,layered:true as const,assets};
}
export function readDefinition(a:Reference,value:unknown) {
  const model=readDraft(JSON.stringify(value),true).model;
  if(assetId(model)!==a.hash||modelTriangles(model)!==a.triangles)invalid();
  return model;
}
export function forPoses(scene:Scene,pages:Map<Pin,Row[]>){
  const needed=new Set<number>();
  for(const rows of pages.values()){
    if(!Array.isArray(rows))invalid();
    for(const row of rows)if(row?.[0]==="poses")needed.add(Math.floor(row[1]/stride));
  }
  return (scene.assets??[]).flatMap((a,i)=>needed.has(a.slot)&&"triangles" in a ? [{entry:a,i}]:[]);
}
export function readScene(value:unknown,seed:number,versions?:number):Scene {
  const s=value as Scene,base=checked(s.base);
  if(base.seed!==seed||base.boundsMm[3]<160000||!Number.isSafeInteger(s.next)||s.next<nextStrokeId(base))invalid();
  if(s.surfaceWork!==undefined && (s.surfaceWork!==true || s.columnWork!==undefined || s.work===undefined))invalid();
  if(s.columnWork!==undefined && (s.columnWork!==true || s.work===undefined))invalid();
  if(s.stripWork!==undefined && (s.stripWork!==true || s.surfaceWork!==undefined || s.columnWork!==undefined || s.work===undefined))invalid();
  const most=s.stripWork?READ_BUDGET:SCULPT_BUDGET;
  if(s.work!==undefined&&(!Number.isSafeInteger(s.work)||s.work>most||s.work<checkBudget(base,s.stripWork?"strip":s.surfaceWork?"surface":s.columnWork?"columns":"volume",most)))invalid();
  const scene:Scene={base,next:s.next,work:s.work};
  if(s.surfaceWork)scene.surfaceWork=true;
  if(s.columnWork)scene.columnWork=true;
  if(s.stripWork)scene.stripWork=true;
  if(versions!==undefined){
    if(s.layered!==true||versions!==(s.assets?.length??0)||s.work===undefined)invalid();
    scene.layered=true;
  }else if(s.layered!==undefined)invalid();
  if(s.order!==undefined){
    if(!scene.layered)invalid();
    scene.order=decodeOrder(s.order);
  }
  if(s.decalCount!==undefined){
    if(!scene.layered||!base.studio||base.studio.decals||!Number.isSafeInteger(s.decalCount)||s.decalCount<1||s.decalCount>48)invalid();
    scene.decalCount=s.decalCount;
  }
  if(s.emitterCount!==undefined){
    if(!base.studio||base.studio.effects||!Number.isSafeInteger(s.emitterCount)||s.emitterCount<1||s.emitterCount>(base.boundsMm[3]===320000?largeLimits.loops:24))invalid();
    scene.emitterCount=s.emitterCount;
  }
  if(s.assets===undefined)return scene;
  const pinned=base.studio?.models??[];
  if(!base.studio||!Array.isArray(s.assets)||!s.assets.length||s.assets.length+pinned.length>readVersions)invalid();
  if(scene.layered){
    // Reserve *all* copies, including absent ones, before opening a subset.
    // Recompute each triangle count against its hash-pinned model on load.
    const seen=new Set(pinned.map(a=>a.hash));
    let last=-1, copies=pinned.reduce((n,a)=>n+a.poses.length,0);
    let cost=pinned.reduce((n,a)=>n+a.poses.length*modelTriangles(a.model),0);
    const assets=(s.assets as Reference[]).map(({slot,count,hash,triangles})=>{
      if(!isHex64(hash)||seen.has(hash)||!Number.isSafeInteger(slot)||slot<=last||
        slot>=s.assets!.length+pinned.length||!Number.isSafeInteger(count)||count<1||count>stride||
        !Number.isSafeInteger(triangles)||triangles<1||(cost+=triangles*count)>160000||
        (copies+=count)>(base.boundsMm[3]===320000?largeLimits.objects:64))invalid();
      seen.add(hash);
      last=slot;
      return {slot,count,hash,triangles};
    });
    return {...scene,assets};
  }
  // Check aggregate triangle/pose limits before accepting any subset. The
  // count-only stand-ins never enter a recipe. Real poses are checked below.
  const origin:Pose={x:0,y:0,z:0,scale:100,yaw:0};
  let last=-1;
  const catalog=(s.assets as Definition[]).map(({slot,count,hash,model})=>{
    if(!Number.isSafeInteger(slot)||slot<=last||slot>=s.assets!.length+pinned.length||
      !Number.isSafeInteger(count)||count<1||count>stride)invalid();
    last=slot;
    return {hash,model,poses:Array<Pose>(count).fill(origin)};
  });
  const checkedModels=readAssets([...catalog,...pinned],base.boundsMm[3],true,onTallMaps);
  const assets=s.assets.map(({slot,count},i)=>({slot,count,hash:checkedModels[i].hash,model:checkedModels[i].model}));
  return {...scene,assets};
}
export function compose(scene:Scene,pages:Map<Pin,Row[]>,complete=false,definitions?:Map<string,Model>){
  const {base,next}=scene;
  const studio=base.studio && {...base.studio};
  const edits=base.edits.slice();
  const ordered=new Map<string,Map<number,unknown>>();
  const poses=new Map<number,Pose>();
  for(const [p,rows] of pages){
    const g=p.region!;
    if(!Array.isArray(rows)||!rows.length)invalid();
    let count=0;
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==3)invalid();
      const [key,i,v]=row;
      if((g.layer!==undefined && g.layer!==rowLayer(row))||!keys.includes(key)||!Number.isSafeInteger(i)||i<0||!v)invalid();
      if(key==="edits"){
        if(v.id!==i||i>=next)invalid();
        edits.push(v);count++;
      }else if(key==="poses"){
        const asset=scene.assets?.find(a=>a.slot===Math.floor(i/stride));
        if(!asset || i%stride>=asset.count || poses.has(i) || v.track!==undefined)invalid();
        poses.set(i,v);
      }else{
        // Accept older whole-model pages only without a pose catalog.
        if((key==="decals" && i>=(scene.decalCount??0)) || (key==="models" && (scene.assets||v.poses.some(p=>p.track))) ||
          (key==="effects" && (!studio||i>=(scene.emitterCount??0)||!decorative(studio,v))))invalid();
        if(!studio||studio[key]?.length||i>=(key==="plants"&&base.boundsMm[3]===320000?largeLimits.trees+largeLimits.grass:20000))invalid();
        if(!ordered.has(key))ordered.set(key,new Map());
        const entries=ordered.get(key)!;
        if(entries.has(i))invalid();
        entries.set(i,v);
      }
    }
    if(count!==g.count)invalid();
  }
  if(complete && scene.order)checkOrder(scene.order,ordered);
  if(complete && (ordered.get("effects")?.size!==scene.emitterCount || ordered.get("decals")?.size!==scene.decalCount))invalid();
  for(const [key,entries] of ordered){
    const list=[...entries].sort(([a],[b])=>a-b);
    if(complete&&list.some(([i],j)=>i!==j))invalid();
    Object.assign(studio!,{[key]:list.map(([,v])=>v)});
  }
  if(scene.assets){
    const pinned=base.studio?.models??[],models:Asset[]=[];
    let k=0;
    for(let slot=0;slot<scene.assets.length+pinned.length;slot++){
      const asset=scene.assets.find(a=>a.slot===slot);
      if(!asset){models.push(pinned[k++]);continue;}
      const copies:Pose[]=[];
      for(let i=0;i<asset.count;i++){
        const pose=poses.get(slot*stride+i);
        if(pose)copies.push(pose);
        else if(complete)invalid();
      }
      if(copies.length){
        const model="model" in asset ? asset.model : definitions?.get(asset.hash);
        if(!model)throw Error("Missing Studio definition.");
        models.push({hash:asset.hash,model,poses:copies});
      }
    }
    if(models.length)studio!.models=models;
  }
  const recipe=checked({...base,edits:edits.sort((a,b)=>a.id-b.id),...(studio?{studio}:{})});
  const work=scene.stripWork?checkBudget(recipe,"strip",READ_BUDGET):checkBudget(recipe,scene.surfaceWork || scene.work===undefined ? "surface":scene.columnWork?"columns":"volume");
  if(scene.work!==undefined&&(work>scene.work || (complete&&work!==scene.work)))invalid();
  if(nextStrokeId(recipe)>next || (complete&&nextStrokeId(recipe)!==next))invalid();
  for(const [p,rows] of pages){
    const g=p.region!;
    if(rows.some(row=>owner(row,base.boundsMm[3])!==g.cell)||
      String(footprint(rows))!==String(g.bounds))invalid();
  }
  return recipe;
}

// Median splits bound traversal even when long paths span several quadrants.
// Only descriptors obtained from verified directories are indexed.
export function pageTree(pins:Pin[]):(box:Bounds)=>Pin[]{
  const build=(list:Pin[]):((b:Bounds,out:Pin[])=>void)=>{
    const bounds=blank();
    for(const pin of list){
      const [x,z,u,v]=pin.region!.bounds;
      extend(bounds,x,z,0);extend(bounds,u,v,0);
    }
    const axis=bounds[2]-bounds[0]>=bounds[3]-bounds[1]?0:1;
    const center=(p:Pin)=>p.region!.bounds[axis]+p.region!.bounds[axis+2];
    const mid=list.length>>1;
    if(mid)list.sort((a,b)=>center(a)-center(b));
    const left=mid&&build(list.slice(0,mid)), right=mid&&build(list.slice(mid));
    return (b,out)=>{
      if(b[2]<bounds[0]||b[3]<bounds[1]||bounds[2]<b[0]||bounds[3]<b[1])return;
      if(left&&right){left(b,out);right(b,out);}
      else if(list.length)out.push(list[0]);
    };
  };
  const query=build(pins.slice());
  return box=>{const out:Pin[]=[];query(box,out);return out;};
}
