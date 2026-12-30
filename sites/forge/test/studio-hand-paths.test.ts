import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import { Workbench } from "../src/studio-bench.js";
import { studioKeys } from "../src/studio-keys.js";
import { studioGroups } from "../src/studio-panel.js";
import { layout } from "../src/studio-layout.js";
import { Wrist } from "../src/wrist.js";
import { blank, rows } from "../src/studio-tree.js";
import { draftKey, finishes, decodeDraft, type Model } from "../src/studio-model.js";
import { assetId, putModel } from "../src/studio-assets.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { formatNeeded } from "../src/voxel/recipe.js";

// The Library build which already writes furniture into worlds. No fittings trial.
vi.hoisted(() => {
  vi.stubGlobal("__studioSelect", true);
  vi.stubGlobal("__roomFittings", false);
  vi.stubGlobal("__forgeLibrary", true);
  vi.stubGlobal("__libraryShelf", [{ hash: "shelf" }]);
});
afterEach(() => vi.unstubAllGlobals());

function stand() {
  const saved = new Map<string,string>(), said:string[] = [];
  vi.stubGlobal("localStorage", {getItem:(k:string)=>saved.get(k) ?? null, setItem:(k:string,v:string)=>saved.set(k,v)});
  const blockout = {state:studio()};
  const pose = {x:0,y:0,z:0,yaw:0,scale:100};
  const f = {panel:"studio", inXR:false, studioShell:true, headset:new EventTarget(), group:new T.Group(),
    view:{active:true}, mode:"off", pen:{enabled:false,reviews:{open:false}}, editorCamera:new T.PerspectiveCamera(), blockout,
    warning:(s:string)=>{throw Error(s);}, refuse:(s:string)=>{throw Error(s);}, closeStudio(){},
    placeModel(m:Model){blockout.state.models=putModel(blockout.state.models,m,{...pose,x:(blockout.state.models?.[0].poses.length??0)*200});},
    change:async (next:Studio,visit?:(redo:boolean)=>void)=>{blockout.state=next;visit?.(true);}};
  const kit = {scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){},say:(s:string)=>said.push(s)}};
  const b = new Workbench(f as never,kit as never), d=b.draft;
  const wrist = new Wrist(Object.assign(f,{bench:b}) as never);
  Object.assign(f,{wrist});
  const actions:UiAction[]=[];
  b.actions(a=>actions.push(a));
  const list=[...wrist.navigation(),...wrist.rows(...actions)];
  const row=(key:string)=>list.find(a=>a.id==="fg-"+(key.startsWith("wrist-")?"":"studio-")+key)!;
  function press(key:string,value?:string){
    const a=row(key);
    expect(a,key).toBeDefined();
    expect(a.hidden?.(),key).toBeFalsy();
    a.act(value);
  }
  const choose=(index:number,more=false)=>b.pickRow(rows(d.model).filter(r=>r.part)[index],more);
  const undo=(redo=false)=>{d.history(redo);b.update();};
  const xr=()=>{f.inXR=true;wrist.open();b.frame();};
  b.frame();
  press("new");
  return {b,d,f,kit,said,saved,press,row,choose,undo,xr,actions,blockout};
}

function copies() {
  const s=stand();
  for(let n=0;n<10;n++)s.press("place");
  const asset=s.blockout.state.models![0];
  s.b.editCopy(asset);
  s.b.update();
  s.press("pick-finish","3");
  return {...s,asset};
}

it("links all ten copies through a pending save, more edits, Studio Undo and world Undo",async()=>{
  const {press,blockout,f,d,asset,undo,row}=copies();
  let apply!:(redo:boolean)=>void;
  f.change=async(next,visit)=>{
    await Promise.resolve();
    apply=redo=>{blockout.state.models=redo?next.models:[asset];visit?.(redo);};
    apply(true);
  };
  const iron=assetId(d.model);
  press("world-save");
  press("pick-finish","1");
  await Promise.resolve();
  expect(blockout.state.models![0].poses).toEqual(asset.poses);
  expect(d.source).toBe(iron);
  undo();
  expect(row("world-save").hidden!()).toBe(true);
  undo();
  expect(d.model).toEqual(asset.model);
  expect(row("world-save").hidden!()).toBe(false);
  apply(false);
  expect(d.source).toBe(asset.hash);
  apply(true);
  undo(true);
  expect(d.source).toBe(iron);
});

it("does not confirm a refused world change or disconnect the retry",async()=>{
  const {press,f,d,said,asset,row}=copies();
  f.change=async()=>{};
  press("world-save");
  await Promise.resolve();
  expect(said).not.toContain("Saved into the world.");
  expect(d.source).toBe(asset.hash);
  expect(row("world-save").hidden!()).toBe(false);
});

it("opens identical geometry as a different model and undoes the name and copy link together",()=>{
  const {d,b,press,undo}=stand();
  b.editCopy({model:blank(),hash:assetId(blank()),poses:[]});
  d.rename("Jug");
  const before=d.line;
  press("new");
  expect(d.name).toBe("");
  undo();
  expect([d.name,d.source,d.line]).toEqual(["Jug",assetId(blank()),before]);
  undo(true);
  expect([d.name,d.source]).toEqual(["",""]);
});

