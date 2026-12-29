import {afterEach, expect, it, vi} from "vitest";
import * as T from "three";
import {studio, layout} from "../src/voxel/studio.js";
import {trees} from "../src/tree-slots.js";
import {catalog} from "../src/library-list.js";
import {wrist} from "./library-wrist.js";
vi.hoisted(()=>{
  vi.stubGlobal("__forgeLibrary",true);
  vi.stubGlobal("__treeGenWrite",true);
  vi.stubGlobal("__roomFittings",false);
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});

it("keeps a refused tree out of Last used and keeps the old light brush off the next tap",async()=>{
  const {f,run,select}=wrist();
  const b=f.blockout;
  b.state=layout({...studio(),plants:trees.map((kind,i)=>({kind,x:(i%6)*4000,z:Math.floor(i/6)*4000}))});
  const card=catalog(b.state,true).find(c=>c.plant?.family==="tree"&&!c.plant.kind)!;
  await run("arm-library");await select("Lights");await select("Light without a lamp");
  expect(b.tool).toBe("light");
  await run("arm-library");await run("fg-library-search",card.title);
  const refusal=vi.spyOn(f,"refuse");
  await select(card.title);
  expect(refusal).toHaveBeenCalledWith(expect.stringContaining("Every plant design is in use"));
  expect.soft(f.library!.browse.recent).not.toContain(card.id);
  expect(f.library!.active).toBe(true);
  expect(f.library!.browse.query).toBe(card.title);
  expect(f.library!.browse.recent).toEqual(["light"]);
  b.soil=()=>0;
  const at=new T.Vector3(-2,0,-2);
  f.begin(at,0);b.move(at);await f.end();
  expect(b.state.lights).toHaveLength(0);
});

it("waits for a room surface before applying Brick when only the room is selected",async()=>{
  const {f,run,select,changes}=wrist();
  const b=f.blockout;
  b.soil=()=>0;
  await run("arm-room");
  expect(f.begin(new T.Vector3(0,0,0),0)).toBe(true);
  b.move(new T.Vector3(6,0,6));
  await f.end();
  expect(changes).toHaveBeenCalledTimes(1);
  changes.mockClear();
  await run("arm-select");
  expect(b.tool).toBe("select");
  expect(b.selectedBlock?.type).toBe("room");
  expect(b.materialTarget).toBeUndefined();
  expect(b.wallTarget).toBeUndefined();
  await run("arm-library");await select("Materials");await select("Brick");
  expect({edits:changes.mock.calls.length,skins:b.selectedBlock?.skins,waiting:f.library!.painting})
    .toEqual({edits:0,skins:undefined,waiting:true});
  b.hover={light:false,index:0};
  const at=new T.Vector3(5.8,1,3);
  f.begin(at,0);await f.end();
  await vi.advanceTimersByTimeAsync(10);
  expect(changes).toHaveBeenCalledTimes(1);
  expect(b.selectedBlock!.skins).toMatchObject([{on:"+X",cladding:"stone",tint:0xa45c46}]);
});

it("keeps search open after a garden save fails, then allows a successful retry",async()=>{
  const {f,run,select,changes}=wrist();
  const b=f.blockout;
  const card=catalog(b.state,true).find(c=>c.plant?.family==="tree"&&!c.plant.kind)!;
  await run("arm-library");await run("fg-library-search",card.title);
  changes.mockRejectedValueOnce(Error("Save refused"));
  await select(card.title);
  expect(changes).toHaveBeenCalledTimes(1);
  expect(f.library!.active).toBe(true);
  expect(f.library!.browse.recent).toEqual([]);
  await select(card.title);
  expect(f.library!.active).toBe(false);
  expect(f.library!.browse.recent).toEqual([card.id]);
  expect(b.tool).toBe("plant");
});

it("respects an explicit inspector floor and forgets it when the selection changes",async()=>{
  const {f,run,select,changes}=wrist();
  const b=f.blockout;
  b.state.blocks=[0,7000].map(x=>({type:"room",x,y:0,z:0,w:6000,d:6000,h:3000,thickness:200,finish:"gray"}));
  await run("arm-select");
  b.pick={light:false,index:0};
  f.panel="build";
  f.wrist.open("skins");
  await run("fg-skin-face-floor");
  await run("arm-library");await select("Materials");await select("Brick");
  expect(changes).toHaveBeenCalledTimes(1);
  expect(b.selectedBlock!.skins).toMatchObject([{on:"floor",cladding:"stone"}]);
  b.pick={light:false,index:1};
  b.wallTarget={index:0,wall:"+X",cut:-1};
  await run("arm-library");await select("Brick");
  expect(changes).toHaveBeenCalledTimes(1);
  expect(f.library!.painting).toBe(true);
});

it("does not put a refused sky change in Last used",async()=>{
  const {f,run,select,changes}=wrist();
  await run("arm-library");await run("fg-library-search","fog");
  changes.mockRejectedValueOnce(Error("Save refused"));
  await select("Fog");
  expect(changes).toHaveBeenCalledTimes(1);
  expect(f.library!.browse.recent).toEqual([]);
  expect(f.library!.active).toBe(true);
});

