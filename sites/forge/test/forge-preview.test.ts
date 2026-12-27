import * as T from "three";
import {createControls} from "nswp-sdk/three";
import {authoring} from "../src/tools.js";
import {memory} from "./device-memory.js";
import {previewMenu} from "../src/preview-menu.js";
import type {WorldKit} from "../../shared/world.js";

import {beforeEach,afterEach,it,expect,vi} from "vitest";
import {Scene,Group,Vector3,SpotLight} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Forge} from "../src/forge.js";
import {roomFittings,faceCuts} from "../src/new-kinds.js";
import {checked} from "../src/library.js";
import {validateClearance} from "../src/voxel/architecture.js";
import {fieldReader} from "../src/voxel/field.js";
import {recipeText} from "../src/voxel/recipe.js";
import {stairPlan} from "../src/voxel/storeys.js";
import {previewLevel,start} from "../src/preview-levels.js";
import {SpeedRun,order,stops,summary} from "../src/preview-speed.js";
import {localControls,localOnly,permitted,stayInVr} from "../src/preview-offline.js";
import {buildArrivalUrl} from "@nswp/core";
import {furnitureModels} from "../src/furniture-models.js";
import {assetId} from "../src/studio-assets.js";
import {furnitureTitle} from "../src/furniture-labels.js";

beforeEach(()=>{roomFittings.open=faceCuts.open=true;});
afterEach(()=>{roomFittings.open=faceCuts.open=false;vi.unstubAllGlobals();vi.useRealTimers();});
it("refuses sign-in, remote actions, writes and relay connections before transport",async()=>{
  const fetch=vi.fn(),run=vi.fn(()=>true),add=vi.fn();
  const listen=vi.fn(),w={fetch,WebSocket:vi.fn(),XMLHttpRequest:vi.fn(),open:vi.fn(),addEventListener:listen};
  vi.stubGlobal("window",w);
  vi.stubGlobal("navigator",{});
  vi.stubGlobal("location",{origin:"https://preview.invalid",pathname:"/"});
  vi.stubGlobal("history",{replaceState:vi.fn()});
  localOnly();
  await expect(window.fetch("https://files.invalid/a")).rejects.toThrow();
  await expect(window.fetch("/save",{method:"POST"})).rejects.toThrow();
  expect(()=>new window.WebSocket("wss://relay.invalid")).toThrow();
  expect(navigator.sendBeacon("/")).toBe(false);
  // The way back is never questioned; everything else is still heard.
  window.addEventListener("beforeunload",()=>{});
  expect(listen).not.toHaveBeenCalled();
  window.addEventListener("keydown",()=>{},true);
  expect(listen).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
  await window.fetch("/app.js");
  expect(fetch).toHaveBeenCalledOnce();
  const c={view:()=>({sections:[]}),add,run};
  localControls({controls:c} as never);
  for(const id of ["fg-login","fg-kept-sign-in","fg-agent-seat","fg-tab-comments","fg-tab-team","fg-studio-sync","fg-studio-public","fg-studio-export","fg-share","fg-studio-open","fg-comment-send"]){
    expect(permitted(id,"forge"),id).toBe(false);
    c.add({id,section:"forge"});
    expect(c.run(id)).toBe(false);
  }
  expect(run).not.toHaveBeenCalled();
  c.add({id:"forge-undo",section:"forge"});
  expect(c.run("forge-undo")).toBe(true);
});
it("keeps a visitor in VR and nothing else of how they came",()=>{
  const url=(a:object)=>new URL(buildArrivalUrl("https://preview.test/",a as never)).hash;
  const read=(hash:string)=>JSON.parse(atob(hash.slice(6).replace(/-/g,"+").replace(/_/g,"/")));
  expect(Object.keys(read(stayInVr(url({immersive:true,from:"https://elsewhere.test"}))))).toEqual(["v","immersive"]);
  expect(stayInVr(url({immersive:false}))).toBe("");
  for(const bad of ["","#nswp=","#nswp=%%%","#root=abc"])expect(stayInVr(bad)).toBe("");
});
it.each(["cabin","bunker"] as const)("walks the furnished %s flights and checks every test landing",async(place)=>{
  const r=await previewLevel(place),s=r.studio!,b=s.blocks[place==="cabin"?0:4];
  expect(checked(JSON.parse(recipeText(r))).format).toBe(34);
  validateClearance(s);
  expect(s.models?.length).toBe(place==="cabin"?4:8);
  const ids=s.models!.map(a=>furnitureTitle(a.hash)).filter(Boolean);
  expect(ids).toHaveLength(place==="cabin"?4:2);
  expect(s.effects?.some(e=>e.kind==="Lamp")).toBe(true);
  const m=new Blockout(new Scene(),new Group(),groundMaterial());
  m.apply(s);
  const sample=fieldReader(r),free={clear:()=>true};
  const f=Object.assign(Object.create(Forge.prototype),{blockout:m,recipe:()=>r,reader:()=>sample,view:{},volumes:free,displays:free,
    tops:new WeakMap(),fx:{...free,platform:(_x:number,_z:number,_limit:number,y:number)=>y},group:new Group(),placeSigns(){},built:true});
  for(const {x,y,z} of [start[place],...stops.filter(p=>p.level===place)]){
    Object.assign(f,{lastHead:null,lastFoot:null,walkingTarget:null,groundOffset:y});
    f.follow(new Vector3(x,1.7,z),1/72);
    expect(f.canStand(x,z),[x,y,z].join(" ")).toBe(true);
    expect(f.groundOffset,[x,y,z].join(" ")).toBeCloseTo(y,1);
  }
  for(const dir of ["above","below"] as const){
    if(!b.floors?.[dir])continue;
    const {start,run,lane,box,rise,base}=stairPlan(b,dir);
    for(const sign of [1,-1]){
      Object.assign(f,{lastHead:null,lastFoot:null,walkingTarget:null,groundOffset:(base+(sign===1?0:rise))/1000});
      for(let i=0;i<=236;i++){
        const u=start-520+(sign===1?Math.min(i,200):Math.max(0,200-i))*(run+1040)/200;
        const p=box(u,lane+500,0,0,0,0),x=p.x/1000,z=p.z/1000;
        expect(f.canStand(x,z),[dir,i,x,z].join(" ")).toBe(true);
        f.follow(new Vector3(x,1.7,z),1/72);
      }
      expect(f.groundOffset).toBeCloseTo((base+(sign===1?rise:0))/1000);
    }
  }
});
it("rotates conditions, measures all twenty views and restores the scene",async()=>{
  for(let i=0;i<4;i++)expect(new Set([0,1,2,3].map(j=>order(1,j)[i])).size).toBe(4);
  vi.useFakeTimers();
  const group=new Group(),chair=new Group(),lamp=new SpotLight();
  chair.name="forge-object-"+assetId(furnitureModels.chair());
  group.add(chair);
  const release=vi.fn(),f={group,fx:{root:{children:[lamp]}},frameBudget:{hold:vi.fn(),release},blockout:{previewSimple:false},headset:{frameRate:72},sceneFrame:undefined as Forge["sceneFrame"]};
  const run=new SpeedRun(f as unknown as Forge,async()=>{});
  const variants=new Set<string>();
  const timer=setInterval(()=>{
    lamp.castShadow=true;run.frame();
    variants.add([chair.layers.mask,f.blockout.previewSimple,lamp.castShadow].join(" "));
    f.sceneFrame?.(performance.now(),120,11000,5);
  },15);
  const result=run.run();
  await vi.advanceTimersByTimeAsync(125000);
  clearInterval(timer);
  const report=await result;
  expect(report.rows).toHaveLength(20);
  expect(report.rows.every(row=>row.frames>=333)).toBe(true);
  expect(summary(report).join(" ")).toContain("Guard desk");
  expect(variants.size).toBe(4);
  expect(release).toHaveBeenCalledOnce();
  expect(chair.layers.mask).toBe(1);
  expect(f.blockout.previewSimple).toBe(false);
});

