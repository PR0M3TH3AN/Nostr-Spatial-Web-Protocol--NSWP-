import { fronts } from "./environment.js";
import { bursts, type Burst } from "./fx-data.js";
import { species } from "./flora.js";
import { existing, matches, usedPlants, type Choice } from "./plant-shelf.js";
import { isSlot } from "./tree-design.js";
import { roomLooks } from "./room-looks.js";
import type { Studio } from "./voxel/studio.js";

export const sections = ["Plants","Materials","Lights","Effects","Sky and weather"] as const;
export type Section = typeof sections[number];
export type Card = {
  id: string; title: string; section: Section; tags: string; action: string;
  plant?: Choice; burst?: Burst; minutes?: number; weather?: typeof fronts[number] | "Clear";
};
const times = { Dawn:390, Noon:720, Dusk:1050, Night:0 };

export function catalog(state: Studio, designs: boolean): Card[] {
  const cards: Card[] = [];
  const add = (section: Section, id: string, title: string, tags: string, action: string, data: Partial<Card> = {}) =>
    cards.push({section,id,title,tags,action,...data});
  const local = [...usedPlants(state)].map(k => existing(k,state.paint?.garden?.[k]));
  const plants = designs ? matches("", "All", local) : species.filter(k => !isSlot(k)).map(k => existing(k,state.paint?.garden?.[k]));
  const ids = new Set<string>();
  for (const plant of plants) {
    const base = "plant-"+(plant.model ?? plant.kind);
    const id = ids.has(base) ? base+"-"+plant.kind : base;
    ids.add(id);
    const tags = plant.family + (["scrub","shrub","berry","bamboo","fern"].includes(plant.family) ? " bush shrub" : "");
    add("Plants",id,plant.name,tags,"fg-plant-"+(plant.kind ?? "choose"),{plant});
  }
  for (const title of Object.keys(roomLooks)) {
    const id = title.toLowerCase().replace(" ","-");
    add("Materials",id,title,"wall room floor ceiling finish surface " +
      (["brick","tile","stone"].includes(id) ? "parallax paralax depth" : ""), "fg-skin-look-"+id);
  }
  add("Lights","light","Light without a lamp","bulb glow point","fg-lighting-light");
  add("Lights","spot","Spotlight","lamp beam rays cone","fg-fx-new-Lamp");
  for (const burst of ["Fire",...bursts.filter(b=>b!=="Fire")] as Burst[])
    add("Effects","effect-"+burst,burst,"particles emitter " + (burst==="Fire"?"flicker firelight flame":""),
      "fg-fx-new-Emitter",{burst});
  add("Effects","paint","Paint fire","brush flicker flame floor","fg-fx-new-Paint");
  for (const [name,minutes] of Object.entries(times))
    add("Sky and weather","time-"+name,name,"sun time daylight " + (name==="Dusk"?"evening":""),"fg-day-preset-"+name.toLowerCase(),{minutes});
  if (!state.atmosphere?.space) for (const weather of ["Clear",...fronts] as const)
    add("Sky and weather","weather-"+weather,weather,weather==="Fog"?"volumetric haze mist":"","fg-day-weather-"+weather,{weather});

  const start = cards.find(c=>c.plant?.family==="tree") ?? cards[0];
  const featured = [start?.id,"brick","light","effect-Fire","weather-Fog","time-Dusk","spot","stone"];
  const rank = (c:Card) => { const n=featured.indexOf(c.id); return n<0 ? featured.length : n; };
  return cards.sort((a,b)=>rank(a)-rank(b));
}

export function search(cards: Card[], section: string, query: string) {
  const words = query.toLowerCase().trim().split(/\s+/);
  if (!query.trim()) return section==="All" ? cards : cards.filter(c=>c.section===section);
  return cards.filter(c=>{
    const text = [c.title,c.section,c.tags].join(" ").toLowerCase();
    return words.every(w=>text.includes(w));
  });
}

// Keep preferences local to this editor, outside the world's history.
export class Browse {
  section = "All";
  query = "";
  offset = 0;
  scroll = 0;
  recent: string[] = [];
  constructor(raw?:string|null) {
    if (!raw) return;
    try {
      const p=JSON.parse(raw);
      if (sections.includes(p.section)) this.section=p.section;
      if (typeof p.query==="string") this.query=p.query.slice(0,80);
      if (Number.isSafeInteger(p.offset)&&p.offset>=0) this.offset=p.offset;
      if (Number.isFinite(p.scroll)&&p.scroll>0) this.scroll=p.scroll;
      if (Array.isArray(p.recent)) this.recent=p.recent.filter((v:unknown)=>typeof v==="string").slice(0,4);
    } catch { /* Damaged preferences should not prevent opening the shelf. */ }
  }
  select(section:string, query="") {
    this.section=section; this.query=query.slice(0,80);
    this.offset=this.scroll=0;
  }
  used(card:Card) {
    this.recent=[card.id,...this.recent.filter(id=>id!==card.id)].slice(0,4);
  }
  page(cards:Card[], size:number) {
    const found=search(cards,this.section,this.query);
    if(this.offset>=found.length)this.offset=this.scroll=0;
    this.offset=Math.floor(this.offset/size)*size;
    const recent=this.offset||this.query.trim()||this.section!=="All"?[]:
      this.recent.flatMap(id=>cards.filter(c=>c.id===id));
    return {recent,items:found.slice(this.offset,this.offset+size),total:found.length};
  }
}

// Hints only. Build still checks ownership, budgets and the whole step, and
// records one undo. Never enable rehearsal-only writes on a regular page.
declare const __treeGenWrite: boolean;
export function suggest(state:Studio,rehearsal:boolean,query:string,skip:number) {
  const cards=catalog(state,typeof __treeGenWrite!=="undefined" && __treeGenWrite);
  const found=search(cards,"All",query);
  function step(c:Card):import("./workshop.js").Step|undefined {
    const at={x:0,z:0};
    if(c.id==="light")return {do:"place",kind:"light",set:at};
    if(c.plant?.kind)return {do:"place",kind:"plant",set:{...at,species:c.plant.kind}};
    if(c.section==="Materials"){
      const {tint,...finish}=roomLooks[c.title as keyof typeof roomLooks];
      return {do:"change",piece:"ROOM",set:{surfaces:[{on:"+X",side:"in",...finish,color:"#"+tint.toString(16).padStart(6,"0")}]}};
    }
    if(!rehearsal)return;
    if(c.minutes!==undefined)return {do:"use",asset:"sky",set:{hour:c.minutes/60}};
    if(c.weather)return {do:"use",asset:"sky",set:{weather:c.weather}};
    if(c.plant)return {do:"use",asset:"design:"+c.plant.model,set:at};
    return {do:"use",asset:"effect:"+(c.burst??(c.id==="paint"?"Paint":"Lamp")),set:at};
  }
  const items=found.slice(skip,skip+20).map(c=>{
    const build=step(c);
    return {id:c.id,title:c.title,section:c.section,...(build?{step:build}:{requires:"Disposable rehearsal"})};
  });
  return {ok:true as const,items,total:found.length,...(skip+items.length<found.length?{next:skip+items.length}:{})};
}
