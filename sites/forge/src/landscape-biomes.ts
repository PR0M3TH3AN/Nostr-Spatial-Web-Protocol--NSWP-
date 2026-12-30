import { blendReach, channels } from "./voxel/basins.js";
import { hillsHeight } from "./voxel/field.js";
import type { LandformMap } from "./voxel/heightmap.js";
import { valueNoise } from "./voxel/noise.js";
import { inPond } from "./voxel/pond.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Plant, Studio } from "./voxel/studio.js";
import type { Growth } from "./growth.js";
import { models } from "./tree-design.js";
import { plants as lowSlots, trees as treeSlots, type Slot } from "./tree-slots.js";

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

/** Designs of the plant library that suit a land, each with its share of the leafy trees, the conifers or the ferns. Grass is the meadow's blades. */
type Mix = Record<"oak"|"pine"|"fern",readonly (readonly [design:number|"pine"|"coconut"|"banana"|"swordfern",share:number])[]>;
/** "pine" is the spruce with a drawing of its own (flora.ts). It stands wherever a land has spruces. */
const mixes:Record<LandformMap["kind"],Mix> = {
  alpine:{oak:[],pine:[["pine",45],[31,30],[87,25]],fern:[[400,60],[227,40]]}, // Spruce, European Larch, Swiss Stone Pine, Lady Fern, Alpine Rose
  valley:{oak:[[0,40],[1,35],[291,25]],pine:[[5,100]],fern:[[401,55],[400,45]]}, // English Oak, Silver Birch, Field Maple, Scots Pine, Bracken, Lady Fern
  dunes:{oak:[],pine:[],fern:[]},
  badlands:{oak:[],pine:[[282,100]],fern:[]}, // Rocky Mountain Juniper
  mesas:{oak:[],pine:[[282,60],[280,40]],fern:[]}, // Rocky Mountain Juniper, Ponderosa Pine
  volcano:{oak:[[89,55],[80,45]],pine:[[61,100]],fern:[[392,60],[394,40]]}, // Mountain Birch, Lenga Beech, Paraná Pine, Western Sword Fern, Ostrich Fern
  // The palms of old stay: they are the ones people like.
  islands:{oak:[["coconut",78],["banana",22]],pine:[],fern:[["swordfern",70],[394,30]]}, // Ostrich Fern
  fjords:{oak:[],pine:[["pine",50],[5,50]],fern:[[400,55],[104,45]]}, // Spruce, Scots Pine, Lady Fern, Common Heather
  canyon:{oak:[[291,100]],pine:[[280,60],[282,40]],fern:[]}, // Field Maple, Ponderosa Pine, Rocky Mountain Juniper
  rockies:{oak:[],pine:[["pine",45],[37,35],[280,20]],fern:[[400,100]]}, // Spruce, Douglas Fir, Ponderosa Pine, Lady Fern
  moor:{oak:[],pine:[[5,100]],fern:[[104,70],[401,30]]}, // Scots Pine, Common Heather, Bracken
  fold:{oak:[[2,30],[216,35],[25,35]],pine:[[39,100]],fern:[[394,45],[400,55]]}, // Red Maple, Shagbark Hickory, European Beech, Eastern White Pine, Ostrich Fern, Lady Fern
};
/** As wide as it is at that height (designForm). */
const inShape=(model:number,height:number):Growth=>({model,height,spread:height});
/** The designs a new world of this kind keeps in its garden, in slots a maker can choose and shape like any other. */
export function biomeGarden(kind:LandformMap["kind"]):Partial<Record<Slot,Growth>> {
  const out:Partial<Record<Slot,Growth>>={},{oak,pine,fern}=mixes[kind];
  // A tree in a slot is 10 m at 100 %, the kinds of old were 6 m: as tall as those, so the woods keep their size, shade and cost.
  [...oak,...pine].forEach(([model],i)=>{if(typeof model==="number")out[treeSlots[i]]=inShape(model,Math.round(56+Math.min(16,models[model][2]/180)));});
  fern.forEach(([model],i)=>{if(typeof model==="number")out[lowSlots[i]]=inShape(model,Math.max(38,Math.min(66,Math.round(models[model][2]*.58))));});
  return out;
}
/** The tropical kinds come in their real size, 14 m for a palm. Beside the other plants of a new land they stand lower. */
const smaller:Partial<Record<Plant["kind"],number>>={coconut:.62,swordfern:.62};
/** Whether it is drawn as a cone in the small picture of a world. */
export const conifer=(kind:Plant["kind"],garden?:Partial<Record<Plant["kind"],Growth>>)=>kind==="pine"||
  kind.startsWith("tree")&&/\b(Spruce|Fir|Pine|Larch|Juniper|Cedar|Redcedar|Cypress)\b/.test(models[garden?.[kind]?.model??0]?.[0]??"");
/** Which design stands at a site. `at`: 0 to 1. */
function chosen(mix:Mix,kind:"oak"|"pine"|"fern",at:number):Plant["kind"]|undefined {
  const list=mix[kind];
  let left=at*list.reduce((n,[,share])=>n+share,0);
  const i=list.findIndex(([,share])=>(left-=share)<0);
  if(i<0)return;
  const [design]=list[i];
  if(typeof design==="string")return design;
  return kind==="fern"?lowSlots[i]:treeSlots[i+(kind==="pine"?mix.oak.length:0)];
}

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
  const biome=biomes[map.kind],mix=mixes[map.kind],half=r.boundsMm[3];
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
    // Drawn last: a seed plants the same places, as large as ever, and only the species are new.
    const design=kind==="grass"?kind:chosen(mix,kind,random())??kind, size=Math.round(scale*(smaller[design]??1));
    plants.push({kind:design,x,z,...(size===100?{}:{scale:size})});
  }
  return plants;
}
