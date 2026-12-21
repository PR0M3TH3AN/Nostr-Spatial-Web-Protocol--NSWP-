import type {Site} from "./fx-data.js";
import type {Studio} from "./voxel/studio.js";
import type {Scene} from "./spatial-pages.js";
import type {Pin} from "./release-codec.js";

// These systems cross cell boundaries by index, signals or actor identity.
// Keep separate content hashes but install all together before first spawn.
// Only authored data goes here. No live simulation or player state.
export const systems=["audio","gameplay","movers","npc","physics","ropes","triggers"] as const;
export type System=typeof systems[number];
const globals={
  sounds:"audio", rules:"gameplay", inputs:"gameplay", game:"gameplay",
  dive:"gameplay", ranger:"npc",
} as const;
type Setting=keyof typeof globals;
const lists=["effects","signs","zones"] as const;
type Key=typeof lists[number];
type Row=[Setting|Key,number,number,unknown];
type Pack={system:System;rows:Row[]};
function group(e:Site):System{
  switch(e.kind){
    case "Sound":return "audio";
    case "Crate":return "physics";
    case "Cable":return "ropes";
    case "Valve":return "triggers";
    case "Gate":case "Lift":return "movers";
    default:return e.track?"movers":"gameplay";
  }
}
export function detachSystems(scene:Scene){
  const original=scene.base.studio;
  if(!original)return {scene,packs:[] as Pack[]};
  const studio={...original};
  const rows=new Map<System,Row[]>();
  const half=scene.base.boundsMm[3];
  const column=(p:number)=>Math.max(0,Math.min(4,Math.floor((p+half)/(half*2/5))));
  function add(name:System,key:Setting|Key,i:number,value:unknown,anchor?:{x:number;z:number}){
    const cell=anchor?column(anchor.x)+5*column(anchor.z):-1;
    if(!rows.has(name))rows.set(name,[]);
    rows.get(name)!.push([key,cell,i,value]);
  }
  for(const key of Object.keys(globals) as Setting[]){
    const value=studio[key];
    if(value===undefined)continue;
    const station=key==="ranger"?studio.ranger?.actor?.station:undefined;
    add(globals[key],key,0,value,station?studio.signs?.find(p=>p.id===station):undefined);
    delete studio[key];
  }
  studio.signs?.forEach((v,i)=>add(v.action==="none"?"gameplay":"triggers","signs",i,v,v));
  studio.zones?.forEach((v,i)=>add(v.kind==="sound"?"audio":"triggers","zones",i,v,v));
  studio.effects?.forEach((v,i)=>add(group(v),"effects",i,v,v));
  for(const key of lists)delete studio[key];
  const packs=systems.flatMap(system=>rows.has(system)?[{system,rows:rows.get(system)!.sort((a,b)=>a[1]-b[1])}]:[]);
  return {scene:{...scene,base:{...scene.base,studio},...(packs.length?{systems:packs.map(p=>p.system)}:{})},packs};
}
function invalid():never{throw Error("Invalid Forge resident system.");}
// Join original array order before passing through checked(). In particular,
// a cable's pin and a paint support are 1-based positions in the *same*
// effects array as a crate, even when the files came from different hosts.
export function restoreSystems(value:unknown,parts:Pin[],payloads:unknown[]){
  const raw=value as Scene & {systems?:System[]};
  if(!parts.length){
    if(raw.systems!==undefined)invalid();
    return raw;
  }
  if(!raw.base.studio||!Array.isArray(raw.systems)||raw.systems.length!==parts.length)invalid();
  const studio={...raw.base.studio};
  const indexed=new Map<Key,Map<number,unknown>>();
  for(const [j,p] of parts.entries()){
    const data=payloads[j] as Pack;
    if(!p.system || raw.systems[j]!==p.system || data.system!==p.system ||
      !Array.isArray(data.rows)||!data.rows.length||data.rows.length>96)invalid();
    for(const row of data.rows){
      if(!Array.isArray(row)||row.length!==4)invalid();
      const [key,,i,item]=row;
      if(!item||typeof key!=="string"||!Number.isSafeInteger(i)||i<0||i>=96)invalid();
      if(Object.hasOwn(globals,key)){
        if(i!==0||studio[key]!==undefined)invalid();
        Object.assign(studio,{[key]:item});
      }else{
        const field=key as Key;
        if(!lists.includes(field)||studio[field]!==undefined)invalid();
        if(!indexed.has(field))indexed.set(field,new Map());
        const list=indexed.get(field)!;
        if(list.has(i))invalid();
        list.set(i,item);
      }
    }
  }
  for(const [key,items] of indexed){
    const ordered=Array.from({length:items.size},(_,i)=>items.get(i)??invalid());
    Object.assign(studio,{[key]:ordered});
  }
  return {...raw,base:{...raw.base,studio}};
}
// Reject relabelled, shifted, noncanonical or missing rows. Reconstruct the
// packs from validated settings, including their owning cells and indices.
export function checkSystems(scene:Scene,payloads:unknown[]){
  if(JSON.stringify(detachSystems(scene).packs)!==JSON.stringify(payloads))invalid();
}
