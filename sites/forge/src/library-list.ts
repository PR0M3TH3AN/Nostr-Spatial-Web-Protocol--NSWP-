import { fronts } from "./environment.js";
import { bursts, type Burst } from "./fx-data.js";
import { species } from "./flora.js";
import { existing, families, matches, usedPlants, type Choice } from "./plant-shelf.js";
import { pieces, type Piece } from "./library-models.js";
import { isSlot } from "./tree-design.js";
import { roomLooks } from "./room-looks.js";
import type { Studio } from "./voxel/studio.js";
import { chrLevelCards, chrPeople, chrWrites, type ChrPerson } from "./character-level-data.js";

export const sections = ["Models",...(chrWrites ? ["Characters"] as const : []),"Plants","Materials","Lights","Effects","Sky and weather"] as const;
export const libraryTabs = [...sections,"Mine"] as const;
export type Section = typeof libraryTabs[number];
export type Card = {
  id: string; title: string; section: Section; tags: string; action: string;
  mine?: import("./my-models.js").Mine; size?:string; why?:string; editLimit?:boolean;
  plant?: Choice; piece?: Piece; burst?: Burst; minutes?: number; cast?: ChrPerson; weather?: typeof fronts[number] | "Clear";
};
/** Two thousand plants are too many to leaf through: these stand under their section. */
export const plantGroups = ["All", ...Object.keys(families)] as const;
const times = { Dusk:1050, Night:0, Dawn:390, Noon:720 };
/** What each section opens with. The rest follows as it is. */
const best = ["effect-Fire","effect-Smoke","paint","effect-Sparks","effect-Embers","effect-Steam","effect-Splash",
  "time-Dusk","time-Night","weather-Fog","weather-Rain","time-Dawn","time-Noon","weather-Snow","weather-Clear"];
const words: Record<string,string> = {
  "brick":"parallax paralax depth masonry", "stone":"parallax paralax depth masonry rock", "tile":"parallax paralax depth bathroom kitchen",
  "plaster":"paint render stucco", "painted-wood":"boards planks timber", "bare-wood":"boards planks timber", "concrete":"cement", "metal":"steel iron panels",
};

const people: Record<ChrPerson,string> = {
  villager:"person people npc", child:"person people npc kid", robot:"npc machine android", dog:"animal pet puppy", spider:"animal insect monster",
  spirit:"ghost monster", mara:"person people npc", tobin:"person people npc", wolf:"animal monster dog",
};

