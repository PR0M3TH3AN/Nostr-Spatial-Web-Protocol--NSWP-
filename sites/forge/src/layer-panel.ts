import type { UiAction } from "nswp-sdk/ui";
import type { Recipe } from "./voxel/recipe.js";
import { layerTools } from "./layers-seeds.js";
import { layerEyes, layerNames, suggested, type LayerName } from "./layers-list.js";
import type { Ground, HeightChoice, LayerView, Place, Target } from "./layers-ground.js";
import type { GroundJob, GroundResult } from "./layers-worker.js";

type Host = {
  // A single local, editable revision. Dispose this panel on world change.
  source(): Recipe;
  selected(): readonly Target[];
  show(view: LayerView | undefined, hidden: ReadonlySet<LayerName>): void;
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
  const actions: UiAction[] = [];
  const source = host.source();
  let current: LayerView | undefined, draft: GroundResult | undefined;
  let last: { view?:LayerView } | undefined;
  let ground:Ground | undefined, choices = new Map<string,HeightChoice>();
  let busy = false, gone = false, issue = 0, place = 0;
  const valid = () => !gone && source===host.source();
  const display = () => {
    host.show(draft?.preview.view ?? current,new Set(hidden));
    eyes.show(hidden);
    host.refresh();
  };
  const canEdit = (layer:LayerName) => valid() && !busy && !draft && !locked.has(layer);
  const concerns = () => draft?.preview.concerns ?? [];
  async function preview(pick:Ground, modes = new Map<string,HeightChoice>()) {
    if (!valid() || busy || locked.has("Ground")) return;
    busy=true;
    host.refresh();
    try {
      const result = await (host.review ?? workerReview)({
        layers:1,source:draft?.before ?? current ?? source,ground:pick,choices:modes,locked:new Set(locked),
      });
      if (!valid()) return;
      draft=result;
      ground=pick;
      choices=modes;
      issue=place=0;
      display();
    } catch(e) {
      if (valid()) host.say((e as Error).message);
    } finally {
      busy=false;
      if (valid()) host.refresh();
    }
  }
  const choose = async (mode:HeightChoice) => {
    if (!draft || !ground) return;
    const selection=host.selected();
    if (!selection.length) return host.say("Point at something first.");
    const next=new Map(choices);
    for (const item of selection) {
      if (locked.has(item.layer)) return host.say("Unlock "+item.layer+" first.");
      next.set(item.id,mode);
    }
    await preview(ground,next);
  };
  function row(id:string,label:UiAction["label"],act:UiAction["act"],when:()=>boolean,extra:Partial<UiAction>={}) {
    actions.push({id:"fg-layers-"+id,label,section:"Layers",hidden:()=>!valid() || !when(),
      act:()=>{if(valid() && when()) return act();},...extra});
  }
  const home=()=>!busy && !draft, reviewing=()=>!busy && !!draft;
  for (const layer of layerNames) {
    const name=layer.toLowerCase();
    row(name+"-eye",()=> (hidden.has(layer)?"👁 Show ":"👁 Hide ")+layer,()=>{
      if (hidden.has(layer)) hidden.delete(layer); else hidden.add(layer);
      display();
    },home,{on:()=>!hidden.has(layer)});
    row(name+"-lock",()=> (locked.has(layer)?"🔒 Unlock ":"🔓 Lock ")+layer,()=>{
      if (locked.has(layer)) locked.delete(layer); else locked.add(layer);
      host.refresh();
    },home,{on:()=>locked.has(layer)});
  }
  row("note","Changes to layers last for this visit.",()=>{},home,{kind:"line"});
  row("new","New ground",()=>preview({seed:tools.draw()}),()=>canEdit("Ground"));
  row("busy","Checking the ground…",()=>{},()=>busy,{kind:"line"});
  row("issue",()=>concerns()[issue]?.words ?? "No problems found in the places checked",()=>{},reviewing,{kind:"line"});
  row("show","Show me",()=>{
    const group=concerns()[issue]!;
    host.point(group.places[place]!);
    place=(place+1)%group.places.length;
  },()=>reviewing() && !!concerns().length);
  row("next",()=> "Next · "+(issue+1)+" of "+concerns().length,()=>{
    issue=(issue+1)%concerns().length;
    place=0;
    host.refresh();
  },()=>reviewing() && concerns().length>1);
  function selectedMode(mode:HeightChoice) {
    if (!draft) return false;
    const selection=host.selected();
    return !!selection.length && selection.every(({id,layer,soil})=>
      (locked.has(layer) ? "stay" : draft!.preview.view.heights.get(id) ?? suggested(id,soil))===mode);
  }
  row("stay","Stay at this height",()=>choose("stay"),reviewing,{on:()=>selectedMode("stay")});
  row("follow","Follow the ground",()=>choose("follow"),reviewing,{on:()=>selectedMode("follow")});
  row("take","Take it",()=>{
    last={view:current};
    current=draft!.preview.view;
    draft=undefined;
    display();
  },reviewing,{tone:"primary"});
  row("leave","Leave it",()=>{ draft=undefined; display(); },reviewing);
  row("undo","Undo",()=>{ current=last!.view; last=undefined; display(); },()=>home() && !!last);
  return {actions,canEdit,preview,attach:eyes.attach,dispose(){
    gone=true;
    draft=current=last=undefined;
    eyes.show(new Set());
  }};
}
