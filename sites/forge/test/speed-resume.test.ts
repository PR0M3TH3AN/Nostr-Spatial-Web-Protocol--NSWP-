import {afterEach, expect, it, vi} from "vitest";
import {open} from "./worlds-page.js";
import {memory} from "./device-memory.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {Forge} from "../src/forge.js";
import {StrokeClock} from "../src/stroke-clock.js";
import type {Trip} from "../src/speed-measure.js";
import type {UiAction} from "nswp-sdk/ui";

let trip:Trip,available:()=>boolean;
vi.mock("../src/speed-tests.js",async original=>{
  const real=await original<typeof import("../src/speed-tests.js")>();
  return {...real,speedScreen:(_kit:unknown,_f:unknown,free:()=>boolean,actions:Trip)=>{trip=actions;available=free;}};
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

const stroke=(id:number)=>({op:"dig",id,radiusMm:800,pointsMm:[[id*1000,0,0]]});
const draft=()=>normalize({...newRecipe(3),edits:[stroke(1)]});
async function departure(prepare=true){
  vi.stubGlobal("__speedTests",true);
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("sessionStorage",memory().store);
  const page=await open(newRecipe(1),true,false,"?speed=1");
  expect(await page.until(available,1000)).toBe(true);
  const f=page.f;
  await page.draw(draft());
  const root=page.root(),load=f.load;
  Object.assign(f,{gameSession:0,kit:{controls:{add(){}}},displayed:{history:[...f.recipe().edits]},
    historyLength:1,openedWith:0,changes:[],cursor:0,apart:(Forge.prototype as any).apart,undoMark:Forge.prototype.undoMark});
  let temp:string|undefined;
  Object.defineProperty(f,"temporarySpeedScene",{get:()=>temp===page.root()});
  f.load=async (r:unknown,prefix:string,valid:()=>boolean,_stream:unknown,test?:AbortSignal)=>{
    expect(valid()).toBe(true);
    await load(r,prefix);
    f.gameSession++;
    f.displayed={history:[...f.recipe().edits]};
    f.historyLength=f.strokes;
    f.openedWith=f.strokes;
    f.changes=[];f.cursor=0;
    temp=test?page.root():undefined;
  };
  const canRedo=()=>Object.getOwnPropertyDescriptor(Forge.prototype,"canRedo")!.get!.call(f);
  if(prepare)await trip.prepare(false);
  return {page,f,root,canRedo};
}
const room=()=>trip.room(newRecipe(42),new AbortController().signal);

it.each(["terrain","layout"])("keeps a newer %s Redo at the same root when Go on leaves the drawing",async kind=>{
  const {page,f,root,canRedo}=await departure();
  // A stroke or placement followed by Undo changes the history, but not the applied drawing.
  await page.draw(draft());
  if(kind==="terrain") { f.displayed.history.push(stroke(2));f.historyLength=2; }
  else f.changes.push({at:1,after:{blocks:["second"]}});
  expect(canRedo()).toBe(true);
  expect(page.root()).toBe(root);
  await trip.prepare(true);
  expect(trip.originalView!()).toBe(false);
  await room();
  await trip.prepare(true); // A pause inside a test must not replace the return mark.
  await trip.restore();
  expect(page.root()).toBe(root);
  expect(canRedo()).toBe(true);
  if(kind==="terrain")expect(f.displayed.history.map((s:{id:number})=>s.id)).toEqual([1,2]);
  else expect(f.changes).toEqual([{at:1,after:{blocks:["second"]}}]);
});

async function guide(previous=true){
  const {f,root,page}=await departure(previous);
  if(previous)await room();
  const actions=new Map<string,UiAction>();
  const kit={controls:{addSection(){},add:(...rows:UiAction[])=>rows.forEach(r=>actions.set(r.id,r)),signal:vi.fn(),say:vi.fn()},
    monitor:{active:true,toggle(){this.active=!this.active;}},closeEditor:vi.fn()};
  const {questTests}=await import("../src/quest-tests.js");
  const {speedScreen}=await vi.importActual<typeof import("../src/speed-tests.js")>("../src/speed-tests.js");
  const {plan,speedKey}=await import("../src/speed-run.js");
  const clock=new StrokeClock();
  Object.assign(f,{strokeClock:clock,radiusM:14,profile:{height:400},resize:(by:number)=>{f.radiusM+=by;},
    useShape:vi.fn(),toggleView:vi.fn(),view:{active:true,zoom:vi.fn()},sizeHeld:false,lightLines:false,clearSculptLight:vi.fn()});
  f.blockout.coatings={};
  if(previous)localStorage.setItem(speedKey,JSON.stringify({mode:"desk",run:"stopped",queue:plan("desk"),attempts:[],finished:"stopped"}));
  vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,arrayBuffer:async()=>new TextEncoder().encode(JSON.stringify(newRecipe(71))).buffer})));
  const update=questTests(kit as never,f);
  speedScreen(kit as never,f,available,trip);
  f.speedCommand("open");
  const shown=(id:string)=>!!actions.get(id)&&!actions.get(id)!.hidden?.();
  const press=(id:string)=>{expect(shown(id),id).toBe(true);actions.get(id)!.act();};
  let now=0;
  const enter=()=>{f.inXR=true;for(let i=0;i<80;i++){now+=20;clock.frame(now);update(now);}};
  const begin=async()=>{
    press("fg-speed-sculpt");
    expect(await page.until(()=>kit.controls.say.mock.calls.some(([s])=>s.startsWith("Press VR")),1000)).toBe(true);
    expect(f.recipe().seed).toBe(71);
  };
  const back=async()=>{
    press("fg-speed-return");
    expect(await page.until(()=>f.root===root&&available(),1000)).toBe(true);
  };
  return {kit,f,page,shown,press,enter,begin,back};
}

