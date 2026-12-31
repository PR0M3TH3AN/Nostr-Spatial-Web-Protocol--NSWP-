import type {WorldKit} from "../../shared/world.js";
import {worldSigner,refusedForNow} from "nswp-sdk/three";
import {account,Cloud} from "./cloud.js";
import {device,near} from "./device.js";
import {Library,merge,mergeMarks,localPrefix,title,thumbnail,checked,type Entry} from "./library.js";
import {Signings,Unsent} from "./sending.js";
import {stateRoot,type Recipe} from "./voxel/recipe.js";
import {openOwnPage} from "./dev-way.js";
import {LevelMenu,levelId,levelRows,when,type Level,type Shelf} from "./save-level.js";
import {editPath,fromLevel,type Destination} from "./level-link.js";

const who=()=>account(worldSigner());
const check=(owner:string)=>{if(owner!==who())throw Error("Account changed. Open My Worlds again.");};

async function read(owner:string,tag:string):Promise<Shelf>{
  check(owner);
  const lib=new Library(device,owner);
  await device.prepare(lib.prefix);
  check(owner);
  const cloud=new Cloud(worldSigner());
  const remote=await cloud.index().catch(()=>undefined);
  check(owner);
  return {rows:levelRows(tag,merge(lib.list(),remote??[]),mergeMarks(lib.marks(),cloud.marks)),online:!!remote};
}

// Use the same account lock, library transaction, verified save and limits as My
// Worlds, without claiming the editor's last drawing, queue or cleanup slots.
async function create(owner:string,level:Level,emitted:Recipe,still:()=>boolean,online:boolean){
  const recipe=checked(emitted),root=await stateRoot(recipe);
  const lib=new Library(device,owner),world=levelId(level.tag);
  const guard=()=>{
    check(owner);
    if(!still())throw Error("Review the account again.");
  };
  const write=async()=>{
    guard();
    await near.ready;
    const fresh=await read(owner,level.tag);
    guard();
    if(fresh.rows.length)throw Error("A copy already exists. Check My Worlds again.");
    const waiting=new Unsent(near,lib.prefix+"sending");
    if(waiting.all().some(s=>fromLevel(level.tag,s.info.world)))throw Error("A copy is waiting in My Worlds.");
    const info={name:title(level.name),world,root,date:Date.now(),seed:recipe.seed,count:recipe.edits.length,parent:null,thumb:thumbnail([],recipe)};
    const claim=(rows:Entry[])=>{
      guard();
      if(rows.some(r=>fromLevel(level.tag,r.world)&&r.world!==world))throw Error("Another page saved it. Check My Worlds again.");
    };
    await lib.put(info,recipe,false,undefined,claim);
    guard();
    if(!online||!fresh.online)return info;
    const cloud=new Cloud(worldSigner());
    cloud.signings=new Signings(near,localPrefix(owner)+"signed");
    cloud.slow=refusedForNow;
    // No cleanup device or shared pending queue. An account refusal leaves the
    // verified local version available for Save to account in the editor.
    const saved=await cloud.save({info,recipe},[]).catch(()=>undefined);
    guard();
    const row=saved?.find(r=>r.world===world&&r.root===root&&r.event);
    if(!row)return info;
    try{await lib.put(row,undefined,false,undefined,claim);}catch{ /* Confirmed by Cloud.save. */ }
    return row;
  };
  return navigator.locks?navigator.locks.request("forge-account:"+owner,{signal:AbortSignal.timeout(15000)},write):write();
}

const watchers=new Map<string,()=>void>();
export function watchDoor(tag:string,publish:(read:()=>Destination|undefined)=>void){
  let version=0,owner:string|null=null,choice:Destination|undefined;
  const offer=()=>owner===who()?choice:undefined;
  const refresh=async()=>{
    const n=++version,key=owner=who();
    choice={line:"Checking My Worlds…",open:()=>undefined};
    if(!key){
      await worldSigner().whenAnswered(4000);
      if(n!==version)return;
      if(who())return void refresh();
      choice=undefined;
    }
    publish(offer);
    if(!key)return;
    const shelf=await read(key,tag).catch(()=>undefined);
    if(version!==n||key!==who())return;
    const rows=shelf?.rows??[],row=rows[0];
    if(!shelf||!row&&!shelf.online)choice={line:"Couldn’t check account. Press to retry.",open:()=>{void refresh();return undefined;}};
    else if(rows.length>1)choice={
      line:"Choose your copy by date in the door list.",open:()=>undefined,
      copies:rows.map(r=>({label:r.name+" · "+(!shelf.online||!r.event?"On this device · ":"")+when(r.date),open:()=>editPath(key,r,tag,true)})),
    };
    else if(row)choice={
      line:(shelf.online&&row.event?"Yours, saved ":"On this device · ")+when(row.date),
      open:()=>editPath(key,row,tag),
    };
    else choice=undefined;
    publish(offer);
  };
  watchers.set(tag,()=>void refresh());
  worldSigner().onChange(()=>{if(who()!==owner)void refresh();});
  window.addEventListener("pageshow",e=>{if(e.persisted)void refresh();});
  void refresh();
  return ()=>void refresh();
}

export function levelControls(kit:WorldKit,level:Level,recipe:Recipe,section:string){
  const signer=worldSigner(),c=kit.controls;
  let key=who();
  const menu=new LevelMenu(level,{
    who,name:()=>signer.name,redraw:()=>c.add(),
    login(){
      if(signer.guest){
        if(!c.run("sign-in-from-phone")&&!signer.unlock())c.say("Open BitPortal to sign in.");
      }else if(!c.run("signer"))c.say("Open BitPortal to sign in.");
    },
    read:owner=>read(owner,level.tag),
    async save(owner,still,online){
      const row=await create(owner,level,recipe,still,online);
      watchers.get(level.tag)?.();
      return row;
    },
    open(owner,row,chosen){
      try{check(owner);openOwnPage(editPath(owner,row,level.tag,chosen),!!kit.editorXR?.()?.isPresenting);}
      catch{c.say("Couldn’t open your copy. Open it in My Worlds.");}
    },
    original:()=>kit.closeEditor?.(),
  });
  c.add(...menu.rows(section));
  signer.onChange(()=>{if(key!==who()){key=who();void menu.refresh();}});
  void menu.refresh();
}
