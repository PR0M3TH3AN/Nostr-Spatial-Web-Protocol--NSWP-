import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { Ray, Vector3 } from "three";
import { Wrist } from "../src/wrist.js";
import { Forge } from "../src/forge.js";
import { Blockout } from "../src/blockout.js";
import { withTypedRows, isExactRow } from "../src/slider-steps.js";
import { pressBeside } from "../src/press-beside.js";
import * as ux from "../src/ux-fixes.js";

const source = (file:string) => readFileSync(new URL("../src/"+file+".ts",import.meta.url),"utf8");
const original = ux.uxFixes.open;
beforeEach(()=>{ ux.uxFixes.open=true; });
afterEach(()=>{ ux.uxFixes.open=original; vi.unstubAllGlobals(); });

it("Entities on the arm puts the previous tool away without arming the entrance",()=>{
  const spawn=vi.fn(), off=vi.fn();
  const f={panel:"build",previewMode:{},previewEntrance:vi.fn(),inXR:true,blockout:{tool:"wall"},closeStudio(){},setMode:off} as unknown as Forge;
  const wrist=new Wrist(f);
  wrist.shortcuts([{id:"fg-spawn",label:"Place start",act:spawn}],()=>false).find(a=>a.id==="arm-entities")!.act();
  expect(spawn).not.toHaveBeenCalled();
  expect(off).toHaveBeenCalledWith("off");
  expect(f.panel).toBe("entities");
});

it("Undo restores a deleted path, replaces the old note and names Redo",async()=>{
  const clear=vi.fn(),say=vi.fn(),before={blocks:[{type:"floor",sketch:{width:1600}}]},after={blocks:[]};
  const f=Object.assign(Object.create(Forge.prototype),{kit:{controls:{say,add(){}}},pen:{enabled:false},blockout:{penFace:{back:()=>false}},cursor:1,requested:0,
    editFeedback:{clear},changes:[{at:0,before,after}],displayed:{history:[]},stepLayout:async()=>true,refused:{n:0}});
  Object.defineProperty(f,"ready",{value:true});
  await f.undo();
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/undone.*delet.*path/i));
  expect(clear).toHaveBeenCalledOnce();
  expect(f.historyHint(true)).toMatch(/redo.*delet.*path/i);
  await f.redo();
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/redone.*delet.*path/i));
  f.stepLayout=async()=>false;
  await f.undo();
  expect(say).toHaveBeenCalledTimes(2);
  expect(clear).toHaveBeenCalledTimes(2);
});

it("every row folded by name is a field beside its own slider, including new lookalikes",()=>{
  const actions=["fg-exact","fg-plant-exact","fg-new-exact","fg-X-exact"].map(id=>({id,label:id,act(){}}));
  const rows=withTypedRows([...actions,{id:"orphan-exact",kind:"field",label:"orphan",act(){}},
    {id:"fg-Y",kind:"slider",label:"Y",slider:{value:()=>1,max:()=>4},act(){}}],()=>true);
  const hidden=rows.filter(r=>isExactRow(r.id,r,id=>rows.find(p=>p.id===id)));
  expect(hidden.map(r=>r.id)).toEqual(["fg-Y-exact"]);
  for(const row of hidden){
    expect(row.kind).toBe("field");
    expect(rows[rows.indexOf(row)-1]?.slider).toBeDefined();
  }
  expect(pressBeside("fg-exact")).toBe(false);
});

it("the room preview gives the minimum before release and a valid size when reached",()=>{
  const p={type:"room",w:2000,d:4000,h:3000};
  const b=Object.assign(Object.create(Blockout.prototype),{pending:p,penFace:{},handles:{},tool:"room"});
  expect(b.dimensions).toContain("3 × 3 m");
  p.w=3000;
  expect(b.dimensions).toContain("3 × 4 × 3 m");
  expect(ux.noticeAt(990,735,1000,800,260,54,700)).toMatchObject({left:expect.any(Number)});
  const pos=ux.noticeAt(990,735,1000,800,260,54,700);
  expect(pos.left+260).toBeLessThan(1000);
  expect(pos.top+54).toBeLessThan(700);
});

it("Select on a pond directs the person to Water without changing the ground",()=>{
  const say=vi.fn(),which=vi.fn(()=>({kind:"lake",x:0,z:0}));
  const hit=vi.fn(()=>new Vector3(1,3,2));
  const b={tool:"select",begin:()=>false,water:{which,hit},penFace:{},ray:new Ray(),pointsAtWater:Blockout.prototype.pointsAtWater};
  const f=Object.assign(Object.create(Forge.prototype),{elevation:{},pen:{},recipe:()=>({}),building:null,blockout:b,kit:{controls:{say,add(){}}},note(){}});
  Object.defineProperty(f,"ready",{value:true});
  f.begin(new Vector3(0,2,0),"mouse");
  expect(say).toHaveBeenCalledWith(expect.stringContaining("Water"));
  expect(which).toHaveBeenCalledWith(1000,3000,2000);
  expect(b.tool).toBe("select");
});

