import {models,designHeight,isSlot,trees,plants,idOf} from "./tree-design.js";
import {species,flora,type Species} from "./flora.js";
import type {Studio} from "./voxel/studio.js";
import type {Garden,Growth} from "./growth.js";
import type {Sow} from "./sown.js";

export type Choice={name:string;family:string;model?:number;kind?:Species;form?:Growth;local?:boolean};
export const families={
  Trees:["tree"],Shrubs:["shrub","scrub","berry","bamboo"],Flowers:["flower","ornamental"],
  Grasses:["grass"],Ferns:["fern","moss","liverwort"],"Water plants":["aquatic","marine","marsh"],
  More:["crop","cactus","succulent","tropical","herb","plantation","carnivorous","climber","epiphyte"]
};
export const featured=[1,0,6,3,8,392,122,113,503,492,5,2,173,11,507,121,12,114];
export const library:Choice[]=models.map(([name,family],model)=>({name,family,model}));
export function existing(kind:Species,form?:Growth):Choice{
  if(isSlot(kind))return {...library[idOf(kind,form)],kind,form};
  return {kind,form,name:flora[kind].name,family:({grass:"grass",fern:"fern",longgrass:"grass",treefern:"fern",banana:"tropical",bamboo:"bamboo",swordfern:"fern",elephantear:"tropical"} as Record<string,string>)[kind]??"tree"};
}
const extras=species.filter(k=>!isSlot(k)&&!["oak","pine","grass","fern","swordfern"].includes(k))
  .map(k=>existing(k)).filter(p=>!library.some(t=>t.name.toLowerCase()===p.name.toLowerCase()));
const catalog=[...featured.map(i=>library[i]),...extras,...library.filter(t=>!featured.includes(t.model!))];
export function matches(query:string,group:string,local:Choice[]){
  const terms=query.trim().toLowerCase().split(/\s+/);
  const kinds=families[group as keyof typeof families];
  const seen=new Set(local.filter(p=>p.model!==undefined).map(p=>p.model));
  const rows=group==="In this world"?local:[...local,...catalog.filter(p=>p.kind?!local.some(q=>p.kind===q.kind):!seen.has(p.model))];
  if(group==="All"&&!query){
    const first=rows.findIndex(p=>p.model===1);
    if(first>0)rows.unshift(rows.splice(first,1)[0]);
  }
  return rows.filter(p=>(!kinds||kinds.includes(p.family))&&terms.every(t=>(p.name+" "+p.family).toLowerCase().includes(t)));
}
export function usedPlants(s:Studio,extra?:Sow){
  const taken=new Set<Species>();
  for(const p of s.plants??[])taken.add(p.kind);
  for(const m of s.marks??[]){
    if(m.sow)for(const [k] of m.sow.plants)taken.add(k);
    else if(m.kind==="forest")for(const k of ["oak","pine","grass","fern"] as const)taken.add(k);
  }
  for(const [k] of extra?.plants??[])taken.add(k);
  return taken;
}
export function available(s:Studio,extra?:Sow){
  const next={...s.paint?.garden};
  const taken=usedPlants(s,extra);
  // Implicit designs are also references. Never overwrite one with a new model.
  for(const k of taken)if(isSlot(k))next[k]??={};
  return {next,taken};
}
export function reserve(p:Choice,next:Garden,taken:Set<Species>){
  if(p.kind){taken.add(p.kind);return p.kind;}
  const model=p.model!,pool=p.family==="tree"?trees:plants;
  const key=pool.find(k=>next[k]&&idOf(k,next[k])===model)??pool.find(k=>!next[k])??pool.find(k=>!taken.has(k));
  if(!key)throw Error("Every plant design is in use. Reuse one from In this world or remove a planting.");
  if(!next[key]||idOf(key,next[key])!==model)next[key]={model,height:designHeight(model)};
  taken.add(key);
  return key;
}