it.each([false,true])("uses the editor's real controls to open, edit and undo the desk copy (XR %s)",async xr=>{
  const stub=(own:object={}):any=>new Proxy(own,{get:(o:any,k)=>k in o?o[k]:k==="then"||typeof k==="symbol"?undefined:()=>undefined});
  const pen:object=new Proxy({},{get:(_,k)=>k==="measureText"?()=>({width:10}):()=>pen,set:()=>true});
  const element=():any=>stub({width:1,height:1,style:{},dataset:{},getContext:()=>pen,attachShadow:element,querySelector:element});
  const workspace=stub({shadowRoot:element()});
  vi.stubGlobal("__forgePreview",true);
  vi.stubGlobal("Worker",class {postMessage(){}terminate(){}});
  vi.stubGlobal("document",stub({baseURI:"https://preview.invalid/",body:element(),createElement:element,querySelector:(q:string)=>q.includes("Forge workspace")?workspace:null}));
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("window",stub());
  vi.stubGlobal("location",new URL("https://preview.invalid/"));
  const controls=createControls({title:"Forge"});
  const kit={scene:new T.Scene(),camera:new T.PerspectiveCamera(),head:new T.Vector3(0,1.6,0),controls,
    sign:()=>new T.Sprite(),editView:(c:()=>void)=>c(),sound(){},note(){},audio:stub({context:stub(),voices:[]})} as unknown as WorldKit;
  localControls(kit);
  const r=await previewLevel("cabin");
  const f=new Forge(kit,r);
  f.blockout.apply(r.studio!);
  Object.defineProperty(f,"inXR",{get:()=>xr});
  Object.assign(f,{built:true,opening:false});
  f.view.active=true;
  authoring(kit,f,[{section:"forge",id:"forge-undo",label:"Undo",act:()=>f.undo()}]);
  const menu=previewMenu(kit,f);
  const worlds=()=>controls.view().sections.find(s=>s.id==="my-worlds")!.items.map(i=>i.id);
  expect(worlds()).toEqual(["preview-cabin","preview-bunker","preview-models","preview-speed"]);
  expect(f.guest).toBeUndefined();
  expect(controls.run("fg-tab-team")).toBe(false);
  expect(controls.run("preview-models")).toBe(true);
  await Promise.resolve();
  expect(worlds()).toHaveLength(7);
  expect(controls.run("preview-desk")).toBe(true);
  await Promise.resolve();
  await vi.waitFor(()=>expect(menu.busy).toBe(false));
  expect(f.bench?.draft.name).toEqual("Steel desk");
  expect(controls.has("fg-studio-public")).toBe(false);
  expect(controls.has("fg-studio-sync")).toBe(false);
  const before=JSON.stringify(f.bench!.draft.model);
  expect(controls.run("fg-studio-finish")).toBe(true);
  await Promise.resolve();
  expect(JSON.stringify(f.bench!.draft.model)).not.toEqual(before);
  expect(controls.run("forge-undo")).toBe(true);
  await Promise.resolve();
  expect(JSON.stringify(f.bench!.draft.model)).toEqual(before);
  expect(controls.run("preview-cabin")).toBe(true);
  await Promise.resolve();
  await vi.waitFor(()=>expect(menu.busy).toBe(false));
  expect(f.exploring).toBe(true);
  expect(f.view.active).toBe(false);
  expect(f.groundOffset).toBe(.1);
  expect(controls.run("fg-explore")).toBe(true);
  await Promise.resolve();
  expect(f.exploring).toBe(false);
});
