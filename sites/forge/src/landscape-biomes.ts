import { blendReach, channels } from "./voxel/basins.js";
import { hillsHeight } from "./voxel/field.js";
import type { LandformMap } from "./voxel/heightmap.js";
import { valueNoise } from "./voxel/noise.js";
import { inPond } from "./voxel/pond.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Plant, Studio } from "./voxel/studio.js";

type Biome = {
  cover: number; // probability at a typical site in an open grove
  trees: number; // canopy share of cover
  pine: number;  // conifer share of canopy
  fern: number;  // fern share of ground cover
  scale: number; // typical tree size in percent
};
const biomes:Record<LandformMap["kind"],Biome> = {
  alpine:  {cover:.58, trees:.68, pine:1,   fern:.18, scale:99},
  valley:  {cover:.70, trees:.56, pine:.22, fern:.36, scale:105},
  dunes:   {cover:.06, trees:0,   pine:0,   fern:0,   scale:70},
  badlands:{cover:.17, trees:.10, pine:1,   fern:0,   scale:58},
  mesas:   {cover:.15, trees:.16, pine:1,   fern:0,   scale:63},
  volcano: {cover:.43, trees:.43, pine:.28, fern:.63, scale:87},
  islands: {cover:.66, trees:.57, pine:0,   fern:.79, scale:92},
  fjords:  {cover:.48, trees:.57, pine:1,   fern:.22, scale:82},
  canyon:  {cover:.22, trees:.24, pine:.62, fern:0,   scale:71},
  rockies: {cover:.62, trees:.78, pine:1,   fern:.27, scale:115},
  moor:    {cover:.55, trees:.07, pine:1,   fern:.18, scale:67},
  fold:    {cover:.84, trees:.81, pine:.13, fern:.68, scale:122},
};

// Keep roots back from the newly cut bank, including bends and
// rounded endpoints. This needs only the marks, not a full water atlas.
function banks(r:Recipe) {
  const water=channels(r);
  const pools=water.filter(m=>m.enclosed);
  const reaches=water.flatMap(m=>{
    const margin=m.radius+blendReach(m,r.terrain.baseMm)+1000;
    return m.points.map(([x,z],i)=>{
      const [endX,endZ]=m.points[Math.max(0,i-1)];
      const dx=endX-x,dz=endZ-z;
      return {x,z,dx,dz,length2:dx*dx+dz*dz,margin2:margin*margin};
    });
  });
  return (x:number,z:number)=>{
    if(pools.some(m=>inPond(m.points,x,z)))return true;
    for(const s of reaches){
      const u=x-s.x,v=z-s.z;
      const t=s.length2?Math.min(1,Math.max(0,(u*s.dx+v*s.dz)/s.length2)):0;
      if((u-t*s.dx)**2+(v-t*s.dz)**2<s.margin2)return true;
    }
    return false;
  };
}

// Run once during creation. These are ordinary author-editable placements,
// persisted as plant rows and culled by the existing vegetation renderer.
export function biomePlants(r:Recipe):NonNullable<Studio["plants"]> {
  const map=r.terrain.map;
  if(!map || !r.studio || r.studio.motion?.ground===false)return [];
  const biome=biomes[map.kind],half=r.boundsMm[3];
  const [side,budget]=half===320000?[88,2200]:half===160000?[52,1100]:[16,140];
  const spacing=half*2/side;
  const water=r.studio.sea, snow=r.studio.paint?.geology?.snow;
  const bank=banks(r);
  let seed=r.seed^0x9e3779b9;
  const shuffle=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const plants:Plant[]=[];
  const sites=Array.from({length:side*side},(_,i)=>i);
  // Sample without replacement so a full budget still covers all quadrants.
  for(let n=sites.length;n>0 && plants.length<budget;n--) {
    const k=Math.floor(shuffle()*n),cell=sites[k];
    sites[k]=sites[n-1];
    // A river removing a planting must not reshuffle the trees downstream.
    let state=Math.imul(cell^r.seed,0x85ebca6b);
    state=Math.imul(state^(state>>>16),0xc2b2ae35);
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const jitter=(index:number)=>Math.round((index+.17+.66*random())*spacing-half);
    const x=jitter(cell%side),z=jitter(Math.floor(cell/side));
    if(x*x+z*z<5000*5000)continue;
    const grove=valueNoise(r.seed,x,z,Math.round(spacing*6),57)/65535;
    const patch=valueNoise(r.seed,x,z,Math.round(spacing*2),58)/65535;
    const shelter=Math.min(1,Math.max(0,(grove*.72+patch*.28-.22)*2.1));
    if(random()>=biome.cover*shelter || bank(x,z))continue;
    const y=hillsHeight(r,x,z);
    if((water!==undefined && y<water+400) || (snow!==undefined && snow<25000 && y>=snow))continue;
    // Sample both sides of the root, so a narrow ridge cannot look flat
    // by cancellation of opposite gradients.
    const rise=Math.max(Math.abs(hillsHeight(r,x-600,z)-y),Math.abs(hillsHeight(r,x+600,z)-y));
    const cross=Math.max(Math.abs(hillsHeight(r,x,z-600)-y),Math.abs(hillsHeight(r,x,z+600)-y));
    if(rise*rise+cross*cross>450*450)continue;
    const altitude=Math.min(1,Math.max(0,(y-r.terrain.baseMm)/r.terrain.heightMm));
    // Exposed ridges transition through shorter ground cover. Sheltered
    // hollows favour ferns. Reuse the same sample slots and species batches.
    const slope=Math.sqrt(rise*rise+cross*cross)/450;
    const sheltered=shelter*(1-.6*slope);
    const tree=random()<biome.trees*(.5+.5*sheltered)*(1-altitude*altitude);
    const kind=tree?(random()<biome.pine?"pine":"oak"):(random()<biome.fern*(.5+sheltered)?"fern":"grass");
    const scale=Math.round(tree?biome.scale*(.74+.54*random())*(1-.32*altitude): (72+random()*104)*(.74+.35*sheltered));
    if(y+(tree?60:5)*scale>r.boundsMm[4])continue;
    plants.push({kind,x,z,...(scale===100?{}:{scale})});
  }
  return plants;
}
