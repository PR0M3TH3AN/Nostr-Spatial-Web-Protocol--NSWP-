import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { createControls } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { authoring } from "../src/tools.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { studio, layout } from "../src/voxel/studio.js";
import { Browse, catalog, search } from "../src/library-list.js";
import { railGroups } from "../src/workspace.js";
import { memory } from "./device-memory.js";
vi.hoisted(()=>{ vi.stubGlobal("__forgeLibrary",true); });
afterEach(()=>{ vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks(); });

it("searches every section and restores the same page, terms and recent cards",()=>{
  const cards=catalog(studio(),true);
  expect(new Set(cards.map(c=>c.id)).size).toBe(cards.length);
  expect(cards.length).toBeGreaterThan(300);
  for(const [term,id] of Object.entries({parallax:"brick",depth:"tile",floor:"stone",lamp:"light",flicker:"effect-Fire",rays:"spot",fog:"weather-Fog",volumetric:"weather-Fog"})){
    expect(search(cards,"Plants",term).map(c=>c.id)).toContain(id);
  }
  expect(search(cards,"Materials","bush").every(c=>c.plant)).toBe(true);
  expect(search(cards,"Materials","bush").length).toBeGreaterThan(0);
  expect(search(cards,"Lights","nonexistent")).toEqual([]);
  expect(catalog(studio(),false).filter(c=>c.plant).every(c=>c.plant?.kind)).toBe(true);
  const b=new Browse("?");
  b.select("Lights","tree");b.offset=8;b.scroll=111;
  for(const c of cards.slice(0,6))b.used(c);
  b.used(cards[4]);
  const next=new Browse(JSON.stringify(b));
  expect(next).toEqual(b);
  expect(next.page(cards,8).items).toEqual(search(cards,"All","tree").slice(8,16));
  next.select("All");
  expect(next.page(cards,8).recent).toEqual([cards[4],cards[5],cards[3],cards[2]]);
});

function wrist(){
  vi.useFakeTimers();
  const nothing=(own:object={}):any=>new Proxy(own,{get:(o:any,k)=>k in o?o[k]:k==="then"||typeof k==="symbol"?undefined:()=>undefined});
  const pen:any=new Proxy({},{get:(_,k)=>k==="measureText"?()=>({width:10}):k==="createImageData"?(w:number,h:number)=>({data:new Uint8ClampedArray(4*w*h)}):()=>pen,set:()=>true});
  class Canvas {width=1;height=1;style={};dataset={};getContext(){return pen;}}
  vi.stubGlobal("HTMLCanvasElement",Canvas);
  vi.stubGlobal("Path2D",class {});
  vi.stubGlobal("Worker",class { postMessage(){} terminate(){} });
  vi.stubGlobal("document",nothing({baseURI:"https://forge.test/",createElement:()=>nothing(new Canvas()),querySelector:()=>null}));
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("window",nothing());
  vi.stubGlobal("location",new URL("https://forge.test/"));
  const controls=createControls({title:"Forge"});
  const kit:any={scene:new T.Scene(),camera:new T.PerspectiveCamera(),head:new T.Vector3(0,1.6,0),controls,sign:()=>new T.Sprite(),
    editView:(cb:()=>void)=>cb(),sound(){},note(){},audio:nothing({context:nothing(),voices:[]})};
  const f=new Forge(kit,newRecipe(7));
  Object.defineProperties(f,{inXR:{get:()=>true},ready:{get:()=>true}});
  controls.addSection({id:"my-worlds",label:"My Worlds"});
  authoring(kit,f,[]);
  const changes=vi.spyOn(f,"change").mockImplementation(async s=>{f.blockout.state=layout(s);});
  const run=async(id:string,v?:string)=>{
    expect(controls.run(id,v),id).toBe(true);
    await vi.waitFor(()=>expect(f.library).toBeDefined());
    await vi.advanceTimersByTimeAsync(50);
  };
  const targets=()=>{
    const sheet=f.wrist.workspace()!;
    const section=controls.view().sections.find(s=>s.id==="forge")!;
    const buttons=sheet.draw(pen,section,"",0,()=>({} as never)).fixed;
    for(const r of buttons){
      expect(r.x+r.w).toBeLessThanOrEqual(sheet.width);
      expect(r.y+r.h).toBeLessThanOrEqual(sheet.height);
    }
    return buttons;
  };
  const select=async(label:string)=>{
    const button=targets().find(b=>b.label===label);
    expect(button,label).toBeDefined();
    await run(button!.id.slice(4));
  };
  return {f,changes,run,select,targets};
}

