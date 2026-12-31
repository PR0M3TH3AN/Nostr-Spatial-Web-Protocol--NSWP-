import type {Entry} from "./library.js";
// Permanent source numbers. Never recycle one or derive it from a display name.
// Add the path of a shipped, editable drawing here to give it the same handoff.
declare const __saveLevels:boolean;
export const saveLevels=typeof __saveLevels!=="undefined" && __saveLevels;
export const sources:ReadonlyMap<string,{tag:string;note:string}>=new Map(saveLevels?[
  ["/?tour=guard",{tag:"000001",note:"Your copy uses live light for now. Finished evening light, wall damage, puddles, the rifle and test spots stay in the original."}],
]:[]);

export const fromLevel=(tag:string,world:string)=>world[12]==="d"&&world.startsWith(tag);
export function levelTarget(rows:Entry[],was:Pick<Entry,"world"|"root">&{chosen?:boolean}) {
  const tag=was.world.slice(0,6);
  if(!was.chosen&&rows.some(r=>r.world!==was.world&&fromLevel(tag,r.world)))return;
  const now=rows.find(r=>r.world===was.world);
  return now?.root===was.root?now:undefined;
}
type Target={owner:string;world:string;root:string;tag:string;chosen:boolean};
const link="forge:level-edit";
export function editPath(owner:string,row:{world:string;root:string},tag:string,chosen=false):`/?my-level=${string}`{
  const token=crypto.randomUUID();
  sessionStorage.setItem(link,JSON.stringify({token,owner,world:row.world,root:row.root,tag,chosen}));
  return `/?my-level=${token}`;
}
export const levelArrival=()=>saveLevels&&location.pathname==="/"&&/^\?my-level=[a-f0-9-]{36}$/.test(location.search);
export function requestedLevel():Target|undefined{
  if(!levelArrival())return;
  try{
    const saved=JSON.parse(sessionStorage.getItem(link)??"null");
    if(saved&&location.search==="?my-level="+saved.token&&[...sources.values()].some(s=>s.tag===saved.tag)
      &&saved.world?.startsWith(saved.tag)&&saved.world[12]==="d")return saved;
  }catch{/* Stay in My Worlds. */}
}
// A stale listing never supplies the drawing. My Worlds resolves the ID again.
export type Destination={line:string; open():string|undefined; copies?:{label:string;open():string}[]};
const checking:Destination={line:"Checking My Worlds…",open:()=>undefined};
const checks=new Set<()=>void>();
export function refreshDoors(){for(const check of checks)check();}
export function throughLevel(path:string,say:(words:string)=>void){
  const choice=destination(path);
  if(!choice)return path;
  try{
    const to=choice.open();
    if(!to)say(choice.line);
    return to;
  }catch{say("Couldn’t open your copy. Open it in My Worlds.");}
}
const choices=new Map<string,()=>Destination|undefined>();
export const destination=(path?:string)=>path?choices.get(path)?.():undefined;
export function observeDoor(path:string,redraw:()=>void){
  const source=sources.get(path);
  if(!source||choices.has(path))return;
  choices.set(path,()=>checking);
  void import("./level-store.js").then(m=>{
    checks.add(m.watchDoor(source.tag,read=>{choices.set(path,read);redraw();}));
  }).catch(()=>{
    choices.set(path,()=>({line:"Couldn’t check My Worlds. Reload to retry.",open:()=>undefined}));
    redraw();
  });
}