it("does not put a refused change to a chosen wall in Last used",async()=>{
  const {f,run,select,changes}=wrist();
  const b=f.blockout;
  b.state.blocks=[{type:"room",x:0,y:0,z:0,w:6000,d:6000,h:3000,thickness:200,finish:"gray"}];
  await run("arm-select");
  b.pick={light:false,index:0};
  b.wallTarget={index:0,wall:"+X",cut:-1};
  await run("arm-library");await select("Materials");
  changes.mockRejectedValueOnce(Error("Save refused"));
  await select("Brick");
  expect(changes).toHaveBeenCalledTimes(1);
  expect(f.library!.browse.recent).toEqual([]);
  expect(f.library!.active).toBe(true);
  await select("Brick");
  expect(b.selectedBlock!.skins).toMatchObject([{on:"+X",cladding:"stone"}]);
});

it.each(["no frame","frame","back","away","headset exit","refused"])("handles a pending design save across %s",async scenario=>{
  const {f,run,select,changes}=wrist(), b=f.blockout;
  const card=catalog(b.state,true).find(c=>c.plant?.family==="tree"&&!c.plant.kind)!;
  await run("arm-library");await select("Lights");await select("Light without a lamp");
  expect(b.tool).toBe("light");
  await run("arm-library");await run("fg-library-search",card.title);
  changes.mockRestore(); // Exercise Forge.change and setLayout. Delay just the swap.
  let release!:()=>void;
  const waiting=new Promise<void>(done=>{release=done;});
  type Swap={replace:(recipe:ReturnType<typeof f.recipe>)=>Promise<boolean>};
  const swap=vi.spyOn(f as unknown as Swap,"replace").mockImplementation(async recipe=>{
    await waiting;
    if(scenario==="refused")return false;
    b.state=recipe.studio!;
    return true;
  });
  await select(card.title);
  expect(swap).toHaveBeenCalledOnce();
  expect(f.transitioning).toBe(true);
  expect(f.library!.browse.recent).toEqual(["light"]);
  if(scenario==="back")f.library!.back();
  if(scenario==="away")f.away=true;
  if(scenario==="headset exit")Object.defineProperty(f,"inXR",{get:()=>false});
  if(scenario!=="no frame")f.library!.frame(false);
  release();
  await vi.advanceTimersByTimeAsync(30);
  expect(!!b.state.paint?.garden).toBe(scenario!=="refused");
  expect(f.library!.active).toBe(scenario==="refused");
  if(scenario==="frame"||scenario==="no frame"){
    expect.soft(f.library!.browse.recent[0]).toBe(card.id);
    expect.soft(b.tool).toBe("plant");
    expect.soft(Object.keys(b.state.paint?.garden??{})).toContain(b.seed);
    b.soil=()=>0;
    const at=new T.Vector3(-2,0,-2);
    f.begin(at,0);b.move(at);await f.end();
    expect(b.state.lights).toHaveLength(0);
  }else{
    expect(f.library!.browse.recent).toEqual(["light"]);
    expect(b.tool).not.toBe("plant");
  }
});

it("still closes on a layout change that did not come from a card",async()=>{
  const {f,run,changes}=wrist();
  await run("arm-library");
  changes.mockRestore();
  vi.spyOn(f as unknown as {replace:()=>Promise<boolean>},"replace").mockResolvedValue(false);
  const pending=f.change(studio());
  expect(f.transitioning).toBe(true);
  f.library!.frame(false);
  expect(f.library!.active).toBe(false);
  await pending;
});

it("leaving the Library during an accepted weather edit does not reopen tools or add to Last used",async()=>{
  const {f,run,select,changes}=wrist();
  let finish!:()=>void;
  const held=new Promise<void>(done=>{finish=done;});
  changes.mockImplementationOnce(async state=>{await held;f.blockout.state=layout(state);});
  await run("arm-library");await run("fg-library-search","Fog");await select("Fog");
  expect(changes).toHaveBeenCalledOnce();
  f.library!.back();
  const open=vi.spyOn(f.wrist,"open");
  finish();
  await vi.advanceTimersByTimeAsync(30);
  expect(f.blockout.state.climate?.kind).toBe("Fog");
  expect.soft(f.library!.browse.recent).toEqual([]);
  expect(open).not.toHaveBeenCalled();
});

it("leaves a sky just chosen, and Undo, in view on a phone, and has the sky's settings beside it on a wide screen",async()=>{
  for(const [wide,opened] of [[false,0],[true,1]] as const){
    const {f,run}=wrist();
    vi.stubGlobal("matchMedia",()=>({matches:wide}));
    const l=f.library ?? (await run("arm-library"),f.library!);
    l.filter("Sky and weather");
    Object.defineProperty(f,"inXR",{configurable:true,get:()=>false});
    f.openInspector=vi.fn();
    await l.choose(l.visible.find(c=>c.title==="Fog")!);
    expect(f.blockout.state.climate?.kind).toBe("Fog");
    expect(l.active).toBe(false);
    expect(f.openInspector).toHaveBeenCalledTimes(opened);
  }
});
