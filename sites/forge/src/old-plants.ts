import seasons from "./tree-seasons.json" with {type:"json"};
import {growthRanges,type Growth} from "./growth.js";
import type {Species} from "./flora.js";
import type {Slot} from "./tree-slots.js";
import type {Stand} from "./tree-worker.js";

/**
 * The oldest kinds, drawn from designs of the plant library (PLAN 2026-12-29, part A). Only what is drawn: a saved world keeps its kinds,
 * its rows, its garden and its slots, and never hears of these. So a world with every slot in use has them too, and an older Forge still opens it.
 * Where a plant stands chooses its design. Another Forge chooses the same, and a neighbour that comes or goes changes nothing.
 */
export type OldPlant = {
  /** Its name in the build's packs of ready-grown shapes, and in the keys of its pictures. */
  name:string;
  kind:Slot;
  model:number;
  /** Beside the design's own 10 m tree or 1 m plant: so that it stands as tall and as wide as the one it takes the place of. */
  size:number; height:number; spread:number;
  stand:Stand;
};
const twigs={leaf:.9,limit:4700}, needles={leaf:1.35,limit:4700,tint:[1.45,1.33,1.17] as const,recipe:{branches:44,forks:3,start:.13,density:1.28}}, fronds={limit:900};
const tree=(name:string,model:number,height:number,spread:number,stand:Stand):OldPlant=>({name,kind:"treeA",model,size:.6,height,spread,stand});
const low=(name:string,model:number,size:number,height:number,spread:number,stand:Stand=fronds):OldPlant=>({name,kind:"plantA",model,size,height,spread,stand});
export const oldPlants = {
  oak:[tree("oak-a",0,110,92,twigs),tree("oak-b",620,115,90,{...twigs,tint:[1.02,1.12,1.1]}),tree("oak-c",271,118,108,{...twigs,tint:[1.02,1.14,1.2]}),tree("oak-d",156,112,88,{...twigs,tint:[1.1,1.1,.95]})],
  pine:[tree("pine-a",36,92,82,needles),tree("pine-b",37,96,90,{...needles,recipe:{...needles.recipe,density:1.1}}),tree("pine-c",39,97,82,{...needles,tint:[1.6,1.38,1.15],recipe:{branches:30,forks:4,start:.2}}),tree("pine-d",712,88,82,{...needles,tint:[1.3,1.25,1.1],recipe:{branches:44,forks:3,start:.1}})],
  fern:[low("fern-a",400,.6,80,102),low("fern-b",394,.6,88,118)],
  swordfern:[low("sword-a",392,.9,86,105),low("sword-b",1411,.9,76,90,{...fronds,tint:[1.5,1.4,1.1]})],
} as const satisfies Partial<Record<Species,readonly OldPlant[]>>;
export type OldKind = keyof typeof oldPlants;
export const standIns:OldPlant[]=Object.values(oldPlants).flat();
const seasonal=new Set(seasons);

/** What is drawn in place of a kind: a design, its key and how much smaller or larger it is made. */
export type Look = {kind:Species;key:string;form:Growth;size:number;plant?:OldPlant};
const looks=new Map<string,Look>();
const within=(k:"height"|"spread"|"hue",v:number)=>Math.max(growthRanges[k][0],Math.min(growthRanges[k][1],Math.round(v)));

/** The design of an old kind as a maker shaped it, without the settings that turn or pin one plant. */
export function shapeOf(plant:OldPlant,form?:Growth,season?:number):Growth {
  const f=form??{},out:Growth={model:plant.model,height:within("height",plant.height*(f.height??100)/100),spread:within("spread",plant.spread*(f.spread??100)/100)};
  if(f.lean)out.lean=f.lean;
  if(f.hue)out.hue=f.hue;
  if(f.roots&&plant.kind.startsWith("tree"))out.roots=Math.min(100,f.roots);
  if(f.density!==undefined&&f.density<4)out.foliage=f.density*25;
  // The same rule as for a design a maker chose (prepared-roots.ts).
  if(season&&!f.hue){
    if(seasonal.has(plant.model))out.day=season;
    else if(plant.kind.startsWith("tree")&&season>=245&&season<=325){const autumn=Math.round(75*(1-Math.abs(season-285)/40));if(autumn)out.autumn=autumn;}
  }
  return out;
}
/** Whether the ready-grown shape will do, stretched, leaned and tinted. Everything else has to be grown. */
export const readyGrown=(form:Growth)=>Object.keys(form).every(k=>k==="model"||k==="height"||k==="spread"||k==="lean"||k==="hue");

/**
 * `key`, `form`: the old design as prepareRoots gives it. `pick`: a number of its own for each place, 0 to 30. Nothing for a plant that keeps its
 * old drawing: palms and what else grows in the tropics, and an oak whose maker chose Classic, Low-poly or Painterly.
 */
export function lookOf(kind:Species,key:string,form:Growth|undefined,pick:number,season?:number):Look|undefined {
  const id=key+"|"+pick+"|"+(season??0);
  const known=looks.get(id);
  if(known)return known;
  let look:Look|undefined;
  if(kind==="longgrass"){
    // The blades of the meadow (grass.ts), taller: they bend, take the ground's colour and fold away like the rest.
    const {seed:_,...f}=form??{};
    look={kind:"grass",form:{...f,height:within("height",168*(f.height??100)/100),spread:within("spread",125*(f.spread??100)/100)},size:1,key:""};
    look.key="grass"+JSON.stringify(look.form);
  }else if(Object.hasOwn(oldPlants,kind)){
    if(kind==="oak"&&(form?.classic||form?.style===1||form?.style===2))return;
    const list=oldPlants[kind as OldKind],seed=form?.seed??359;
    // The four or two silhouettes of one painting are made of its seed (prepared-roots.ts). A seed the maker chose moves them all on.
    const own=(seed-359+1000)%1000%223===0?0:seed;
    const plant=list[(pick+own)%list.length],shape=shapeOf(plant,form,season);
    look={kind:plant.kind,form:shape,size:plant.size,plant,key:plant.name+JSON.stringify(shape)};
  }else return;
  if(looks.size>4096)looks.clear();
  looks.set(id,look);
  return look;
}
/** The number for a place, out of the shade prepareRoots gave its leaves: that comes of the place too, and stays when the plant is moved. */
export const pickOf=(tone:number)=>Math.max(0,Math.min(30,Math.round((tone-.84)/.24*30)));
