import type { Answer, Page, Schema } from "./workshop.js";
import type { Author } from "./workshop-names.js";
import { studio, type Studio } from "./voxel/studio.js";
import { entrance } from "./entities.js";
import { chrBehavior, chrLevelCards, chrPeople, chrLimit, chrRadius, chrRead, chrWrites,
  type ChrAnchor, type ChrBehavior, type ChrPerson } from "./character-level-data.js";
import { namedHere, personOf, withoutPerson } from "./story-data.js";

export type ChrEdit = {
  do: "place" | "change" | "remove";
  character?: number;
  who?: ChrPerson;
  x?: number; y?: number; z?: number;
  turn?: number; size?: number; ring?: number; mode?: ChrBehavior;
};
// A visit owns its invitations and number space. History can restore a
// previous invitation, but never rewinds the allocation cursor.
export class ChrVisit {
  next=1;
  readonly reserved=new Set<number>();
  following:ReadonlySet<number>=new Set();
  private aliases:ReadonlyMap<number,number>=new Map();
  constructor(readonly refresh?:()=>void){}
  handle(id:number){return this.aliases.get(id)??id;}
  reserve(cast:readonly ChrAnchor[]){
    for(const a of cast)if(a.id>=this.next)this.reserved.add(a.id);
  }
  // A drawing's saved numbers may already mean something else in this
  // visit. Only the hand and Workshop need the translation. Never rewrite
  // the drawing or recycle an issued number when history branches.
  exchange(before:ChrAnchor[]=[],after:ChrAnchor[]=[]){
    this.reserve(before);
    if(chrSame(before,after))return;
    const previous=this.aliases, invited=this.following;
    const aliases=new Map<number,number>(), following=new Set<number>();
    const collisions:number[]=[];
    for(const a of after){
      const old=before.find(b=>b.id===a.id);
      if(old&&chrSame([old],[a])){
        if(previous.has(a.id))aliases.set(a.id,this.handle(a.id));
        if(invited.has(a.id))following.add(a.id);
      }else if(a.id<this.next||this.reserved.has(a.id))collisions.push(a.id);
    }
    this.reserve(after);
    for(const id of collisions){
      while(this.reserved.has(this.next))this.next++;
      aliases.set(id,this.next++);
    }
    return (redo:boolean)=>{
      this.aliases=redo?aliases:previous;
      this.following=redo?following:invited;
    };
  }
}
export type ChrLevelSite = {
  floor(a:ChrAnchor):number | null;
  readonly visit:ChrVisit;
};

// Headless Workshop pages have no controller. Each such page is one visit.
const chrPages=new WeakMap<Page,ChrVisit>();
export function chrEndVisit(page:Page){chrPages.delete(page);}
export function chrSession(page:Page){
  if(page.cast)return page.cast.visit;
  let visit=chrPages.get(page);
  if(!visit)chrPages.set(page,visit=new ChrVisit());
  return visit;
}

/**
 * By chance, so that two who each add one on a device of their own seldom give the same number (character-join.ts), and a new one
 * hardly ever gets that of one long gone. `most`: the highest that every reader takes.
 */
export const chrPick={free(taken:(id:number)=>boolean,most=2147483647){
  let id=0;
  do id=1+Math.floor(Math.random()*most);while(taken(id));
  return id;
}};

function chrShow(a: ChrAnchor, visit:ChrVisit, following=visit.following) {
  return { character:visit.handle(a.id), who:a.who, x:a.x/1000, y:a.y/1000, z:a.z/1000, turn:a.turn,
    size:a.size, ring:a.ring/1000, mode:a.mode==="follow"&&!following.has(a.id)?"stay":a.mode };
}
export function chrList(page:Page):Answer {
  const cast=page.recipe().studio?.cast??[], visit=chrSession(page);
  visit.reserve(cast);
  return { ok:true, cards:chrLevelCards, available:chrLimit-cast.length, characters:cast.map(a=>chrShow(a,visit)) };
}

const chrMoved="The world changed. Choose the character again.";

