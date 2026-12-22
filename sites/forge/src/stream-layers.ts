import { isLow } from "./flora.js";
import type { Row } from "./spatial-pages.js";

// Millimetres trimmed from the adaptive terrain ring. All critical ground
// contributors use the full ring, with the same 24 m eviction hysteresis.
// Keep at least 48 m available even under pressure and on camera turns.
const policy = {
  terrain:      { order: 0, trim: 0 },
  water:        { order: 1, trim: 0 },
  roads:        { order: 1, trim: 0 },
  architecture: { order: 1, trim: 0 },
  vegetation:   { order: 2, trim: 8000 },
  materials:    { order: 2, trim: 0 },
  studio:       { order: 2, trim: 16000 },
  groundcover:  { order: 3, trim: 32000 },
  lights:       { order: 3, trim: 32000 },
  particles:    { order: 3, trim: 32000 },
  decals:       { order: 3, trim: 32000 },
} as const;
export type StreamLayer = keyof typeof policy;

export function rowLayer([key,,v]:Row):StreamLayer {
  switch(key){
    case "edits": return "terrain";
    case "blocks": return "architecture";
    case "lights": return "lights";
    case "poses":
    case "models": return "studio";
    case "effects": return "particles";
    case "decals": return "decals";
    case "plants": return isLow(v.kind) ? "groundcover":"vegetation";
    case "marks":
      switch(v.kind){
        case "river": case "pond": case "drain": return "water";
        case "road": case "unroad": return "roads";
        case "forest": case "grow": case "shrink": case "clear": return "vegetation";
        default: return "materials";
      }
  }
}

// Legacy pages may contain several kinds of row and always travel together.
export function layerLabel(layer:unknown) {
  if(layer===undefined)return {};
  if(typeof layer!=="string"||!Object.hasOwn(policy,layer))throw Error("Unknown streaming layer.");
  return {layer:layer as StreamLayer};
}
export function streamOrder(layer?:StreamLayer) {
  return layer ? policy[layer].order : 0;
}
export function layerReach(reach:number, layer?:StreamLayer) {
  return layer ? Math.max(48000,reach-policy[layer].trim) : reach;
}

// Soft decoded KiB for each outer ring. Authenticated aggregate / per-page
// limits remain hard. Never force eviction of a support or a swept neighbour.
const outerKiB: Record<StreamLayer,number>={
  terrain:256,water:96,roads:64,architecture:128,materials:96,
  vegetation:192,groundcover:96,studio:96,lights:24,particles:48,decals:32,
};
export function layerBudget(layer:StreamLayer,reach:number){
  return Math.floor(outerKiB[layer]*1024*reach/80000);
}
export function budgetPages<T extends {decoded:number;region?:{layer?:StreamLayer}}>(
  candidates:T[],reach:number,distance:(p:T)=>number,required:(p:T)=>boolean,
){
  const used=new Map<StreamLayer,number>();
  const included=new Set<T>();
  const outer:T[]=[];
  for(const p of candidates){
    const layer=p.region?.layer;
    // Solid objects, terrain, roads, banks and their material dependencies
    // are never separated. Unknown legacy pages are treated as solid.
    if(!layer || policy[layer].order<=1 || layer==="materials" || distance(p)<=48000 || required(p)){
      included.add(p);
      if(layer)used.set(layer,(used.get(layer)??0)+p.decoded);
    }else outer.push(p);
  }
  for(const p of outer.sort((a,b)=>distance(a)-distance(b))){
    const layer=p.region!.layer!;
    const cost=(used.get(layer)??0)+p.decoded;
    if(cost>layerBudget(layer,reach))continue;
    included.add(p);
    used.set(layer,cost);
  }
  return candidates.filter(p=>included.has(p));
}
