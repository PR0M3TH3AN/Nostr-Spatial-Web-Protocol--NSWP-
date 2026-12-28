import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "../src/forge.js";
import { installLayers } from "../src/layers-live.js";
import { newWorld } from "../src/new-world.js";
import { layersNew, type PlaceRequest } from "../src/layers-new.js";
import type { newWorldView } from "../src/new-world-view.js";
import { checkGround, type GroundJob } from "../src/layers-worker.js";
import { TerrainMesh } from "../src/visibility.js";
import { normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

vi.hoisted(()=>vi.stubGlobal("__forgeLayers",true));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it.each([false,true])("uses the Settings actions and restores the same Three objects (ground tour %s)",async tour=>{
  vi.useFakeTimers();
  const source=normalize({seed:13,terrain:{heightMm:0},studio:{...studio(),plants:[{kind:"oak",x:1100,z:2000}]},
    edits:[{id:1,op:"add",radiusMm:3100,pointsMm:[[12000,4000,0]]}]});
  const bytes=recipeText(source),group=new T.Group(),ground=new TerrainMesh(),tree=new T.Mesh();
  tree.name="forge-oak";
  group.add(ground,tree);
  const masks=group.children.map(m=>m.layers.mask);
  const relief:number[]=[];
  class LocalWorker {
    onmessage?:(e:{data:unknown})=>void;
    terminate(){}
    postMessage(job:GroundJob|{keys:string[];recipe:Recipe;job:number}){
      if("layers" in job)return this.onmessage?.({data:checkGround(structuredClone(job))});
      const stroke=structuredClone(job.recipe.edits[0]) as {reliefSeed?:number};
      relief.push(stroke.reliefSeed!);
      for(const key of job.keys)this.onmessage?.({data:{job:job.job,key,mesh:{
        positions:new Float32Array(9),normals:new Float32Array(9),indices:new Uint16Array([0,1,2]),
        wear:new Uint8Array(3),paint:new Uint8Array(24),fullCount:3,
      }}});
    }
  }
  vi.stubGlobal("Worker",LocalWorker);
  vi.stubGlobal("document",{baseURI:"file:///local/"});
  vi.stubGlobal("location",{search:tour?"?layers=1&groundTour=1":"?layers=1"});
  const rows:UiAction[]=[],say=vi.fn(),plants=vi.fn(),again=vi.fn();
  const kit={controls:{add:(...a:UiAction[])=>rows.push(...a),say}};
  const f={ready:true,view:{active:false},recipe:()=>source,group,setMode:vi.fn(),
    transitioning:false,toggleView(){
      this.transitioning=true;
      setTimeout(()=>{this.view.active=true;this.transitioning=false;},140);
    },
    wrist:{} as {groundUndo?:(press:boolean)=>boolean},blockout:{
      planting:{apply:plants},refreshPlants:again,terrainMaterial:()=>new T.MeshBasicMaterial(),
    }};
  installLayers(kit as unknown as WorldKit,f as unknown as Forge);
  const row=(id:string)=>rows.find(r=>r.id==="fg-access-layers-"+id)!;
  const press=async(id:string)=>{
    expect(row(id).section).toBe("world-settings");
    expect(row(id).hidden!()).toBe(false);
    await row(id).act();
    expect(say).not.toHaveBeenCalled();
  };
  const first=press("new");
  await vi.advanceTimersByTimeAsync(90);
  expect(ground.visible).toBe(true);
  await vi.advanceTimersByTimeAsync(80);
  await first;
  expect(ground.visible).toBe(false);
  expect(group.getObjectByName("Ground comparison")?.children.length).toBeGreaterThan(1);
  expect(group.getObjectByName("Hand work")).toBeDefined();
  vi.advanceTimersByTime(1900);
  expect(group.getObjectByName("Hand work")).toBeUndefined();
  const late=new TerrainMesh();
  group.add(late);
  expect(late.visible).toBe(false);
  await press("another");
  await press("leave");
  expect(late.visible).toBe(true);
  group.remove(late);
  expect(group.children).toEqual([ground,tree]);
  expect(ground.visible).toBe(true);
  // Two comparisons place the plants themselves. Going back asks the editor for its own, on the ground as it is drawn.
  expect(plants).toHaveBeenCalledTimes(tour?0:2);
  expect(again).toHaveBeenCalledTimes(tour?0:1);
  await press("new");
  await press("take");
  if(tour){
    const firstKeep=group.getObjectByName("Ground comparison");
    expect(firstKeep).toBeDefined();
    await press("new");
    await press("take");
    expect(group.getObjectByName("Ground comparison")).not.toBe(firstKeep);
    await press("undo");
    expect(group.getObjectByName("Ground comparison")).toBe(firstKeep);
    await press("original");
    expect(group.children).toEqual([ground,tree]);
    expect(group.children[0]).toBe(ground);
    expect(group.children[1]).toBe(tree);
    expect(ground.visible).toBe(true);
    expect(row("undo").hidden!()).toBe(true);
    await press("new");
    await press("take");
  }
  expect(f.wrist.groundUndo!(false)).toBe(true);
  expect(f.wrist.groundUndo!(true)).toBe(true);
  expect(f.wrist.groundUndo!(true)).toBe(false);
  expect(ground.visible).toBe(true);
  expect(relief.length).toBeGreaterThan(2);
  expect(new Set(relief)).toEqual(new Set([13]));
  await press("layers");
  await press("plants-eye");
  expect(tree.layers.mask).toBe(0);
  await press("plants-eye");
  if(tour){
    expect(plants).not.toHaveBeenCalled();
    expect(again).not.toHaveBeenCalled();
    expect(row("plants-lock").hidden!()).toBe(true);
  }else await press("ground-lock");
  await press("back");
  expect(row("new").hidden!()).toBe(!tour);
  expect(group.children.map(m=>m.layers.mask)).toEqual(masks);
  expect(recipeText(source)).toBe(bytes);
  vi.advanceTimersByTime(30000);
  expect(vi.getTimerCount()).toBe(0);
});

it("uses the placed rows for a turn and for Create, and rejects a late picture after a change",()=>{
  const jobs:PlaceRequest[]=[],replies:((r:Recipe)=>void)[]=[];
  class LocalWorker {
    onmessage?:(e:{data:unknown})=>void;
    terminate(){}
    postMessage(job:PlaceRequest){
      jobs.push(job);
      replies.push(recipe=>this.onmessage?.({data:{recipe,frame:{pixels:new Uint8ClampedArray(4),width:1,height:1}}}));
    }
  }
  vi.stubGlobal("Worker",LocalWorker);
  vi.stubGlobal("ImageData",class {});
  vi.stubGlobal("document",{baseURI:"file:///local/",createElement:()=>({getContext:()=>({putImageData(){}})})});
  const base=normalize({seed:19,terrain:{heightMm:2000}}),placed=normalize({...base,studio:{...studio(),plants:[{kind:"pine",x:1000,z:2000}]}});
  const show=vi.fn();
  const view=layersNew({show,recipe:base,revision:0,error:"",close:vi.fn()} as unknown as ReturnType<typeof newWorldView>,vi.fn());
  const settings:PlaceRequest["settings"]=[19,64,"valley",50,60,{erosion:0,rivers:true,vegetation:true}];
  view.show(settings,30,40);
  expect(show.mock.calls[0]![0][5]).toMatchObject({rivers:false,vegetation:false});
  view.place();
  expect(view.recipe).toBeUndefined();
  view.show(settings,45,40);
  view.show(settings,60,40);
  expect(jobs).toHaveLength(1);
  replies[0]!(placed);
  expect(view.recipe).toBeUndefined();
  expect(jobs).toHaveLength(2);
  expect(jobs[1]!.turn).toBe(60);
  expect(jobs[1]!.placed).toBe(placed);
  replies[1]!(placed);
  expect(view.recipe).toBe(placed);
  view.show(settings,90,40);
  view.show([22,64,"valley"],90,40);
  replies[2]!(placed);
  expect(view.placed).toBe(false);
  view.close();
});

it.each([false,true])("offers placement before Create only behind both switches (wrist %s)",async xr=>{
  vi.stubGlobal("__forgeLayers",true);
  vi.stubGlobal("document",{baseURI:"file:///local/",createElement:()=>({getContext:()=>({putImageData(){}})})});
  vi.stubGlobal("ImageData",class {});
  const base=normalize({seed:42,terrain:{heightMm:1400}});
  const planted=normalize({...base,studio:{...studio(),plants:[{kind:"oak",x:1100,z:2000}]}});
  class Worker {
    onmessage?:(e:{data:unknown})=>void;
    terminate(){}
    postMessage(job:{model?:unknown;placed?:Recipe}){
      const recipe=job.model?base:job.placed??planted;
      this.onmessage?.({data:{recipe,frame:{pixels:new Uint8ClampedArray(4),width:1,height:1,min:0,max:1}}});
    }
  }
  vi.stubGlobal("Worker",Worker);
  for(const enabled of [false,true]){
    vi.stubGlobal("location",{search:enabled?"?layers=1":""});
    const create=vi.fn(async(_r:Recipe)=>{});
    const maker=newWorld({refresh:vi.fn(),blocked:()=>false,xr:()=>xr,unsaved:()=>false,save:vi.fn(),name:()=>"Workshop",create});
    const row=(name:string)=>maker.rows.find(r=>r.id==="fg-"+name)!;
    await row("flat").act();
    await row("terrain-valley").act();
    await row("auto-vegetation").act();
    await row("auto-rivers").act();
    if(enabled){
      expect(row("seed")).toBeUndefined();
      expect(row("new").hidden!()).toBe(true);
      expect(row("place-woods").hidden!()).toBe(false);
      await row("new").act();
      expect(create).not.toHaveBeenCalled();
      await row("place-woods").act();
      expect(row("place-woods").hidden!()).toBe(true);
    }else{
      expect(row("seed").hidden!()).toBe(false);
      expect(row("place-woods")).toBeUndefined();
    }
    expect(row("new").hidden!()).toBe(false);
    await row("new").act();
    expect(create.mock.calls[0]![0]).toBe(enabled?planted:base);
    maker.close();
  }
});
