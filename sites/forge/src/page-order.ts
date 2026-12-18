import {largeLimits} from "./regional-budget.js";
import {layerLabel, rowLayer} from "./stream-layers.js";
import type {Row} from "./spatial-pages.js";
import type {Pin} from "./release-codec.js";

// Inserting a tree at the beginning of a recipe must not change the bytes
// of an untouched forest. Number each array locally per cell and layer.
// A run in the signed scene is [original first index, length]. Stable IDs
// on terrain strokes and the model slot/copy address need no remapping.
const limits={
  plants:largeLimits.trees+largeLimits.grass, marks:512, effects:largeLimits.loops,
  blocks:largeLimits.blocks, decals:48, lights:largeLimits.lights
};
type Key=keyof typeof limits;
export type Order=Map<string,number[]>;
function group(key:string,cell:string,layer:string){return key+"/"+cell+"/"+layer;}
function invalid():never{throw Error("Invalid regional order.");}

export function encodeOrder(pages:{cell:string;rows:Row[]}[],budget:number){
  const runs:Record<string,number[]>={};
  for(const {rows,cell} of pages)for(const row of rows){
    const [key,id]=row;
    if(!Object.hasOwn(limits,key))continue;
    const range=runs[group(key,cell,rowLayer(row))]??=[];
    const last=range.length-1;
    if(last>=1 && range[last-1]+range[last]===id)range[last]++;
    else range.push(id,1);
  }
  // An interleaved map close to the release limit keeps absolute indices.
  if(!Object.keys(runs).length||JSON.stringify(runs).length>Math.min(budget,65536))return;
  const next=new Map<string,number>();
  for(const {rows,cell} of pages)for(const row of rows){
    if(!Object.hasOwn(limits,row[0]))continue;
    const scope=group(row[0],cell,rowLayer(row));
    row[1]=next.get(scope)??0;
    next.set(scope,row[1]+1);
  }
  return runs;
}

export function decodeOrder(input:unknown):Order{
  if(!input || typeof input!=="object" || Array.isArray(input) ||
    JSON.stringify(input).length>65536 || !Object.keys(input).length)invalid();
  const order:Order=new Map(),counts=new Map<string,Set<number>>();
  for(const [scope,ranges] of Object.entries(input)){
    const [key,cell,layer]=scope.split("/");
    if(!Object.hasOwn(limits,key)||!/^[0-4],[0-4]$/.test(cell)||!layer ||
      !layerLabel(layer).layer||scope!==group(key,cell,layer)||
      !Array.isArray(ranges)||!ranges.length||ranges.length%2)invalid();
    const seen=counts.get(key)??new Set<number>();
    const indices:number[]=[];
    for(let i=0;i<ranges.length;i+=2){
      const start=ranges[i],length=ranges[i+1];
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(length)||start<0||length<1||
        start+length>limits[key as Key]||start<=(indices.at(-1)??-1))invalid();
      for(let j=start;j<start+length;j++){
        if(seen.has(j))invalid();
        seen.add(j);
        indices.push(j);
      }
    }
    counts.set(key,seen);
    order.set(scope,indices);
  }
  for(const seen of counts.values())for(const i of seen)if(i>=seen.size)invalid();
  return order;
}

// This operates once, on freshly decoded rows. Restored rows retain the
// original indices during eviction, rendering, hit testing and full replay.
export function restoreOrder(order:Order|undefined,pin:Pin,rows:Row[]){
  if(!order)return rows;
  if(!Array.isArray(rows))invalid();
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==3||typeof row[0]!=="string")invalid();
    if(!Object.hasOwn(limits,row[0]))continue;
    const list=order.get(group(row[0],pin.region!.cell,rowLayer(row)));
    if(!list||!Number.isSafeInteger(row[1])||row[1]<0||row[1]>=list.length)invalid();
    row[1]=list[row[1]];
  }
  return rows;
}

export function checkOrder(order:Order,lists:Map<string,Map<number,unknown>>){
  const counts=new Map<string,number>();
  for(const [scope,list] of order){
    const key=scope.split("/")[0];
    counts.set(key,(counts.get(key)??0)+list.length);
  }
  for(const [key,n] of counts)if(lists.get(key)?.size!==n)invalid();
}