it("return before VR cancels the Lantern Tarn guide before it can take the drawing",async()=>{
  const w=await guide();await w.begin();await w.back();w.enter();
  expect(w.f.useShape).not.toHaveBeenCalled();
  expect(w.f.view.zoom).not.toHaveBeenCalled();
  expect(w.f.sizeHeld).toBe(false);
  expect(w.shown("fg-sculpt-step")).toBe(false);
});
it("a stroke keeps the visit but Return releases the brush, highlighting and frame board",async()=>{
  const w=await guide();await w.begin();w.enter();
  expect(w.shown("fg-sculpt-step")).toBe(true);
  await w.page.draw(normalize({...newRecipe(71),edits:[stroke(1)]}));w.enter();
  expect(w.f.sizeHeld).toBe(true);
  expect(w.kit.monitor.active).toBe(false);
  await w.back();
  expect([w.f.sizeHeld,w.f.lightLines,w.f.radiusM,w.f.profile.height,w.kit.monitor.active]).toEqual([false,false,14,400,true]);
  expect(w.f.clearSculptLight).toHaveBeenCalledOnce();
  w.enter();
  expect(w.shown("fg-sculpt-step")).toBe(false);
});
it("a new visit to the identical recipe ends the guide even outside Return",async()=>{
  const w=await guide();await w.begin();w.enter();
  await w.f.load(w.f.recipe(),w.f.prefix,()=>true);w.enter();
  expect(w.f.sizeHeld).toBe(false);
  expect(w.shown("fg-sculpt-step")).toBe(false);
});
it("keeps automatic and manual controls apart, including a late Lantern response",async()=>{
  const w=await guide();
  let resolve!:(ok:boolean)=>void;
  w.f.openLantern=vi.fn(()=>new Promise<boolean>(done=>{resolve=done;}));
  w.press("fg-speed-sculpt");
  expect(w.shown("fg-speed-start")).toBe(false);
  expect(w.shown("fg-speed-sculpt")).toBe(false);
  expect(w.f.speedCommand("start")).toBeUndefined();
  expect(w.f.speedExtras()).toBe(false);
  w.press("fg-speed-stop");
  resolve(true);await Promise.resolve();w.enter();
  expect(w.f.useShape).not.toHaveBeenCalled();
  expect(w.shown("fg-speed-start")).toBe(true);
});

it("Workshop Stop cancels a stalled Lantern body and releases My Worlds without a warning",async()=>{
  const w=await guide();
  const before=w.page.root(), warnings=w.page.warned.length;
  let signal:AbortSignal|undefined;
  const read=vi.fn(()=>new Promise<never>((_,reject)=>{
    signal?.addEventListener("abort",()=>reject(signal?.reason),{once:true});
  }));
  vi.stubGlobal("fetch",async (_url:unknown,init:RequestInit)=>{
    signal=init.signal??undefined;
    return {ok:true,arrayBuffer:read};
  });
  w.press("fg-speed-sculpt");
  await vi.waitFor(()=>expect(read).toHaveBeenCalledOnce());
  expect(w.f.speedCommand("stop")).toBeTruthy();
  expect(signal?.aborted).toBe(true);
  expect(await w.page.until(available,1000)).toBe(true);
  expect(w.page.root()).toBe(before);
  expect(w.page.warned.slice(warnings)).toEqual([]);
  await w.back();w.enter();
  expect(w.f.useShape).not.toHaveBeenCalled();
});