function chrPlan(page:Page, steps:readonly ChrEdit[], visit:ChrVisit) {
  const recipe=page.recipe(), source=recipe.studio??studio(), home=entrance(source.entities);
  const list=[...source.cast??[]], ids:number[]=[], following=new Set(visit.following);
  const limits=recipe.boundsMm;
  // Never one that this visit has met, also if it was removed in this job.
  const made=new Set<number>(),named=namedHere(source);
  // What they say goes with them.
  let told=source;
  const also:string[]=[];
  const allocate=()=>{
    const id=chrPick.free(id=>id<visit.next||visit.reserved.has(id)||made.has(id)||named.has(id)||!!source.cast?.some(a=>a.id===id));
    made.add(id);
    return id;
  };
  if(!chrWrites) throw Error("This Forge doesn’t place characters.");
  if(!steps.length||steps.length>24) throw Error("Give 1 to 24 changes.");
  for (const step of steps) {
    const place=step.do==="place";
    const index=list.findIndex(v=>visit.handle(v.id)===step.character);
    const old=list[index];
    if(place){
      if(list.length>=chrLimit) throw Error("This world has 12 characters. Remove one first.");
      if(!step.who||step.x===undefined||step.z===undefined||step.character!==undefined)
        throw Error("Choose a character and give x and z.");
    } else if(!old || step.who!==undefined) throw Error("Choose a character already in this world.");
    if(step.do==="remove"){
      if(Object.keys(step).length!==2) throw Error("Give just the character number to remove.");
      following.delete(old.id);
      list.splice(index,1);
      const name=told.people?.map(personOf).find(p=>p?.id===old.id)?.name??chrLevelCards.find(c=>c.who===old.who)!.title;
      const {studio:rest,lines}=withoutPerson(told,old.id);
      told=rest;
      if(lines)also.push(name+" and "+(lines===1?"1 line":lines+" lines")+" deleted.");
      continue;
    }
    const mm=(n:number)=>Math.round(n*1000)+0; // + 0: a world holds no -0
    const x=step.x===undefined?old.x:mm(step.x),z=step.z===undefined?old.z:mm(step.z);
    const a:ChrAnchor={
      id:old?.id??allocate(), who:old?.who??step.who!,
      x,z,
      y:step.y!==undefined?mm(step.y):old&&old.x===x&&old.z===z?old.y:mm(page.ground(x/1000,z/1000)),
      turn:step.turn===undefined?old?.turn??0:((Math.round(step.turn)%360)+360)%360,
      size:step.size??old?.size??100, mode:step.mode??old?.mode??"stay",
      ring:step.ring===undefined?old?.ring??3000:mm(step.ring),
    };
    chrRead([a],limits[3]);
    const radius=chrRadius(a);
    if(Math.hypot(a.x-home.x,a.z-home.z)<(radius+1.25)*1000)
      throw Error("Leave room around the entrance.");
    if(list.some(p=>p!==old&&Math.hypot(a.x-p.x,a.z-p.z)<1000*(radius+chrRadius(p))))
      throw Error("Leave a little more space between characters.");
    const y=page.cast ? page.cast.floor(a) : page.ground(a.x/1000,a.z/1000);
    if(y===null||!Number.isFinite(y)||y<(page.water?.(a.x/1000,a.z/1000)??-Infinity)-.01)
      throw Error("Choose dry ground with room for the whole character.");
    a.y=mm(y);
    if(place) list.push(a); else list[index]=a;
    if(step.mode==="follow")following.add(a.id);
    else if(a.mode!=="follow")following.delete(a.id);
    ids.push(a.id);
  }
  const value={...told};
  if(list.length)value.cast=chrRead(list,limits[3]);
  else delete value.cast;
  // A job can remove its own placement. Only return numbers for residents
  // still present when the job finishes.
  return {value,ids:ids.filter(id=>list.some(a=>a.id===id)).map(id=>visit.handle(id)),following,made,also:also.join(" ")};
}

// Normalization can change field order when a file is reopened.
export function chrSame(left?:ChrAnchor[],right?:ChrAnchor[]){
  if(!left||!right)return left===right;
  return left.length===right.length&&left.every((a,i)=>
    (Object.keys(a) as (keyof ChrAnchor)[]).every(k=>a[k]===right[i][k]));
}