it("keeps a dry tap dry and leaves the chooser and legacy picker alone",()=>{
  const which=vi.fn(),hit=vi.fn();
  const b={tool:"select",begin:()=>false,water:{which,hit},ray:new Ray(),penFace:{},pointsAtWater:Blockout.prototype.pointsAtWater};
  const say=vi.fn(),display=vi.fn();
  const f=Object.assign(Object.create(Forge.prototype),{elevation:{},pen:{},recipe:()=>({}),building:null,blockout:b,
    editFeedback:{point(){},clear(){},display},kit:{controls:{say,add(){}}},note(){}});
  Object.defineProperty(f,"ready",{value:true});
  f.begin(new Vector3(1,2,3),"mouse");
  expect(which).toHaveBeenCalledWith(1000,2000,3000,true);
  expect(display).not.toHaveBeenCalled();
  expect(say).toHaveBeenCalledWith("Selection cleared");
  ux.uxFixes.open=false;
  f.begin(new Vector3(1,2,3),"mouse");
  expect(hit).toHaveBeenCalledOnce();
});

it("3D startup failure offers recovery outside the canvas",()=>{
  const actions=ux.startupHelp(new Error("Error creating WebGL context."));
  expect(actions.title).toContain("3D");
  expect(actions.retry).toBe("Try again");
  expect(actions.exit).toBeTruthy();
  expect(source("main")).toContain("showStartupHelp");
});

it("the preview clears the rail and inspector and stays scoped to preview",()=>{
  expect(ux.hudPreviewStyle).toContain("[data-preview]");
  expect(ux.hudPreviewStyle).toMatch(/left:\s*188px/);
  expect(ux.hudPreviewStyle).toContain("right:");
  expect(source("below-tools")).toContain("hudPreviewStyle");
});

it("the first stroke covers the tool, Undo, actual save state and permanent dismissal",()=>{
  const store=new Map<string,string>();
  vi.stubGlobal("localStorage",{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)});
  const tip=ux.strokeTip();
  tip.start();
  expect(tip.words("Not kept")).toMatch(/Raise.*Undo.*Not kept/);
  tip.dismiss();
  const again=ux.strokeTip();
  again.start();
  expect(again.words("Only on this device")).toBe("");
});

import { armWorkspace } from "../src/arm-workspace.js";
import { worldsSheet } from "../src/worlds-sheet.js";
import type { UiSectionView, UiAction } from "nswp-sdk/ui";
import { readdirSync } from "node:fs";
import { ArrivalMarkers } from "../src/markers.js";
import { Group } from "three";
import { defaultEntrance, type ArrivalCheck } from "../src/entities.js";