export function catalog(state: Studio, designs: boolean): Card[] {
  const cards: Card[] = [];
  const add = (section: Section, id: string, title: string, tags: string, action: string, data: Partial<Card> = {}) =>
    cards.push({section,id,title,tags,action,...data});
  for (const piece of pieces()) add("Models","model-"+piece.id,piece.title,piece.tags,"",{piece});
  if (chrWrites) for (const who of chrPeople)
    add("Characters","character-"+who,chrLevelCards.find(c=>c.who===who)!.title,people[who],"",{cast:who});
  // A plant that grows in this level already keeps its place in the list. If it moved to the front, the page somebody
  // comes back to after planting would show other plants than before.
  const local = [...usedPlants(state)].map(k => existing(k,state.paint?.garden?.[k]));
  const here = new Map(local.filter(p=>p.model!==undefined).map(p=>[p.model,p]));
  const plants = designs ? matches("", "All", []).map(p => p.model===undefined ? p : here.get(p.model) ?? p) :
    species.filter(k => !isSlot(k)).map(k => existing(k,state.paint?.garden?.[k]));
  if (designs) plants.push(...local.filter(p => !plants.includes(p) && !plants.some(q => p.model===undefined && q.kind===p.kind)));
  const ids = new Set<string>();
  for (const plant of plants) {
    const base = "plant-"+(plant.model ?? plant.kind);
    const id = ids.has(base) ? base+"-"+plant.kind : base;
    ids.add(id);
    const tags = "plant " + plant.family + (["scrub","shrub","berry","bamboo","fern"].includes(plant.family) ? " bush shrub" : "");
    add("Plants",id,plant.name,tags,"fg-plant-"+(plant.kind ?? "choose"),{plant});
  }
  for (const title of ["Brick","Stone","Bare wood","Plaster","Tile","Painted wood","Concrete","Metal"] satisfies (keyof typeof roomLooks)[]) {
    const id = title.toLowerCase().replace(" ","-");
    add("Materials",id,title,"wall room floor ceiling finish surface material " + words[id], "fg-skin-look-"+id);
  }
  add("Lights","light","Light without a lamp","bulb glow point","fg-lighting-light");
  add("Lights","spot","Spotlight","lamp beam rays cone","fg-fx-new-Lamp");
  for (const burst of bursts)
    add("Effects","effect-"+burst,burst,"particles emitter " + (burst==="Fire"?"flicker firelight flame campfire":""),
      "fg-fx-new-Emitter",{burst});
  add("Effects","paint","Paint fire","brush flicker flame floor","fg-fx-new-Paint");
  for (const [name,minutes] of Object.entries(times))
    add("Sky and weather","time-"+name,name,"sun time daylight " + ({Dusk:"evening sunset",Night:"dark stars moon",Dawn:"morning sunrise",Noon:"day midday"} as Record<string,string>)[name],
      "fg-day-preset-"+name.toLowerCase(),{minutes});
  if (!state.atmosphere?.space) for (const weather of ["Clear",...fronts] as const)
    add("Sky and weather","weather-"+weather,weather,weather==="Fog"?"volumetric haze mist":"","fg-day-weather-"+weather,{weather});
  const order: readonly Section[] = sections;
  const rank = (c:Card) => { const n=best.indexOf(c.id); return n<0 ? best.length : n; };
  return cards.sort((a,b)=>order.indexOf(a.section)-order.indexOf(b.section) || rank(a)-rank(b));
}

/** The first look into the Library: the best of every section, in turns, so that a small page shows some of each. */
export function front(cards: Card[], each = 4) {
  const rows = libraryTabs.map(s => cards.filter(c=>c.section===s).slice(0,each));
  return Array.from({length:each},(_,i)=>rows.flatMap(row=>row[i] ?? [])).flat();
}

// "trees" finds tree, "Manuka" finds Mānuka.
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  .map(w => w.length>3 ? w.replace(/s$/,"") : w);
type Said = { title: string[]; tags: string[] };
const said = new WeakMap<Card,Said>();
const spoken = (c: Card) => {
  let s = said.get(c);
  if (!s) said.set(c, s = { title: plain(c.title), tags: plain(c.section+" "+c.tags) });
  return s;
};
/** How well one word names a card: what it is (an oak), a word of its name (an oak seat), then what it is like. */
function fit(s: Said, w: string) {
  if (s.title.at(-1)===w) return 0;
  if (s.title.includes(w)) return 1;
  if (s.tags.includes(w)) return 2;
  if (s.title.some(t=>t.startsWith(w))) return 3;
  return s.tags.some(t=>t.startsWith(w)) ? 4 : Infinity;
}

export function search(cards: Card[], section: string, query: string, group = "All") {
  const typed = plain(query);
  if (!query.trim()) {
    const kinds = section==="Plants" ? families[group as keyof typeof families] : undefined;
    return section==="All" ? front(cards) : cards.filter(c=>c.section===section && (!kinds || kinds.includes(c.plant!.family)));
  }
  if (!typed.length) return [];
  // Whole words and beginnings of words: "rain" isn't in "grain", nor "table" in "vegetable".
  const whole = typed.join(" ");
  return cards.map(c=>({c,n:typed.reduce((n,w)=>n+fit(spoken(c),w),spoken(c).title.join(" ")===whole?-1:0)})).filter(r=>r.n<Infinity)
    .sort((a,b)=>a.n-b.n).map(r=>r.c);
}

