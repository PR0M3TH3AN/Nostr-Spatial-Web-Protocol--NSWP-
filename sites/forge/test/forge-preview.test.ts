import { finishes } from "../src/studio-model.js";
import * as T from "three";
import {createControls} from "nswp-sdk/three";
import {authoring} from "../src/tools.js";
import {memory} from "./device-memory.js";
import {OpeningFade,PreviewPass} from "../src/preview-opening.js";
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
import {previewLevel,start,cabinDressing} from "../src/preview-levels.js";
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
  const w={fetch,WebSocket:vi.fn(),XMLHttpRequest:vi.fn(),open:vi.fn()};
  vi.stubGlobal("window",w);
  vi.stubGlobal("navigator",{});
  vi.stubGlobal("location",{origin:"https://preview.invalid",pathname:"/"});
  vi.stubGlobal("history",{replaceState:vi.fn()});
  localOnly();
  await expect(window.fetch("https://files.invalid/a")).rejects.toThrow();
  await expect(window.fetch("/save",{method:"POST"})).rejects.toThrow();
  expect(()=>new window.WebSocket("wss://relay.invalid")).toThrow();
  expect(navigator.sendBeacon("/")).toBe(false);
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
  expect(checked(JSON.parse(recipeText(r))).format).toBe(35);
  validateClearance(s);
  expect(s.models?.length).toBe(place==="cabin"?7:8);
  const ids=s.models!.map(a=>furnitureTitle(a.hash)).filter(Boolean);
  expect(ids).toHaveLength(place==="cabin"?7:5);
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
it("rotates conditions, measures all 35 views and restores the scene",async()=>{
  for(let i=0;i<7;i++)expect(new Set([0,1,2,3,4].map(j=>order(1,j)[i])).size).toBe(5);
  vi.useFakeTimers();
  const group=new Group(),chair=new Group(),lamp=new SpotLight();
  chair.name="forge-object-"+assetId(furnitureModels.chair());
  group.add(chair);
  const fine={on:true,preparing:false,set(v:boolean){this.on=v;}};
  const previewPass=new PreviewPass(new Scene());previewPass.fade.clear();
  const release=vi.fn(),f={group,fx:{root:{children:[lamp]}},frameBudget:{hold:vi.fn(),release},blockout:{previewSimple:false,coatings:{fine}},previewPass,roomLight:()=>true,headset:{frameRate:72},sceneFrame:undefined as Forge["sceneFrame"]};
  const run=new SpeedRun(f as unknown as Forge,async()=>{});
  const variants=new Set<string>();
  const timer=setInterval(()=>{
    lamp.castShadow=true;run.frame();
    variants.add([chair.layers.mask,f.blockout.previewSimple,lamp.castShadow,previewPass.omit,fine.on].join(" "));
    f.sceneFrame?.(performance.now(),120,11000,5);
  },15);
  const result=run.run();
  await vi.advanceTimersByTimeAsync(220000);
  clearInterval(timer);
  const report=await result;
  expect(report.rows).toHaveLength(35);
  expect(report.rows.every(row=>row.frames>=333)).toBe(true);
  expect(summary(report).join(" ")).toContain("Guard desk");
  expect(variants.size).toBe(7);
  expect(previewPass.omit).toBeUndefined();
  expect(fine.on).toBe(true);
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
  expect(worlds()).toEqual(["preview-cabin","preview-bunker","preview-models","preview-speed","preview-lantern"]);
  expect(f.guest).toBeUndefined();
  expect(controls.run("fg-tab-team")).toBe(false);
  expect(controls.run("preview-models")).toBe(true);
  await Promise.resolve();
  expect(worlds()).toHaveLength(Object.keys(furnitureModels).length+1);
  expect(worlds()).toEqual([...Object.keys(furnitureModels).map(name=>"preview-piece-"+name),"preview-back"]);
  if(!xr)for(const [name,make] of Object.entries(furnitureModels)){
    expect(controls.run("preview-piece-"+name)).toBe(true);
    await Promise.resolve();
    await vi.waitFor(()=>expect(menu.busy).toBe(false),{interval:1});
    expect(f.bench?.draft.name,name).toBe(furnitureTitle(assetId(make())));
    expect(controls.run("preview-models")).toBe(true);
    await Promise.resolve();
  }
  expect(controls.run("preview-piece-desk")).toBe(true);
  await Promise.resolve();
  await vi.waitFor(()=>expect(menu.busy).toBe(false));
  expect(f.bench?.draft.name).toEqual("Steel desk");
  expect(controls.has("fg-mat-fine")).toBe(false);
  expect(controls.has("fg-studio-public")).toBe(false);
  expect(controls.has("fg-studio-sync")).toBe(false);
  const before=JSON.stringify(f.bench!.draft.model);
  // In a headset the finishes stand on a page of their own. The desk's steel becomes oak in one press.
  if(xr){expect(controls.run("fg-studio-finish")).toBe(false);expect(controls.run("fg-wrist-finish")).toBe(true);await Promise.resolve();}
  expect(controls.run(xr?"fg-studio-finish-"+finishes.indexOf("Oak"):"fg-studio-finish")).toBe(true);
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

it("covers each level through first light and hands off late lighting under a half-second fade",()=>{
  const fade=new OpeningFade();
  fade.arrived(0);
  fade.step(900,false);
  expect(fade.opacity).toBe(1);
  fade.step(950,true);
  fade.step(1200,true);
  expect(fade.opacity).toBe(.5);
  fade.step(1450,true);
  expect(fade.open).toBe(true);
  fade.cover(1500);
  fade.step(1640,true);
  expect(fade.covered).toBe(true);
  fade.arrived(1700);
  fade.step(3699,false);
  expect(fade.opacity).toBe(1);
  expect(fade.step(3700,false)).toBe(true);
  expect(fade.step(4200,false)).toBe(true);
  expect(fade.open).toBe(true);
  expect(fade.step(4300,true)).toBe(true);
  expect(fade.step(4550,true)).toBe(false);
  expect(fade.opacity).toBe(1);
  expect(fade.step(4800,true)).toBe(false);
  expect(fade.settled).toBe(true);
});

it("changes one light component for the main draw, restoring the actual receivers afterwards",async()=>{
  const {LocalReflection}=await import("../src/local-reflection.js");
  const blockout=new Blockout(new Scene(),new Group(),groundMaterial()),probe=new LocalReflection();
  const pass=new PreviewPass(new Scene());
  pass.fade.clear();
  const f={blockout,fx:{probe}} as Forge;
  const u=blockout.coatings.shade.rooms.uniforms,r=probe.uniforms;
  u.fgRoomOn.value=u.fgRoomDay.value=u.fgRoomIndirect.value=r.roomAuto.value=true;
  const lamp=u.fgRoomBulbs.value[0];lamp.w=2;
  const flags=()=>[u.fgRoomOn.value,u.fgRoomDay.value,u.fgRoomIndirect.value,r.roomAuto.value,lamp.w];
  const base=flags();
  for(const [part,expected] of [
    ["Daylight in rooms",[true,false,false,true,2]],
    ["Reflections",[true,true,true,false,2]],
    ["Lamp shadows",[true,true,true,true,0]],
    ["All off",[false,false,false,false,2]]
  ] as const){
    pass.omit=part;
    pass.before(f);
    expect(flags()).toEqual(expected);
    pass.after(f);
    expect(flags()).toEqual(base);
  }
});

it("places all six decorations on their supports and leaves no house pieces in the bunker",async()=>{
  vi.stubGlobal("__forgePreview",true);
  const {PlacedModels}=await import("../src/studio-instances.js");
  let cabin=true;
  const group=new Group(),placed=new PlacedModels(group),dress=cabinDressing(()=>cabin);
  placed.previewDressing=dress;
  const r=await previewLevel("cabin"),s=r.studio!,saved=recipeText(r);
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.soil=b.terrain=fieldReader(r).top;
  b.apply(s);
  const prepared=placed.prepare(s.models)!;
  for(const _ of prepared.build()){ /* all batches */ }
  placed.apply(s.models,(x,z,y)=>b.floor(x,z,y,-Infinity),undefined,false,prepared);
  prepared.dispose();
  const assets=dress(s.models!),matrix=new T.Matrix4();
  expect(assets).toHaveLength(13);
  expect(new Set(assets.map(a=>furnitureTitle(a.hash))).size).toBe(13);
  for(const asset of assets){
    const mesh=group.getObjectByName("forge-object-"+asset.hash) as T.InstancedMesh;
    expect(mesh.count).toBe(asset.poses.length);
    for(const [i,p] of asset.poses.entries()){
      mesh.getMatrixAt(i,matrix);
      expect(matrix.elements[13],furnitureTitle(asset.hash)).toBeCloseTo((p.y+(p.liftMm??0))/1000);
    }
  }
  expect(recipeText(r)).toBe(saved);
  const moved=structuredClone(s.models!);
  const table=moved.find(a=>a.hash===assetId(furnitureModels.table()))!;
  Object.assign(table.poses[0],{x:2000,z:-3300,yaw:90,scale:120});
  const cup=dress(moved).find(a=>a.hash===assetId(furnitureModels.mug()))!;
  expect(cup.poses[0]).toMatchObject({x:2156,z:-3852,yaw:80,scale:120,liftMm:900});
  cabin=false;
  const bunker=(await previewLevel("bunker")).studio!.models!;
  expect(dress(bunker)).toBe(bunker);
  placed.apply(bunker,()=>0);
  for(const a of assets)expect(group.getObjectByName("forge-object-"+a.hash)).toBeUndefined();
});

it("waits for the light with everything on, takes ten local pictures, and clears every comparison",async()=>{
  vi.useFakeTimers();
  const group=new Group(),chair=new Group(),lamp=new SpotLight();
  chair.name="forge-object-"+assetId(furnitureModels.chair());
  group.add(chair);
  const fine={on:true,preparing:false,set(v:boolean){this.on=v;}};
  const previewPass=new PreviewPass(new Scene());previewPass.fade.clear();
  let lit=true;
  const f={group,fx:{root:{children:[lamp]}},frameBudget:{hold(){},release(){}},blockout:{previewSimple:false,coatings:{fine}},
    previewPass,roomLight:()=>lit,headset:null,sceneFrame:undefined as Forge["sceneFrame"]};
  const pictures:string[]=[];
  const run=new SpeedRun(f as unknown as Forge,async()=>{
    lit=false;
    setTimeout(()=>{lit=true;},100);
  },true,async(i,state,c,t)=>{
    const on=state==="on";
    expect([c,t,lit]).toEqual([120,23000,true]);
    expect([!!chair.layers.mask,lamp.castShadow,fine.on,!f.blockout.previewSimple]).toEqual(Array(4).fill(on));
    expect(previewPass.omit).toBe(on?undefined:"All off");
    pictures.push(i+state);
  });
  const tick=setInterval(()=>{
    lamp.castShadow=true;
    run.frame();
    if(!lit)expect(!!chair.layers.mask&&lamp.castShadow&&fine.on&&!f.blockout.previewSimple&&!previewPass.omit).toBe(true);
    f.sceneFrame?.(performance.now(),120,23000,3);
  },15);
  const done=run.run();
  await vi.advanceTimersByTimeAsync(2500);
  clearInterval(tick);
  const result=await done;
  expect(result.rows).toHaveLength(35);
  expect(pictures).toEqual(stops.flatMap((_,i)=>[i+"on",i+"off"]));
  expect(f.sceneFrame).toBeUndefined();
  expect(fine.on&&!!chair.layers.mask&&!previewPass.omit).toBe(true);
  expect(summary(result).slice(1,6).every(line=>line.includes("pictures/s"))).toBe(true);
  expect(summary(result).slice(7,13).map(s=>s.split(" · ")[0]))
    .toEqual(["Furniture","Near shapes","Lamp shadows","Daylight in rooms","Reflections","Wall detail"]);
});

it("bounds a cold guard room once, reports fallback in Copy and retries the passage",async()=>{
  vi.useFakeTimers();
  const pass=new PreviewPass(new Scene());pass.fade.clear();
  const fine={on:true,preparing:false,set(v:boolean){this.on=v;}};
  let at="",on=true,landed=0;
  const changes:number[]=[],progress:string[]=[];
  const f={group:new Group(),fx:{root:new Group()},headset:null,frameBudget:{hold(){},release(){}},
    blockout:{coatings:{fine}},previewPass:pass,sceneFrame:undefined as Forge["sceneFrame"],
    roomLight(value?:boolean){
      if(value!==undefined){on=value;if(!value)changes.push(performance.now()-landed);}
      return on&&at!=="Guard desk";
    }};
  const run=new SpeedRun(f as unknown as Forge,async p=>{
    at=p.name;landed=performance.now();
    if(at==="Guard desk")pass.fade.arrived(landed);
  },true);
  run.onProgress=s=>progress.push(s);
  const timer=setInterval(()=>f.sceneFrame?.(performance.now(),120,21000,3),15);
  const done=run.run();
  await vi.advanceTimersByTimeAsync(4500);
  const result=await done;
  clearInterval(timer);
  expect(changes).toEqual([3000]);
  expect(progress[3]).toBe("4 of 5 · Guard desk");
  expect(on).toBe(true);
  expect(result.rows).toHaveLength(35);
  expect(result.rows.filter(r=>r.warning).map(r=>r.name)).toEqual(Array(7).fill("Guard desk"));
  expect(summary(result).join("\n")).toMatch(/Guard desk .*Room light didn't start here/);
  expect(summary(result).join("\n")).toMatch(/Reflections .*4 lit views/);
  expect(f.sceneFrame).toBeUndefined();
});

it.each(["loading","lighting","measuring"])("stops during %s and releases the editor",async phase=>{
  vi.useFakeTimers();
  const pass=new PreviewPass(new Scene());pass.fade.clear();
  const fine={on:true,preparing:false,set(v:boolean){this.on=v;}};
  const release=vi.fn(),f={group:new Group(),fx:{root:new Group()},headset:null,frameBudget:{hold(){},release},
    blockout:{coatings:{fine}},previewPass:pass,sceneFrame:undefined as Forge["sceneFrame"],roomLight:()=>phase==="measuring"};
  const run=new SpeedRun(f as unknown as Forge,()=>phase==="loading"?new Promise<void>(()=>{}):Promise.resolve());
  const done=expect(run.run()).rejects.toThrow("Test stopped");
  const clock=setInterval(()=>f.sceneFrame?.(performance.now(),100,20000,3),16);
  await vi.advanceTimersByTimeAsync(90);
  run.cancel();
  await done;
  clearInterval(clock);
  expect(f.sceneFrame).toBeUndefined();
  expect(release).toHaveBeenCalledOnce();
  expect(pass.omit).toBeUndefined();
  expect(fine.on).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it("finishes the headset route when all five light jobs stay pending",async()=>{
  vi.useFakeTimers();
  const pass=new PreviewPass(new Scene());
  const fine={on:true,preparing:false,set(v:boolean){this.on=v;}};
  const f={group:new Group(),fx:{root:new Group()},headset:{frameRate:72},frameBudget:{hold(){},release(){}},
    blockout:{coatings:{fine}},previewPass:pass,sceneFrame:undefined as Forge["sceneFrame"],roomLight:()=>false};
  const landings:number[]=[];
  const run=new SpeedRun(f as unknown as Forge,async()=>{
    landings.push(performance.now());
    pass.fade.arrived(performance.now());
  });
  const clock=setInterval(()=>f.sceneFrame?.(performance.now(),100,20000,3),14);
  const done=run.run().then(result=>({result,end:performance.now()}));
  await vi.advanceTimersByTimeAsync(230000);
  const {result,end}=await done;
  clearInterval(clock);
  expect(result.rows).toHaveLength(35);
  expect(result.rows.every(r=>r.warning==="Room light didn't start here"&&r.frames>=357)).toBe(true);
  expect(landings[3]-landings[0]).toBeGreaterThanOrEqual(135000);
  expect(landings[3]-landings[0]).toBeLessThan(136000);
  expect(end-landings[0]).toBeGreaterThanOrEqual(225000);
  expect(end-landings[0]).toBeLessThan(227000);
  expect(pass.fade.open).toBe(true);
});