it("renders independent ray targets for private copy, exact plant, place start and the number box",()=>{
  vi.stubGlobal("Path2D",class {});
  const g=new Proxy({measureText:()=>({width:10})},{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const f={panel:"entities",mode:"off",blockout:{tool:null,alignment:{mode:"Magnet"}},view:{active:true},previewMode:{mode:"game"}} as unknown as Forge;
  const items=[{id:"fg-exact",kind:"copy"},{id:"fg-plant-exact",kind:"button"},{id:"fg-spawn",kind:"button"},
    {id:"fg-example",kind:"slider",slider:{value:()=>5,max:()=>10,text:()=>"5"}},
    {id:"fg-example-exact",kind:"field"}].map(i=>({...i,label:i.id}));
  for(const sheet of [worldsSheet("worlds"),armWorkspace(f,false)]){
    const {rows}=sheet.draw(g,{items} as unknown as UiSectionView,"",0,()=>({left:0,wide:1}));
    for(const item of items)expect(rows.filter(r=>r.id==="act:"+item.id),item.id).toHaveLength(1);
    const [slider,number]=items.slice(-2).map(i=>rows.find(r=>r.id==="act:"+i.id)!);
    expect(slider.y).toBe(number.y);
    expect(slider.x+slider.w).toBeLessThanOrEqual(number.x);
  }
});

it("lists every literal suffix collision and verifies the generated companion of every named slider",()=>{
  const dir=new URL("../src/",import.meta.url);
  const literals=new Set<string>();
  for(const file of readdirSync(dir).filter(s=>s.endsWith(".ts"))){
    for(const [,id] of source(file.slice(0,-3)).matchAll(/["'` ]((?:fg|forge)-[\w-]+)["'`]/g))literals.add(id);
  }
  const ids=[...literals].sort();
  const names=ids.filter(k=>k.endsWith("-exact"));
  expect(names).toContain("fg-plant-exact");
  expect(names).toContain("fg-exact");
  // Feed every possible stem through the production generator, plus every actual literal collision as an action.
  const rows=withTypedRows(ids.map((id):UiAction=>({id,label:id,act(){},...(!id.endsWith("-exact")&&!literals.has(id+"-exact")?
    {kind:"slider",slider:{value:()=>1,max:()=>4}}:{})})),()=>true);
  const byId=new Map(rows.map(r=>[r.id,r]));
  const hidden=rows.filter(r=>isExactRow(r.id,r,key=>byId.get(key)));
  expect(hidden.map(r=>r.id)).toEqual(rows.filter(r=>r.slider).map(r=>r.id+"-exact"));
  for(const field of hidden){
    expect(field.kind).toBe("field");
    expect(byId.get(field.id.slice(0,-6))?.slider).toBeDefined();
  }
});

// The inventory is local audit evidence. Keep the generated and literal checks
// above running even on checkouts that do not include the audit.
const inventory = new URL("../../../AUDIT.json",import.meta.url);
it.runIf(existsSync(inventory))("enumerates the arm filter against all registered audit rows",()=>{
  const entries: {id:string;kind:string;parent?:string}[]=JSON.parse(readFileSync(inventory,"utf8")).entries;
  const rows=entries.map(e=>({...e,slider:e.kind==="slider"?{}:undefined}));
  const byId=new Map(rows.map(r=>[r.id,r]));
  const folded=rows.filter(r=>isExactRow(r.id,r,id=>byId.get(id)));
  expect(folded.map(r=>r.id)).toEqual(rows.filter(r=>r.parent && r.id===r.parent+"-exact").map(r=>r.id));
  expect(folded.length).toBeGreaterThan(0);
  for(const r of folded){
    expect(r.kind,r.id).toBe("field");
    expect(byId.get(r.parent!)?.kind,r.id).toBe("slider");
  }
});

it("marks the saved entrance while the new one moves, then removes the extra ring",()=>{
  const group=new Group(), markers=new ArrivalMarkers(group);
  const check={spots:Array.from({length:8},()=>({x:0,z:0,y:3200}))} as unknown as ArrivalCheck;
  markers.show(defaultEntrance,check);
  markers.show({...defaultEntrance,x:5000},check,defaultEntrance);
  const old=group.getObjectByName("forge-previous-start")!;
  expect(old.visible).toBe(true);
  expect(old.position.y).toBeCloseTo(3.26);
  markers.show(defaultEntrance,check);
  expect(old.visible).toBe(false);
});

import { opening } from "../src/opening.js";
import type { Keeping } from "../src/kept-bar.js";
import type { Said } from "../src/standing.js";

it("keeps an unavailable world distinct from a device draft until an edit or a different world",async()=>{
  const opened=await opening(new URL("https://example.invalid/?root=missing"));
  expect(opened.from).toBe("recovery");
  let recipe=opened.recipe;
  const local:Said={name:"Monday evening",line:"Only on this device",more:"Browser storage",warn:false,presses:["sign-in"]};
  const original:Keeping={said:()=>local,untold:()=>true,tell:()=>local.more,press:vi.fn(),picture:()=>null,part:()=>undefined};
  const f={recipe:()=>recipe,keeping:original};
  ux.installRecoveryNotice(f,opened.refused!);
  expect(f.keeping.said()?.name).toMatch(/didn.t open/i);
  expect(f.keeping.said()?.line).toMatch(/temporary.*new save/i);
  expect(f.keeping.said()?.more).toContain(opened.refused);
  expect(f.keeping.said()?.presses).toEqual([]);
  expect(f.keeping.untold()).toBe(false);
  expect(original.press).not.toHaveBeenCalled();
  recipe=structuredClone(opened.recipe);
  expect(f.keeping.said()).toBe(local);
  expect(f.keeping.untold()).toBe(true);
  expect(source("main")).toContain("installRecoveryNotice");
});

it("respects disabled fixes, newer-format explanations and urgent storage warnings",()=>{
  const reason="This world needs a newer Forge.";
  const warning:Said={name:"Draft",line:"Not kept",more:"Download a copy",warn:true,presses:["download"]};
  let current=warning;
  const original:Keeping={said:()=>current,untold:()=>true,tell:()=>current.more,press:vi.fn(),picture:()=>null,part:()=>undefined};
  const f={recipe:()=>({}),keeping:original};
  const one={}; f.recipe=()=>one;
  ux.uxFixes.open=false;
  ux.installRecoveryNotice(f,reason);
  expect(f.keeping).toBe(original);
  ux.uxFixes.open=true;
  ux.installRecoveryNotice(f,reason);
  expect(f.keeping.said()).toBe(warning);
  expect(f.keeping.untold()).toBe(true);
  current={...warning,warn:false,presses:[]};
  expect(f.keeping.said()?.more).toContain(reason);
});
