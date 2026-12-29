import { readVersions } from "./studio-limits.js";
import { systems } from "./resident-systems.js";
import { layerLabel } from "./stream-layers.js";
import { hintProblem, isHex64 } from "@nswp/core";
import { MAX_BYTES, transform } from "./library.js";
import { canonical, sha256Hex } from "./voxel/canonical.js";
import type { Bounds, Pin, Pending } from "./release-codec.js";

// Root -> directory -> spatial rows. No recursion, URLs outside the approved
// Blossom path, or directory reads while browsing a list of worlds.
export const LAYERED = "forge-release/5";
export const TREE = "forge-release/4";
export const maxLeaves = 128;
const maxChildren = 16, directoryBytes = 16384, totalDirectoryBytes = 131072;
export type Summary = {leaves:number; packed:number; decoded:number};

function fail():never {throw Error("Invalid Forge region directory.");}
function positive(v:number){return Number.isSafeInteger(v) && v>0;}
function zone(cell:string){
  const group=(i:number)=>i<2?0:i===2?1:2;
  return group(+cell[0])+","+group(+cell[2]);
}
function details(p:Pin, directory:boolean) {
  const g=p?.region;
  if(!g || typeof g.cell!=="string" || !(directory?/^[0-2],[0-2]$/:/^[0-4],[0-4]$/).test(g.cell) ||
    !Number.isSafeInteger(g.part) || g.part<0 || g.part>=maxLeaves ||
    !Number.isSafeInteger(g.count) || g.count<0 || g.count>8192 ||
    !Array.isArray(g.bounds) || g.bounds.length!==4 ||
    !g.bounds.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=1400000) ||
    g.bounds[0]>g.bounds[2] || g.bounds[1]>g.bounds[3])fail();
  if(directory && g.layer!==undefined)fail();
  return {cell:g.cell,part:g.part,count:g.count,bounds:g.bounds,...layerLabel(g.layer)};
}
function file(p:Pin){
  if(!isHex64(p?.hash) || !positive(p.bytes) || !positive(p.decoded) ||
    typeof p.url!=="string" || p.url.length>500 || hintProblem(p.url,p.hash))fail();
  return {hash:p.hash,url:p.url,bytes:p.bytes,decoded:p.decoded};
}

// Validate the sums and maximum expansion before fetching the first file.
// Every child list must later reproduce its authenticated summary exactly.
export function readTree(parts:Pin[],edits:number,layered=false){
  const models=parts.filter(p=>p?.slot==="asset").length;
  const resident=parts.filter(p=>p?.slot==="system").length;
  const horizon=parts.filter(p=>p?.slot==="horizon").length;
  const extras=models+resident+horizon;
  if(horizon>(layered?1:0))fail();
  if(parts.length<(resident&&!models?1:2)+extras || parts.length>17+extras ||
    resident>(layered?systems.length:0)||models>(layered?readVersions:0))fail();
  const head=parts[0];
  if(head?.slot!=="scene" || head.region || head.system!==undefined || head.subtree || head.bytes>MAX_BYTES || head.decoded>MAX_BYTES || head.layered!==(layered?true:undefined))fail();
  const checked:Pin[]=[{slot:"scene",...file(head),...(layered?{layered:true}:{})}];
  const seen=new Set([head.hash]),next=new Map<string,number>();
  let packed=head.bytes,decoded=head.decoded,leaves=0,metadata=0,stored=0;
  for(const p of parts.slice(1,models+1)){
    if(p?.slot!=="asset" || p.region || p.subtree || seen.has(p.hash) ||
      p.decoded>48000 || p.bytes>48000 || (packed+=p.bytes)>MAX_BYTES ||
      (decoded+=p.decoded)>MAX_BYTES)fail();
    seen.add(p.hash);
    checked.push({slot:"asset",...file(p)});
  }
  let last=-1;
  for(const p of parts.slice(models+1,models+resident+1)){
    if(p?.slot!=="system" || !p.system || systems.indexOf(p.system)<=last ||
      p.region || p.subtree || seen.has(p.hash) || p.decoded>262144 ||
      (packed+=p.bytes)>MAX_BYTES || (decoded+=p.decoded)>MAX_BYTES)fail();
    last=systems.indexOf(p.system);
    seen.add(p.hash);
    checked.push({slot:"system",system:p.system,...file(p)});
  }
  if(horizon){
    const p=parts[extras];
    if(p.slot!=="horizon" || p.region || p.subtree || seen.has(p.hash) || p.decoded>32768 ||
      (packed+=p.bytes)>MAX_BYTES || (decoded+=p.decoded)>MAX_BYTES)fail();
    seen.add(p.hash);
    checked.push({slot:"horizon",...file(p)});
  }
  for(const p of parts.slice(extras+1)){
    const region=details(p,true),s=p.subtree;
    if(p.slot!=="branch" || seen.has(p.hash) || !s ||
      region.part!==(next.get(region.cell)??0) || (edits-=region.count)<0 ||
      !positive(s.leaves) || s.leaves>maxChildren || (leaves+=s.leaves)>maxLeaves ||
      !positive(s.packed) || (packed+=s.packed)>MAX_BYTES ||
      !positive(s.decoded) || (decoded+=s.decoded)>MAX_BYTES ||
      p.decoded>directoryBytes || p.bytes>directoryBytes ||
      (metadata+=p.decoded)>totalDirectoryBytes || (stored+=p.bytes)>totalDirectoryBytes)fail();
    seen.add(p.hash);
    next.set(region.cell,region.part+1);
    checked.push({slot:"branch",...file(p),region,subtree:{leaves:s.leaves,packed:s.packed,decoded:s.decoded}});
  }
  return checked;
}
function summary(list:Pin[],cell:string,part:number){
  const bounds:Bounds=[Infinity,Infinity,-Infinity,-Infinity];
  let count=0,packed=0,decoded=0;
  for(const p of list){
    const g=p.region!;
    if(zone(g.cell)!==cell)fail();
    count+=g.count;
    packed+=p.bytes;
    decoded+=p.decoded;
    bounds[0]=Math.min(bounds[0],g.bounds[0]); bounds[1]=Math.min(bounds[1],g.bounds[1]);
    bounds[2]=Math.max(bounds[2],g.bounds[2]); bounds[3]=Math.max(bounds[3],g.bounds[3]);
  }
  return {region:{cell,part,count,bounds},subtree:{leaves:list.length,packed,decoded}};
}

