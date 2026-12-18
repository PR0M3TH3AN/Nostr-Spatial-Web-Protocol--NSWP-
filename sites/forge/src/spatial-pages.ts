import { checked, checkBudget } from "./library.js";
import type { Bounds, Pin } from "./release-codec.js";
import { nextStrokeId } from "./voxel/basins.js";
import { strokeBox } from "./voxel/field.js";
import { toPlan } from "./voxel/frame.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Studio, Mark, Block, Lamp, Plant } from "./voxel/studio.js";
import { readAssets, type Asset, type Pose } from "./studio-assets.js";
import { preset, type Site } from "./fx-data.js";

// Preserve gesture order across files. No per-cell copies or clipping at borders.
// Keep connected architecture and references used by simulation in the base.
export type Row = ["edits",number,Stroke] | ["plants",number,Plant] | ["marks",number,Mark]
  | ["blocks",number,Block] | ["lights",number,Lamp] | ["models",number,Asset]
  | ["poses",number,Pose] | ["effects",number,Site];
// A model version is authenticated once, regardless of the number of pages
// using it. The original model slot and copy order survive partial reads.
type Definition = Omit<Asset,"poses"> & {slot:number; count:number};
const stride=64; // readAssets permits at most 64 copies across all versions.
export type Scene = {base:Recipe; next:number; work?:number; assets?:Definition[]; emitterCount?:number};
const keys=["edits","marks","plants","blocks","lights","models","poses","effects"] as const;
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
        extend(box,a,b,0);extend(box,c,d,0); break;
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
// Effect indices participate in physics, mask tests, audio and event routing.
// Page only an entirely decorative set that can be safely restarted.
function decorative(studio:Studio,site:Site) {
  if(site.kind!=="Emitter" || site.burst==="Fire" || site.mode!=="Loop" || site.damage ||
    site.track || site.channel || site.cue && site.cue!=="Silent" ||
    studio.rules?.length || studio.models?.some(a=>a.poses.some(p=>p.track)))return false;
  const style=studio.paint?.effects?.recipes?.[site.burst], defaults=preset(site.burst);
  return (style?.stain??defaults.stain)==="None" && (style?.sound??defaults.sound)==="Silent";
}

export function partition(r:Recipe){
  const s=r.studio;
  const rows:Row[]=[], assets:Definition[]=[];
  // Broad height profiles are inexpensive at coarse spacing. Keep their real
  // silhouette on the horizon and interleave them by ID during refinement.
  const edits=r.edits.filter(e=>{
    if(e.profile && e.radiusMm>=16000)return true;
    rows.push(["edits",e.id,e]);return false;
  });
  let studio:Studio|undefined;
  if(s){
    studio={...s,lights:[]};
    s.plants?.forEach((v,i)=>rows.push(["plants",i,v]));
    s.marks?.forEach((v,i)=>rows.push(["marks",i,v]));
    s.lights.forEach((v,i)=>rows.push(["lights",i,v]));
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
  const scene:Scene={base,next:nextStrokeId(r),work:checkBudget(r),...(assets.length?{assets}:{}),
    ...(s?.effects?.length && !studio?.effects?{emitterCount:s.effects.length}:{})};
  const buckets=new Map<string,Row[]>();
  for(const row of rows){
    const cell=owner(row,r.boundsMm[3]);
    if(!buckets.has(cell))buckets.set(cell,[]);
    buckets.get(cell)!.push(row);
  }
  const pages:{cell:string;part:number;rows:Row[]}[]=[];
  const encoder=new TextEncoder();
  for(const cell of [...buckets.keys()].sort()){
    let size=2,part=0,batch:Row[]=[];
    for(const row of buckets.get(cell)!){
      const n=encoder.encode(JSON.stringify(row)).length+1;
      if(n+2>262144)throw Error("One object exceeds a streaming page.");
      if(size+n>262144){pages.push({cell,part:part++,rows:batch});batch=[];size=2;}
      batch.push(row);size+=n;
    }
    pages.push({cell,part,rows:batch});
  }
  return {scene,pages};
}
export function readScene(value:unknown,seed:number):Scene {
  const s=value as Scene,base=checked(s.base);
  if(base.seed!==seed||base.boundsMm[3]<160000||!Number.isSafeInteger(s.next)||s.next<nextStrokeId(base))invalid();
  if(s.work!==undefined&&(!Number.isSafeInteger(s.work)||s.work<checkBudget(base)||s.work>600_000_000))invalid();
  const scene:Scene={base,next:s.next,work:s.work};
  if(s.emitterCount!==undefined){
    if(!base.studio||base.studio.effects||!Number.isSafeInteger(s.emitterCount)||s.emitterCount<1||s.emitterCount>24)invalid();
    scene.emitterCount=s.emitterCount;
  }
  if(s.assets===undefined)return scene;
  const pinned=base.studio?.models??[];
  if(!base.studio||!Array.isArray(s.assets)||!s.assets.length||s.assets.length+pinned.length>8)invalid();
  // Check aggregate triangle/pose limits before accepting any subset. The
  // count-only stand-ins never enter a recipe. Real poses are checked below.
  const origin:Pose={x:0,y:0,z:0,scale:100,yaw:0};
  let last=-1;
  const catalog=s.assets.map(({slot,count,hash,model})=>{
    if(!Number.isSafeInteger(slot)||slot<=last||slot>=s.assets!.length+pinned.length||
      !Number.isSafeInteger(count)||count<1||count>stride)invalid();
    last=slot;
    return {hash,model,poses:Array<Pose>(count).fill(origin)};
  });
  const checkedModels=readAssets([...catalog,...pinned],base.boundsMm[3]);
  const assets=s.assets.map(({slot,count},i)=>({slot,count,hash:checkedModels[i].hash,model:checkedModels[i].model}));
  return {...scene,assets};
}
export function compose(scene:Scene,pages:Map<Pin,Row[]>,complete=false){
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
      if(!keys.includes(key)||!Number.isSafeInteger(i)||i<0||!v)invalid();
      if(key==="edits"){
        if(v.id!==i||i>=next)invalid();
        edits.push(v);count++;
      }else if(key==="poses"){
        const asset=scene.assets?.find(a=>a.slot===Math.floor(i/stride));
        if(!asset || i%stride>=asset.count || poses.has(i) || v.track!==undefined)invalid();
        poses.set(i,v);
      }else{
        // Accept older whole-model pages only without a pose catalog.
        if((key==="models" && (scene.assets||v.poses.some(p=>p.track))) ||
          (key==="effects" && (!studio||i>=(scene.emitterCount??0)||!decorative(studio,v))))invalid();
        if(!studio||studio[key]?.length||i>=20000)invalid();
        if(!ordered.has(key))ordered.set(key,new Map());
        const entries=ordered.get(key)!;
        if(entries.has(i))invalid();
        entries.set(i,v);
      }
    }
    if(count!==g.count)invalid();
  }
  if(complete && ordered.get("effects")?.size!==scene.emitterCount)invalid();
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
      if(copies.length)models.push({hash:asset.hash,model:asset.model,poses:copies});
    }
    if(models.length)studio!.models=models;
  }
  const recipe=checked({...base,edits:edits.sort((a,b)=>a.id-b.id),...(studio?{studio}:{})});
  const work=checkBudget(recipe);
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
// Only authenticated descriptors are indexed. No secondary manifests to trust.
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