export async function chrApply(page:Page, steps:ChrEdit[], preview=false, by?:Author):Promise<Answer> {
  try {
    const busy=page.busy();
    if (busy&&!preview) return {ok:false,busy:true,error:busy};
    const recipe=page.recipe(), visit=chrSession(page), before=visit.following;
    const {value,ids,following,made,also}=chrPlan(page,steps,visit);
    const original=recipe.studio?.cast;
    const changed=!chrSame(original,value.cast);
    const invited=before.size!==following.size||[...before].some(id=>!following.has(id));
    if(!preview && (changed||invited)) {
      const stop=()=>recipe===page.recipe()&&visit===chrSession(page)&&before===visit.following
        ?undefined:chrMoved;
      const local=(redo:boolean)=>{
        if(visit!==chrSession(page))return;
        visit.following=redo?following:before;
        visit.refresh?.();
      };
      const reason=await page.take(changed?value:recipe.studio!,by,stop,invited?local:undefined);
      if(reason)return {ok:false,error:reason};
      if(visit!==chrSession(page)||!chrSame(page.recipe().studio?.cast,value.cast)||invited&&visit.following!==following)
        return {ok:false,error:chrMoved};
      visit.reserve(original??[]);
      for(const id of made)visit.reserved.add(id);
    }
    return {ok:true,ids,preview,...(also?{also:also+" Undo brings them back."}:{}),available:chrLimit-(value.cast?.length??0),
      characters:value.cast?.map(a=>chrShow(a,visit,following))??[]};
  } catch(e){return {ok:false,error:(e as Error).message};}
}

/**
 * The same while people build together: `send` gives the world to everybody, and is done once the host has answered. What the others
 * did meanwhile stays. No words where it isn't in: whoever sent it has said why. Who follows whom is for this visit alone.
 */
export async function chrShare(page:Page, steps:ChrEdit[], send:(value:Studio)=>Promise<unknown>):Promise<Answer> {
  try {
    const visit=chrSession(page), was=page.recipe().studio?.cast, {value,ids,following,made,also}=chrPlan(page,steps,visit);
    if(!chrSame(was,value.cast)){
      await send(value);
      const now=page.recipe().studio?.cast??[], find=(list:readonly ChrAnchor[]|undefined,id:number)=>list?.find(a=>visit.handle(a.id)===id);
      if(visit!==chrSession(page)||ids.some(id=>!chrSame([find(now,id)!],[find(value.cast,id)!]))||
        was?.some(a=>!value.cast?.some(b=>b.id===a.id)&&now.some(b=>b.id===a.id)))return {ok:false};
      visit.reserve(was??[]);
      for(const id of made)visit.reserved.add(id);
    }
    visit.following=following;
    visit.refresh?.();
    // The co-op has an Undo for strokes alone.
    return {ok:true,ids,...(also?{also:also+" Undo can’t bring them back while you build together."}:{})};
  } catch(e){return {ok:false,error:(e as Error).message};}
}

const chrObject=(properties:Record<string,Schema>,required:string[]=[]):Schema=>
  ({type:"object",additionalProperties:false,properties,required});
const chrNumber=(description:string):Schema=>({type:"number",description});
export const chrLevelCommands = chrWrites ? [
  {name:"characters",description:"List the character cards, placed characters and remaining space.",inputSchema:chrObject({})},
  {name:"cast",description:"Place, change or remove characters in one Undo. Use who and x, z to place, character number to change or remove. Follow is local to this visit.",inputSchema:chrObject({
    id:{type:"string",maxLength:64,description:"Unique request name. Required unless trying."},
    try:{type:"boolean",description:"Check without making changes."},
    steps:{type:"array",minItems:1,maxItems:24,items:chrObject({
      do:{type:"string",enum:["place","change","remove"]}, character:{type:"integer",minimum:1},
      who:{type:"string",enum:chrPeople},x:chrNumber("Meters"),z:chrNumber("Meters"),y:chrNumber("Optional floor height in meters"),
      turn:chrNumber("Degrees from +Z toward +X"),size:{type:"integer",minimum:50,maximum:200,description:"Percent"},
      ring:{type:"number",minimum:1,maximum:10,description:"Walking radius in meters"},
      mode:{type:"string",enum:Object.keys(chrBehavior),description:"stay, roam or follow for this visit"},
    },["do"])}
  },["steps"])},
] : [];