export function readBranch(parent:Pin,raw:unknown):Pin[]{
  if(!Array.isArray(raw)||raw.length!==parent.subtree!.leaves)fail();
  const list:Pin[]=raw.map((p:Pin)=>{
    if(p?.slot!=="tile" || p.subtree!==undefined || p.decoded>262144)fail();
    return {slot:"tile",...file(p),region:details(p,false)};
  });
  const region=parent.region!,subtree=parent.subtree;
  if(canonical(summary(list,region.cell,region.part))!==canonical({region,subtree}))fail();
  return list;
}

// A single tile can have only one owner. Sparse visits may see later parts
// first. Demand contiguous numbering once all directories have been read.
export function checkLeaves(parts:Pin[],tiles:Pin[]){
  const hashes=new Set(parts.map(p=>p.hash));
  const cells=new Map<string,Set<number>>();
  for(const p of tiles){
    const {cell,part}=p.region!;
    const seen=cells.get(cell)??new Set<number>();
    if(hashes.has(p.hash)||seen.has(part))fail();
    hashes.add(p.hash);
    seen.add(part);
    cells.set(cell,seen);
  }
  if(tiles.length===parts.slice(1).reduce((n,p)=>n+(p.subtree?.leaves??0),0)){
    for(const seen of cells.values())if(Math.max(...seen)!==seen.size-1)fail();
  }
}

// Build bottom-up only after the public leaf URLs have been confirmed.
// Fixed spatial groups avoid rebalancing unrelated directories on edit.
export async function branches(pins:Pin[],pack?:(raw:Uint8Array)=>Promise<{body:Uint8Array;hash:string}>):Promise<Pending[]>{
  if(pins[0]?.slot!=="scene" || (!pins[0].layered && pins.length<=9) || pins.some(p=>p.slot==="branch"))return [];
  const leaves=pins.slice(1).filter(p=>p.slot!=="asset" && p.slot!=="system" && p.slot!=="horizon");
  if(!leaves.length && pins.some(p=>p.slot==="system"))return [];
  if(!leaves.length || leaves.length>maxLeaves)fail();
  const groups=new Map<string,Pin[]>();
  for(const p of leaves){
    if(p.slot!=="tile")fail();
    const region=details(p,false),cell=zone(region.cell);
    const group=groups.get(cell)??[];
    group.push({slot:"tile",...file(p),region});
    groups.set(cell,group);
  }
  const pending:Pending[]=[];
  for(const cell of [...groups.keys()].sort()){
    const files=groups.get(cell)!;
    for(let i=0;i<files.length;i+=maxChildren){
      const list=files.slice(i,i+maxChildren);
      const raw=new TextEncoder().encode(canonical(list));
      if(raw.length>directoryBytes)fail();
      const cached=await pack?.(raw);
      const body=cached?.body??await transform(raw,true);
      pending.push({slot:"branch",hash:cached?.hash??await sha256Hex(body),bytes:body.length,decoded:raw.length,body,
        ...summary(list,cell,i/maxChildren)});
    }
  }
  return pending;
}