it("uses registered controls for plants, lights, effects, a wall and fog on the wrist",async()=>{
  const {f,changes,run,select,targets}=wrist();
  const b=f.blockout;
  const open=async()=>{
    await run("arm-library");
    expect(f.library!.active).toBe(true);
  };
  expect(railGroups[0][1]).toEqual(["Select","Clear","Library"]);
  await open();
  expect(targets().some(r=>r.label==="See our models, characters and rooms")).toBe(false);
  await select("Plants");await select("Oak");
  expect([b.tool,b.seed]).toEqual(["plant","oak"]);
  await open();await select("Lights");await select("Light without a lamp");
  expect(b.tool).toBe("light");
  await open();await select("Effects");await select("Smoke");
  expect([b.tool,f.fx.draft.kind,f.fx.draft.burst]).toEqual(["effect","Emitter","Smoke"]);
  await open();await select("Materials");await select("Brick");
  expect(b.tool).toBe("select");
  expect(changes).not.toHaveBeenCalled();
  b.state.blocks=[{type:"room",x:0,y:0,z:0,w:6000,d:6000,h:3000,thickness:200,finish:"gray"}];
  b.hover={light:false,index:0};
  f.begin(new T.Vector3(5.8,1,3),"mouse");
  await vi.advanceTimersByTimeAsync(10);
  expect(f.library!.painting).toBe(false);
  expect(b.selectedBlock!.skins?.[0]).toMatchObject({on:"+X",cladding:"stone",tint:0xa45c46});
  expect(await f.library!.applyToRoom()).toBe(false);
  expect(changes).toHaveBeenCalledTimes(1);
  await open();await run("fg-library-search","fog");await select("Fog");
  expect(b.state.climate?.kind).toBe("Fog");
  expect(b.tool).toBeNull();
  expect(f.library!.visible).toHaveLength(0);
  expect(changes).toHaveBeenCalledTimes(2);
  await open();
  expect(f.library!.browse.query).toBe("fog");
  await select("All");expect(f.library!.page.recent[0].title).toBe("Fog");
  await select("All tools");expect(f.library!.active).toBe(false);
});

it("returns existing workshop steps and leaves one Undo for a placement",async()=>{
  const {made}=await import("./workshop-page.js");
  const t=made();
  const find=async(query:string)=>{
    const result=await t.run("library",{query});
    expect(result.ok).toBe(true);
    return (result.items as {step:object;requires?:string}[])[0];
  };
  expect((await find("depth")).step).toMatchObject({do:"change",set:{surfaces:[{color:"#a45c46",pattern:"stone"}]}});
  expect((await find("volumetric")).requires).toBe("Disposable rehearsal");
  expect((await find("Oak")).step).toMatchObject({kind:"plant",set:{species:"oak"}});
  const light=await find("lamp");
  expect(t.state().lights).toHaveLength(0);
  expect(await t.build("lamp",[light.step])).toMatchObject({ok:true});
  expect(t.state().lights).toHaveLength(1);
  t.undo();
  expect(t.state().lights).toHaveLength(0);
});

it("draws a wide Library key, pages without edits, and places a real light with one change",async()=>{
  const {f,changes,select,targets}=wrist();
  const key=targets().find(b=>b.label==="Library");
  expect(key?.w).toBe(200);
  await select("Library");
  await select("Next");
  expect(f.library!.browse.offset).toBe(8);
  await select("All tools");
  expect(f.library!.visible).toHaveLength(0);
  await select("Library");
  expect(f.library!.browse.offset).toBe(8);
  await select("Lights");await select("Light without a lamp");
  expect(changes).not.toHaveBeenCalled();
  const at=new T.Vector3(2,0,-2);
  f.blockout.soil=()=>0; // No terrain worker in this fixture.
  expect(f.begin(at,"mouse")).toBe(true);
  f.blockout.move(at);
  await f.end();
  expect(f.blockout.state.lights).toMatchObject([{x:2000,z:-2000}]);
  expect(changes).toHaveBeenCalledTimes(1);
});
