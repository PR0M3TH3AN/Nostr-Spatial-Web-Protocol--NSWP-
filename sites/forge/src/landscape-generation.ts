import { isIdentity, readCurve, type ElevationCurve } from "./voxel/elevation-curve.js";
import { landscapeWorld, type TerrainChoice } from "./landscape-world.js";
import type { MapSide } from "./map-size.js";
import { biomeGarden, biomePlants } from "./landscape-biomes.js";
import { riverNetwork } from "./landscape-rivers.js";
import { hillsHeight } from "./voxel/field.js";
import { erosionSize, packErosion } from "./voxel/erosion-layer.js";
import { oceanEnds } from "./ocean-start.js";
import { hydraulic } from "./voxel/hydraulic.js";
import { normalize } from "./voxel/recipe.js";
import { original } from "./catalog.js";

export type GenerationOptions={erosion:number; rivers:boolean; vegetation:boolean; curve?:ElevationCurve; sea?:number|null};

// Worker only. Resolve in physical order so scattering tests the actual
// banks. No simulation is needed on reload, during strokes or in the renderer.
export function generateLandscape(seed:number,side:MapSide,kind:TerrainChoice,relief=100,roughness=60,options?:GenerationOptions) {
  const r=landscapeWorld(seed,side,kind,relief,roughness);
  const map=r.terrain.map;
  if(!map || !r.studio || !options)return r;
  if(options.erosion) {
    const n=erosionSize, half=(n-1)/2, step=map.spanMm/(n-1);
    const heights=new Int32Array(n*n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)
      heights[i+j*n]=hillsHeight(r,(i-half)*step,(j-half)*step);
    map.erosion=packErosion(options.erosion,hydraulic(heights,n,step,seed,options.erosion));
  }
  // Shape the same eroded source at creation and on subsequent edits.
  if(options.curve){
    const curve=readCurve(options.curve);
    if(!isIdentity(curve))map.curve=curve;
  }
  if(options.sea===null){delete r.studio.sea;oceanEnds(r.studio);}
  else if(options.sea!==undefined)r.studio.sea=options.sea;
  if(options.rivers) {
    const marks=riverNetwork(r);
    if(marks.length)r.studio.marks=marks;
  }
  if(options.vegetation) {
    const plants=biomePlants(r);
    if(plants.length){
      r.studio.plants=plants;
      const used=new Set<string>(plants.map(p=>p.kind));
      const garden=Object.fromEntries(Object.entries(biomeGarden(map.kind)).filter(([slot])=>used.has(slot)));
      r.studio.paint={...(r.studio.paint??original),garden:{...r.studio.paint?.garden,...garden}};
    }
  }
  return normalize(r);
}