// Keep preferences local to this editor, outside the world's history.
export class Browse {
  section = "All";
  /** Which kind of plant, while Plants is open. */
  group = "All";
  query = "";
  offset = 0;
  scroll = 0;
  recent: string[] = [];
  constructor(raw?:string|null) {
    if (!raw) return;
    try {
      const p=JSON.parse(raw);
      if (libraryTabs.includes(p.section)) this.section=p.section;
      if (plantGroups.includes(p.group)) this.group=p.group;
      if (typeof p.query==="string") this.query=p.query.slice(0,80);
      if (Number.isSafeInteger(p.offset)&&p.offset>=0) this.offset=p.offset;
      if (Number.isFinite(p.scroll)&&p.scroll>0) this.scroll=p.scroll;
      if (Array.isArray(p.recent)) this.recent=p.recent.filter((v:unknown)=>typeof v==="string").slice(0,4);
    } catch { /* Damaged preferences should not prevent opening the shelf. */ }
  }
  select(section:string, query="", group="All") {
    this.section=section; this.group=group; this.query=query.slice(0,80);
    this.offset=this.scroll=0;
  }
  used(card:Card) {
    this.recent=[card.id,...this.recent.filter(id=>id!==card.id)].slice(0,4);
  }
  /** Nothing chosen and nothing typed: the first look at everything. */
  get front(){return this.section==="All"&&!this.query.trim();}
  page(cards:Card[], size:number) {
    const found=search(cards,this.section,this.query,this.group);
    // A window scrolls: its first look is one page.
    if(this.front&&size>=20)size=found.length;
    if(this.offset>=found.length)this.offset=this.scroll=0;
    this.offset=Math.floor(this.offset/size)*size;
    const recent=this.offset||!this.front?[]:
      this.recent.flatMap(id=>cards.filter(c=>c.id===id));
    return {recent,items:found.slice(this.offset,this.offset+size),total:found.length};
  }
}

// Hints only. Build still checks ownership, budgets and the whole step, and
// records one undo. Never enable rehearsal-only writes on a regular page.
declare const __treeGenWrite: boolean;
export function suggest(state:Studio,rehearsal:boolean,query:string,skip:number) {
  const cards=catalog(state,typeof __treeGenWrite!=="undefined" && __treeGenWrite);
  const found=query.trim()?search(cards,"All",query):cards;
  function step(c:Card):import("./workshop.js").Step|undefined {
    const at={x:0,z:0};
    if(c.id==="light")return {do:"place",kind:"light",set:at};
    if(c.plant?.kind)return {do:"place",kind:"plant",set:{...at,species:c.plant.kind}};
    if(c.section==="Materials"){
      const {tint,...finish}=roomLooks[c.title as keyof typeof roomLooks];
      return {do:"change",piece:"ROOM",set:{surfaces:[{on:"+X",side:"in",...finish,color:"#"+tint.toString(16).padStart(6,"0")}]}};
    }
    if(!rehearsal || c.cast)return;
    if(c.piece)return c.piece.picture.startsWith("own-")?{do:"use",asset:"library:"+c.piece.id,set:{...at,size:c.piece.scale}}:undefined;
    if(c.minutes!==undefined)return {do:"use",asset:"sky",set:{hour:c.minutes/60}};
    if(c.weather)return {do:"use",asset:"sky",set:{weather:c.weather}};
    if(c.plant)return {do:"use",asset:"design:"+c.plant.model,set:at};
    return {do:"use",asset:"effect:"+(c.burst??(c.id==="paint"?"Paint":"Lamp")),set:at};
  }
  const items=found.slice(skip,skip+20).map(c=>{
    const build=step(c);
    return {id:c.id,title:c.title,section:c.section,...(build?{step:build}:{requires:c.cast?"The cast command":"Disposable rehearsal"})};
  });
  return {ok:true as const,items,total:found.length,...(skip+items.length<found.length?{next:skip+items.length}:{})};
}
