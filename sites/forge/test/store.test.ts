import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import type {UiSectionView} from "nswp-sdk/ui";
import { Store } from "../src/store-panel.js";
import { categories, fits, full, matches, shelf } from "../src/store-shelf.js";
import { storeEnabled } from "../src/store-switch.js";
import { railGroups } from "../src/workspace.js";
import { Wrist } from "../src/wrist.js";
import { assetId, putModel, type Asset } from "../src/studio-assets.js";
import { furnitureModels } from "../src/furniture-models.js";
import type { Model } from "../src/studio-model.js";

afterEach(()=>vi.unstubAllGlobals());
const pose={x:0,y:0,z:0,yaw:0,scale:100};

it("keeps the Store out of the normal tools",()=>{
  expect(storeEnabled).toBe(false);
  expect(railGroups.flatMap(([,items])=>[...items])).not.toContain("Store");
});

it("covers only the local models once with searchable titles, rooms and materials",()=>{
  const entries=shelf();
  expect(entries.map(e=>e.id).sort()).toEqual(Object.keys(furnitureModels).sort());
  expect(new Set(entries.map(e=>e.hash)).size).toBe(42);
  expect(entries.every(e=>e.src==="./shelf/"+e.id+".png")).toBe(true);
  expect(matches(entries,"All","tavern")).toHaveLength(11);
  expect(matches(entries,"All","village")).toHaveLength(10);
  expect(matches(entries,"All","  SPINDLE   oak  ").map(e=>e.id)).toEqual(["chair"]);
  expect(matches(entries,"Lighting","tavern").map(e=>e.id)).toEqual(["lantern","chandelier"]);
  expect(matches(entries,"Furniture","barrel")).toHaveLength(0);
  expect(matches(entries,"Props","barrel")).toHaveLength(1);
  expect(categories.slice(1).flatMap(c=>matches(entries,c,""))).toHaveLength(entries.length);
});