it.each(["add","pick-part"])("targets only the requested part after a multiple selection and %s",key=>{
  const {d,choose,press,undo}=stand();
  press("new-Cylinder");press("new-Ring");
  choose(0);choose(1,true);
  expect(d.members).toHaveLength(2);
  press(key,key==="pick-part"?"2":undefined);
  const before=JSON.stringify(d.model);
  press("pick-finish","3");
  expect(d.model.parts.filter(p=>p.finish==="Iron")).toEqual([d.part]);
  undo();
  expect(JSON.stringify(d.model)).toBe(before);
});

it("lets go with Escape at the desk without deleting anything or spending Undo",()=>{
  const {f,kit,press,choose,d}=stand();
  press("new-Box"); choose(0); choose(1,true);
  const events=new EventTarget();
  vi.stubGlobal("HTMLElement",class {});
  vi.stubGlobal("matchMedia",()=>({matches:true,addEventListener(){}}));
  vi.stubGlobal("addEventListener",events.addEventListener.bind(events));
  studioKeys(kit as never,f as never);
  const depth=d.past.length;
  const esc=()=>events.dispatchEvent(Object.assign(new Event("keydown",{cancelable:true}),{code:"Escape"}));
  expect(esc()).toBe(false);
  expect([d.selection.depth,d.selection.extra,d.past.length]).toEqual([0,[],depth]);
  expect(esc()).toBe(true);
});

it("adds a second part with A/X and groups it from the wrist, then ungroups",()=>{
  const {b,d,xr,press}=stand();
  press("new-Box"); b.look("front"); xr();
  const mesh=b.view!.parts.meshes[0];
  mesh.updateWorldMatrix(true,false);
  const at=(z:number)=>mesh.localToWorld(new T.Vector3(0,0,z));
  b.pick(new T.Raycaster(at(3),at(0).sub(at(3)).normalize()),-1,true);
  press("wrist-groups"); press("group-make");
  expect(d.part.path).toHaveLength(1);
  expect(d.members).toHaveLength(2);
  press("group-split");
  expect(d.model.parts.every(p=>!p.path)).toBe(true);
});

it("offers the thirteen furniture finishes beside the original five, preserving the narrow geometry limits",()=>{
  const {d,b,actions,press,saved,xr,blockout}=stand();
  const items=actions.filter(a=>!a.hidden?.()).map(a=>({...a,label:typeof a.label==="function"?a.label():a.label,on:a.on?.()})) as unknown as UiItemView[];
  const contains=(i:UiItemView)=>i.id==="fg-studio-pick-finish";
  expect(layout(items,d,b.selectionSize).folds.flatMap(f=>f.items).some(contains)).toBe(true);
  expect(studioGroups(items).flatMap(([,rows])=>rows).some(contains)).toBe(true);
  expect(finishes).toHaveLength(18);
  for (const [i,name] of finishes.entries()) {
    press("pick-finish",String(i));
    expect(d.finish).toBe(name);
  }
  press("save");
  const raw=saved.get(draftKey)!;
  expect(JSON.stringify(decodeDraft(raw))).toBe(raw);
  expect(()=>decodeDraft(raw.replace('"width":100','"width":700'))).toThrow();
  press("new");press("load");press("place");
  expect(formatNeeded(blockout.state)).toBe(35);
  xr();press("wrist-finish");
  for(const [i,name] of finishes.entries()){
    press("finish-"+i);
    expect(d.finish).toBe(name);
  }
});

it("walks the phone sheet from Mark through group finish and a single loop cut",()=>{
  const {actions,d,f,press,undo}=stand();
  f.studioShell=false;
  const tap=(id:string,value?:string)=>{
    const visible=actions.filter(a=>!a.hidden?.()) as unknown as UiItemView[];
    expect(studioGroups(visible).flatMap(([,items])=>items.map(i=>i.id))).toContain("fg-studio-"+id);
    press(id,value);
  };
  tap("add");tap("group-mark");tap("pick-part","0");tap("group-join");
  tap("pick-finish","17");
  expect(d.members.map(p=>p.finish)).toEqual(["Linen","Linen"]);
  undo();
  expect(d.members.map(p=>p.finish)).toEqual(["Porcelain","Brass"]);
  tap("group-part");tap("mesh-Edge");
  const before=JSON.stringify(d.model);
  tap("mesh-cut");
  expect(JSON.stringify(d.model)).not.toBe(before);
  undo();
  expect(JSON.stringify(d.model)).toBe(before);
});

it("keeps a late world save on its original drawing through a switch and Undo",async()=>{
  const {d,press,f,blockout,asset,undo}=copies();
  f.change=async(next,visit)=>{await Promise.resolve();blockout.state=next;visit?.(true);};
  const saved=assetId(d.model);
  press("world-save");
  press("new");
  await Promise.resolve();
  expect(d.source).toBe("");
  undo();
  expect(d.source).toBe(saved);
  expect(blockout.state.models![0].poses).toEqual(asset.poses);
});

it.each([true,false])("follows a co-op save only when its replacement arrives (accepted %s)",async accepted=>{
  const {f,press,b,d,asset,blockout,said}=copies();
  const team={active:true,waits:false};
  Object.assign(f,{team});
  let pending!:Studio;
  f.change=async next=>{team.waits=true;pending=next;}; // proposals have no local Undo callback
  const hash=assetId(d.model);
  press("world-save");
  await Promise.resolve();
  b.frame();
  expect(said).not.toContain("Saved into the world.");
  expect(d.source).toBe(asset.hash);
  press("pick-finish","1");
  if(accepted)blockout.state=pending;
  team.waits=false;
  b.frame();
  expect(d.source).toBe(accepted?hash:asset.hash);
});
