import { original } from "./catalog.js";
import { highland } from "./geology.js";
import type { MapSide } from "./map-size.js";
import { landscapes, type LandformMap } from "./voxel/heightmap.js";
import { newRecipe, normalize } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";

export const initialSea=(kind:string)=>["volcano","islands","canyon","moor","valley","fjords"].includes(kind)?4000:undefined;

export const terrainChoices = {flat:"Flat", rolling:"Rolling hills", ...landscapes};
export type TerrainChoice = keyof typeof terrainChoices;

// Keep the original wavelength on resize and when continuing into a new district.
export function landscapeWorld(seed:number, side:MapSide, kind:TerrainChoice, relief=100, roughness=60) {
  const r=newRecipe(seed,side);
  if(kind==="flat" || kind==="rolling") {
    if(kind==="flat")r.terrain.heightMm=0;
    return r;
  }
  const spanMm:LandformMap["spanMm"]=side===640?640000:side===320?320000:64000;
  const heightMm=Math.round(spanMm*3/16*relief/100);
  r.terrain={preset:"heightmap-v1",baseMm:4000,heightMm,map:{kind,spanMm,roughness}};
  const s=studio();
  s.surface="natural";
  const desert=kind==="canyon" || kind==="dunes" || kind==="mesas" || kind==="badlands";
  const icy=kind==="fjords" || kind==="rockies" || kind==="alpine";
  const ocean=kind==="volcano" || kind==="islands";
  const sea=initialSea(kind);
  if(sea!==undefined)s.sea=sea;
  if(ocean)s.ocean=true;
  s.azimuth=135;
  s.elevation=32;
  s.paint={...original,cliff:35,water:icy?"Glacier":"Lagoon",
    geology:{...highland,snow:icy?Math.min(24000,4000+Math.round(heightMm*0.55)):25000}};
  if(desert) {
    s.paint.geology={...highland,stone:"sandstone",soil:"clay",cover:"desert",snow:25000,damp:0,accent:"ripples"};
    s.paint.bedding=kind==="dunes"?10:80;
    s.paint.grass=[680,433,215];
    s.paint.rock=[420,185,105];
  }
  if(kind==="moor")s.paint.geology={...highland,stone:"slate",cover:"moss",snow:25000,damp:72,accent:"lichen"};
  if(kind==="fold")s.paint.geology={...highland,stone:"limestone",snow:25000,accent:"moss"};
  if(kind==="volcano")s.paint.geology={...highland,stone:"basalt",soil:"talus",snow:25000,accent:"volcanic"};
  return normalize({...r,studio:s});
}
