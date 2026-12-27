import type { UiAction } from "nswp-sdk/ui";
import type { Recipe } from "./voxel/recipe.js";
import { layerTools } from "./layers-seeds.js";
import { layerEyes, layerNames, type LayerName } from "./layers-list.js";
import type { Ground, HeightChoice, LayerView, Place, Target } from "./layers-ground.js";
import type { GroundJob, GroundResult } from "./layers-worker.js";

type Host = {
  // A single local, editable revision. Dispose this panel on world change.
  source(): Recipe;
  selected(): readonly Target[];
  show(view: LayerView | undefined, hidden: ReadonlySet<LayerName>, original:LayerView|undefined, baseOnly:boolean): void;
  prepare?(view:LayerView, valid:()=>boolean):Promise<void>;
  start?(): boolean;
  finish?():void;
  point(at: Place): void;
  refresh(): void;
  say(words:string): void;
  review?(job:GroundJob):Promise<GroundResult>;
};

function workerReview(job:GroundJob) {
  return new Promise<GroundResult>((resolve,reject)=>{
    const w = new Worker(new URL("./layers-worker.js",document.baseURI),{type:"module"});
    const timer = setTimeout(fail,20000);
    function stop() { clearTimeout(timer); w.terminate(); }
    function fail() { stop(); reject(Error("Couldn't check this ground. Your work is unchanged.")); }
    w.onerror = w.onmessageerror = fail;
    w.onmessage = ({data})=>{
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    try { w.postMessage(job); } catch { fail(); }
  });
}

// The same actions for the wrist, desk and a local command adapter.
// Visibility is a drawing instruction only. It never filters recipe lists.
export function layerPanel(search:string, host:Host) {
  const tools = layerTools(search);
  if (!tools) return;
  const eyes=layerEyes();
  const hidden = new Set<LayerName>(), locked = new Set<LayerName>();
  const baseOnly=new URLSearchParams(search).get("groundTour")==="1";
  if(baseOnly)for(const layer of layerNames)if(layer!=="Ground")locked.add(layer);
  const actions: UiAction[] = [];
  const source = host.source();
  let current: LayerView | undefined, draft: GroundResult | undefined;
  let last: { view?:LayerView } | undefined;
  let ground:Ground | undefined, choices = new Map<string,HeightChoice>();
  let original:LayerView|undefined, focus:Place|undefined;
  let running=false, busy=false, gone=false, more=false, turn=0;
  const valid = () => !gone && source===host.source();
  const display = () => {
    host.show(draft?.preview.view ?? current,new Set(hidden),original,baseOnly);
    eyes.show(hidden);
    host.refresh();
  };
  const canEdit = (layer:LayerName) => valid() && !busy && !draft && !locked.has(layer);
  const concerns = () => draft?.preview.concerns ?? [];
  // One running job and at most one replacement. Each press chooses a
  // number immediately. A stale answer never reaches the scene.
  type Request={pick:Ground;modes:Map<string,HeightChoice>;ticket:number};
  let pending:Request|undefined;
  const pop=()=>{const job=pending;pending=undefined;return job;};
  async function preview(pick:Ground,modes=new Map<string,HeightChoice>()) {
    if(!valid()||locked.has("Ground"))return;
    if(!busy&&!draft&&host.start?.()===false)return;
    pending={pick,modes,ticket:++turn};
    busy=true;
    if(running){host.refresh();return;}
    running=true;
    if(focus)host.finish?.();
    focus=undefined;
    host.refresh();
    try {
      for(let job=pop();job && valid();job=pop()) {
        const {ticket,pick,modes}=job;
        const latest=()=>valid() && turn===ticket;
        try {
          const result=await (host.review??workerReview)({
            layers:1,source:current??original??source,ground:pick,choices:modes,locked:new Set(locked),
          });
          if(!valid())return;
          original??=result.before;
          if(!latest())continue;
          await host.prepare?.(result.preview.view,latest);
          if(!latest())continue;
          draft=result;
          ground=pick;
          choices=modes;
          display();
        } catch {
          if(latest())host.say("Couldn't show that ground. Your work is unchanged.");
        }
      }
    } finally {
      running=busy=false;
      if(valid()){
        if(!draft)host.finish?.();
        host.refresh();
      }
    }
  }
  function selection(){
    return focus?.target?[focus.target]:host.selected();
  }
  async function choose(mode:HeightChoice) {
    if(!draft||!ground)return;
    const next=new Map(choices);
    for(const item of selection()){
      if(locked.has(item.layer))return host.say("Unlock "+item.layer+" first.");
      next.set(item.id,mode);
    }
    if(!selection().length)return host.say("Choose something first.");
    await preview(ground,next);
  }
  function row(id:string,label:UiAction["label"],act:UiAction["act"],when:()=>boolean,extra:Partial<UiAction>={}) {
    actions.push({id:"fg-layers-"+id,label,section:"Layers",hidden:()=>!valid()||!when(),
      act:()=>{if(valid()&&when())return act();},...extra});
  }
  const home=()=>!busy&&!draft&&!more, reviewing=()=>!busy&&!!draft;
  // The guided comparison has repeatable hills. The usual brush and
  // regular Try new ground continue to draw their own numbers.
  let tourPick=source.seed;
  const another=()=>preview({seed:baseOnly?(++tourPick>>>0):tools.draw()},draft?new Map(choices):new Map());
  function finish(){
    ++turn;
    busy=false;
    pending=draft=focus=undefined;
    host.finish?.();
    display();
  }
  row("new","Try new ground",another,()=>home()&&!hidden.has("Ground")&&canEdit("Ground"),{tone:"primary"});
  row("closed",()=>hidden.has("Ground")?"Show Ground in Layers to try new hills.":"Unlock Ground in Layers to try new hills.",
    ()=>{},()=>home()&&(hidden.has("Ground")||locked.has("Ground")),{kind:"line"});
  row("another","Another",another,()=>busy||!!draft);
  row("take","Keep this",()=>{
    last={view:current};
    current=draft!.preview.view;
    finish();
  },reviewing,{tone:"primary"});
  row("leave","Go back",finish,()=>busy||!!draft);
  row("busy","Checking the ground…",()=>{},()=>busy,{kind:"line"});
  function undo(){
    if(!valid())return false;
    if(!draft&&!busy){
      if(!last)return false;
      current=last.view;
      last=undefined;
    }
    finish();
    return true;
  }
  row("undo","Undo",()=>{undo();},()=>home()&&!!last);
  function restore(){
    hidden.clear();
    current=last=undefined;
    tourPick=source.seed;
    finish();
  }
  // One Undo goes back one keep. The untouched table must still be
  // reachable when a second Keep has passed that single history slot.
  row("original","Return to original",restore,()=>home()&&!!current&&(!last||!!last.view));
  row("tour","Only the hills change. Everything you made stays at its original height.",
    ()=>{},()=>baseOnly&&home(),{kind:"line"});

  function where(p:Place){
    const z=p.z<-2000?"north":p.z>2000?"south":"";
    const x=p.x<-2000?"west":p.x>2000?"east":"";
    return z+x||"centre";
  }
  for(let i=0;i<3;i++){
    let place=0;
    row("issue-"+i,()=>{
      const issue=concerns()[i];
      return issue?issue.words+" · "+where(issue.places[place%issue.places.length]!):"";
    },()=>{
      const places=concerns()[i]!.places;
      focus=places[place++%places.length]!;
      host.point(focus);
      host.refresh();
    },()=>reviewing()&&!!concerns()[i]&&!focus);
  }
  row("follow","Lift it with the ground",()=>choose("follow"),()=>!baseOnly&&reviewing()&&!!focus?.target);
  row("stay","Leave it",()=>{host.finish?.();focus=undefined;host.refresh();},()=>reviewing()&&!!focus);
  row("note","For this visit. Editing or leaving the table ends the preview.",()=>{},()=>!!current||!!draft,{kind:"line"});
  row("layers","Layers",()=>{more=true;host.refresh();},home);
  row("title",baseOnly?"Layers · Show or hide parts of the table.":"Layers · Locks hold things in place while you try new ground.",()=>{},()=>more,{kind:"line"});
  row("back","‹ Ground",()=>{more=false;host.refresh();},()=>more);
  for(const layer of layerNames){
    const name=layer.toLowerCase();
    row(name+"-eye",()=> (hidden.has(layer)?"👁 Show ":"👁 Hide ")+layer,()=>{
      if(hidden.has(layer))hidden.delete(layer);else hidden.add(layer);
      display();
    },()=>more,{on:()=>!hidden.has(layer)});
    row(name+"-lock",()=> (locked.has(layer)?"🔒 Unlock ":"🔓 Lock ")+layer,()=>{
      if(locked.has(layer))locked.delete(layer);else locked.add(layer);
      host.refresh();
    },()=>more&&!baseOnly,{on:()=>locked.has(layer)});
  }
  return {actions,canEdit,preview,undo,attach:eyes.attach,
    get canUndo(){return !!last||!!draft||busy;},
    restore,get active(){return busy||!!draft||!!current||!!hidden.size;},
    dispose(){gone=true;turn++;pending=draft=current=last=original=undefined;eyes.show(new Set());}};
}