function rig(){
  vi.stubGlobal("Image",class {naturalWidth=512;src="";});
  const state:{models?:Asset[]}={};
  const controls={add:vi.fn(),signal:vi.fn()};
  const f={previewEntrance:vi.fn(),
    ready:true, soon:()=>false, inXR:true, view:{active:true}, blockout:{state},
    placing:undefined as {model:Model;yaw:number;scale:number}|undefined,
    setMode(){store.reset();this.placing=undefined;},
    placeModel(model:Model,yaw:number,scale:number){this.setMode();this.placing={model,yaw,scale};},
    refuse:vi.fn(),
  };
  const wrist=new Wrist(f as never);
  const store=new Store(f as never,{controls} as never);
  Object.assign(f,{store,wrist});
  store.open();
  const rows=store.actions();
  const press=(name:string)=>{
    const action=rows.find(a=>a.id==="fg-store-"+name);
    expect(action,name).toBeDefined();
    expect(action!.hidden?.(),name).toBe(false);
    action!.act();
  };
  const draw=()=>{
    const words:string[]=[];
    const context=new Proxy({fillText:(s:string)=>words.push(s)},
      {get:(target,key)=>Reflect.get(target,key)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    const sheet=wrist.workspace()!;
    const frame=sheet.draw(context,{items:rows.filter(a=>!a.hidden?.())} as unknown as UiSectionView,null,0,()=>({left:0,wide:0}));
    for(const b of frame.fixed){
      expect(b.x>=0 && b.x+b.w<=sheet.width && b.y>=0 && b.y+b.h<=sheet.height).toBe(true);
      expect(rows.some(a=>"act:"+a.id===b.id&&!a.hidden?.())).toBe(true);
    }
    return {frame,words};
  };
  return {store,f,controls,press,draw};
}

it("lets the wrist reach every model, go back and filter without typing",()=>{
  const {store,draw,press}=rig();
  const seen:string[]=[];
  expect(draw().words).toContain("Everything here is free");
  for(let page=0;page<6;page++){
    if(page)press("next");
    const {frame}=draw();
    for(const e of store.visible)expect(frame.fixed.some(b=>b.label===e.title)).toBe(true);
    seen.push(...store.visible.map(e=>e.id));
  }
  expect(seen).toEqual(store.entries.map(e=>e.id));
  press("back");
  press("Lighting");
  expect(store.visible.map(e=>e.id)).toEqual(["lamp","lantern","chandelier","streetlamp"]);
  press("close");
  expect(store.active).toBe(false);
});

it("previews at real size under the cursor, turns once per stick movement and clears with the tool",()=>{
  const {f,store,controls,press}=rig();
  press("chair");
  expect(controls.signal).toHaveBeenCalledWith("hide:forge");
  expect(f.placing!.scale).toBe(100);
  expect(store.active).toBe(false);
  expect(f.blockout.state.models).toBeUndefined();
  const brush=new T.Mesh(new T.SphereGeometry(),new T.MeshBasicMaterial());
  brush.position.set(3,1,4);
  for(const size of [.12,.7]){
    brush.scale.setScalar(size);
    store.aim(brush);
    expect(brush.children).toHaveLength(1);
    brush.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(brush.children[0],true);
    expect(box.min.y).toBeCloseTo(1);
    expect(box.max.y).toBeCloseTo(1.914,2);
  }
  store.turn(-1);store.turn(-1);
  expect(f.placing!.yaw).toBe(345);
  store.turn(0);store.turn(1);
  expect(f.placing!.yaw).toBe(0);
  const placed=putModel([],f.placing!.model,pose);
  const original=placed[0].hash;
  f.placing!.model.parts[0].x++;
  f.setMode();
  expect(assetId(placed[0].model)).toBe(original);
  expect(brush.children).toHaveLength(0);
  expect(brush.material.visible).toBe(true);
  brush.geometry.dispose();brush.material.dispose();
});

it("keeps the shelf open when the version limit is reached, but allows an existing model",()=>{
  const {store,f,draw,press}=rig();
  let assets:Asset[]=[];
  for(const e of store.entries.slice(1,9))assets=putModel(assets,e.load(),pose);
  f.blockout.state.models=assets;
  press("chair");
  expect(draw().words).toContain(full);
  expect(store.active).toBe(true);
  expect(f.placing).toBeUndefined();
  press("bar");
  expect(f.placing).toBeDefined();
  f.setMode();
  const crowded=putModel([],store.entries[0].load(),pose);
  crowded[0].poses=Array(64).fill(pose);
  expect(fits(crowded,store.entries[0].load())).toBe(false);
});

it("waits for the overview fade on selection and never changes the view just to browse",()=>{
  const {f,store,press}=rig();
  f.view.active=false;
  let after:()=>void;
  const toggleView=vi.fn((_fit,_point,_explore,done)=>{after=done;});
  Object.assign(f,{toggleView});
  store.open();
  expect(toggleView).not.toHaveBeenCalled();
  press("chair");
  expect(toggleView).toHaveBeenCalledOnce();
  expect(f.placing).toBeUndefined();
  f.view.active=true;
  after!();
  expect(store.previewing).toBe(true);
  f.setMode();
});

it("uses the local picture index before building a chosen model and rejects stale entries",()=>{
  const entries=shelf();
  const index=Object.fromEntries(entries.map(e=>[e.id,{hash:e.hash,finishes:e.load().parts.map(p=>p.finish)}]));
  vi.stubGlobal("__storeIndex",index);
  const build=vi.spyOn(furnitureModels,"chair");
  try{
    const cached=shelf();
    expect(build).not.toHaveBeenCalled();
    expect(assetId(cached[0].load())).toBe(entries[0].hash);
    expect(build).toHaveBeenCalledOnce();
    index.chair.hash=index.bar.hash;
    expect(()=>shelf()[0].load()).toThrow(/refreshing/);
  } finally { build.mockRestore(); }
});

it("adds one Store shortcut to the tool rail only when switched on",async()=>{
  vi.stubGlobal("__store",true);
  vi.resetModules();
  const {railGroups}=await import("../src/workspace.js");
  expect(railGroups.flatMap(([,keys])=>[...keys]).filter(k=>k==="Store")).toHaveLength(1);
  const {Wrist:EnabledWrist}=await import("../src/wrist.js");
  const wrist=new EnabledWrist({inXR:true,blockout:{},previewMode:{},closeStudio(){}} as never);
  const act=vi.fn();
  const button=wrist.shortcuts([{id:"fg-tab-store",label:"Store",act}],()=>false)
    .find(a=>a.id==="arm-store")!;
  expect(button.hidden?.()).toBe(false);
  button.act();
  expect(act).toHaveBeenCalledOnce();
});