it("Back from the guide ends headset measurement once and uses the in-page drawing return",async()=>{
  const calls:string[]=[];
  vi.stubGlobal("nswp",{can:()=>true,load:async (what:string)=>{calls.push(what);return true;}});
  const w=await guide();await w.begin();w.enter();
  w.f.leaveTest=vi.fn();
  w.press("fg-sculpt-back");
  expect(await w.page.until(()=>w.f.recipe().seed===3&&available(),1000)).toBe(true);
  expect(w.f.leaveTest).not.toHaveBeenCalled();
  expect(calls).toEqual(["start","end"]);
  expect(w.f.sizeHeld).toBe(false);
});

it.each([true,false])("allows the guide's own load and cancels on the next visit (Speed tests %s)",async speed=>{
  const writes:boolean[]=[], sculptVisit=new AbortController();
  const page={ready:true,recipe:()=>newRecipe(1),pen:{leaving(){}},meshes:new Map(),setMode(){},note(){},root:"drawing",gameSession:0,sculptVisit,speedCommand:speed?vi.fn():undefined,
    async replace(_r:unknown,_h:unknown,_keys:unknown,_kind:string,write:boolean){
      writes.push(write);return true;
    }};
  const load=Forge.prototype.load.bind(page as never);
  await load(newRecipe(71),"forge:",()=>true,undefined,sculptVisit.signal);
  expect(sculptVisit.signal.aborted).toBe(false);
  await load(newRecipe(71),"forge:");
  expect(sculptVisit.signal.aborted).toBe(true);
  expect(writes).toEqual([!speed,true]);
});

it("resuming on a stream retains the personal drawing and its Redo",async()=>{
  const {page,f,root,canRedo}=await departure();
  f.displayed.history.push(stroke(2));f.historyLength=2;
  await trip.prepare(true);
  await f.load(newRecipe(22),f.prefix,()=>true);
  f.stream={editing:false};
  await trip.prepare(true);
  expect(trip.originalView!()).toBe(false);
  f.stream=undefined;
  await room();await trip.restore();
  expect(page.root()).toBe(root);
  expect(canRedo()).toBe(true);
});

it("returns to the tool, brush profile and remembered radii of the drawing after a test world",async()=>{
  const {f,root,page}=await departure();
  Object.assign(f,{mode:"erode",panel:"terrain",radiusM:9,radii:{add:14,erode:9},profile:{height:750},
    setMode(mode:string,tool:string|null){this.mode=mode;this.blockout.tool=tool;}});
  await trip.prepare(false);
  await room();
  f.mode="off";f.panel="build";f.radiusM=2;f.radii.add=2;f.profile.height=100;
  await trip.restore();
  expect(page.root()).toBe(root);
  expect([f.mode,f.panel,f.radiusM,f.radii,f.profile.height]).toEqual(["erode","terrain",9,{add:14,erode:9},750]);
});

it("Stop in Lantern Tarn returns to the borrowed drawing even before VR",async()=>{
  const w=await guide();
  await w.begin();
  w.press("fg-speed-stop");
  expect(await w.page.until(()=>w.f.recipe().seed===3 && available(),500)).toBe(true);
  expect(w.f.sculptVisit).toBeUndefined();
});

it("a first sculpting visit keeps the drawing even without a previous automatic run",async()=>{
  const w=await guide(false);
  await w.begin();
  expect.soft(w.shown("fg-speed-return")).toBe(true);
  w.f.speedCommand("stop");
  expect(await w.page.until(()=>w.f.recipe().seed===3&&available(),500)).toBe(true);
});

it("pagehide gives back the guide settings even if the page is cached and never draws another frame",async()=>{
  const w=await guide();
  await w.begin();w.enter();
  expect(w.kit.monitor.active).toBe(false);
  w.page.leaves();
  expect([w.f.sculptVisit,w.f.sizeHeld,w.kit.monitor.active,w.f.radiusM]).toEqual([undefined,false,true,14]);
});
