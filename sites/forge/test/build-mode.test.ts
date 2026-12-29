import {it,expect,vi} from "vitest";
import {studio,layout,type Block} from "../src/voxel/studio.js";
import {rotate,translate} from "../src/voxel/frame.js";
import {patternAt,onFace,worldBasis} from "../src/voxel/skins.js";
import {pull,Handles} from "../src/handles.js";
import {newRecipe,recipeText,normalize} from "../src/voxel/recipe.js";
import {anchorRoom} from "../src/build-anchor.js";
import {buildMode,chooseMode,roomDrawn} from "../src/build-mode.js";
import type {Forge} from "../src/forge.js";
vi.hoisted(()=>vi.stubGlobal("__buildMode",true));
const room=():Block=>({type:"room",x:1000,y:500,z:-4000,w:6000,h:3200,d:4000,thickness:200,finish:"gray",roof:true,
  skins:[{on:"floor",finish:"rock",turn:20,x:-200,scale:150},{on:"-Z",side:"in",finish:"rock",cladding:"stone",y:50,x:80,turn:30}]});
const sample=(b:Block,i:number,x=3000,y=1400,z=-2000)=>{
  const k=b.skins![i];return patternAt(k,onFace(worldBasis(b,k.on,k.side),[x,y,z]));
};
const same=(a:number[],b:number[])=>a.forEach((v,i)=>expect(v).toBeCloseTo(b[i],3));
it("keeps diagonal tiles in world space through a turn and saves only placement",()=>{
  const a=room(),s={...studio(),blocks:[a]};rotate(s,0,9000);
  const b=anchorRoom(a,s.blocks[0],"world");
  for(const x of [3000,3750])same(sample(a,0,x),sample(b,0,x));
  const r=normalize({...newRecipe(1),studio:{...s,blocks:[b]}});
  expect(r.format).toBe(22);expect(recipeText(r)).not.toContain("anchor");
  same(sample(a,0),sample(normalize(JSON.parse(recipeText(r))).studio!.blocks[0],r.studio!.blocks[0].skins!.findIndex(k=>k.on==="floor")));
});
it("keeps the same brick on the piece or at the same world point",()=>{
  const a=room(),s={...studio(),blocks:[a]};translate(s,0,1000,250);
  for(const i of [0,1]){
    same(sample(a,i),sample(anchorRoom(a,s.blocks[0],"piece"),i,4000,1400,-1750));
    same(sample(a,i),sample(anchorRoom(a,s.blocks[0],"world"),i));
    for(const side of ["-X","+X"] as const)for(const mode of ["piece","world"] as const)
      same(sample(a,i),sample(anchorRoom(a,pull(a,side,500),mode),i));
  }
});
it("pull dots remain on move with Build on only, and go while something is turned",()=>{
  const h=new Handles();
  for(const tool of ["move"] as const){
    h.show(room(),1,true,tool,[],false);expect(h.mesh.visible).toBe(false);
    h.show(room(),1,true,tool,[],true);expect(h.mesh.count).toBe(5);expect(h.mesh.visible).toBe(true);
  }
  h.show(room(),1,true,"rotate",[],true);expect(h.mesh.visible).toBe(false);
  // The parts chosen on the bar are dots themselves.
  h.focus="Edge";h.show(room(),1,true,"rotate",[],true);expect(h.mesh.visible).toBe(true);
});
it("returns to the same selection and tool without changing the world",()=>{
  const state=layout({...studio(),blocks:[room()]});
  const b={state,pick:null as any,tool:null,highlight(){},get selectedBlock(){return this.pick?state.blocks[this.pick.index]:undefined}};
  const f={panel:"terrain",mode:"dig",blockout:b,wrist:{open(){},home(){}},setMode(mode:any,tool:any){this.mode=mode;b.tool=tool;if(!tool)b.pick=null},closeStudio(){},refreshActions(){}} as unknown as Forge;
  const original=JSON.stringify(state);
  chooseMode(f,"Build");expect(b.tool).toBe("room");
  b.pick={index:0,light:false};roomDrawn(f);
  expect(b.tool).toBe("room");
  chooseMode(f,"World");expect(f.mode).toBe("dig");
  chooseMode(f,"Build");expect(buildMode(f).name).toBe("Build");
  expect(b.selectedBlock).toBe(state.blocks[0]);expect(JSON.stringify(state)).toBe(original);
});

import {buildChoices} from "../src/build-choices.js";
import {armBar,buildArmActions} from "../src/build-arm.js";
import {armWorkspace} from "../src/arm-workspace.js";
import {railGroups,toolLabels,topGroups} from "../src/workspace.js";
import {partTool} from "../src/build-tools.js";
import type {UiAction,UiSectionView} from "nswp-sdk/ui";
function editor(){
  const state=layout({...studio(),blocks:[room()]});
  const b={state,building:true,pick:{index:0,light:false},tool:"select",alignment:{mode:"Magnet"},handles:{},
    get selectedBlock(){return this.pick?state.blocks[this.pick.index]:undefined},highlight(){}};
  const f={panel:"build",mode:"off",blockout:b,wrist:{open(){},home(){}},previewMode:{mode:"game"},editing:true,inXR:true,
    view:{active:true},closeStudio(){},refreshActions(){},refuse(reason:string){throw Error(reason)}} as unknown as Forge;
  buildMode(f).place="Build";return f;
}
it("uses a single room choice and keeps the new look for the next room",async()=>{
  const f=editor(),b=f.blockout,actions:UiAction[]=[];
  let count=0;
  buildChoices(f,row=>actions.push(row),async edit=>{edit(b.state);count++;},()=>"+X");
  const use=async(id:string)=>{
    const row=actions.find(r=>r.id==="fg-room-card-"+id)!;
    expect(row.hidden?.()).toBe(false);await row.act();expect(row.on?.()).toBe(true);
  };
  await use("look-timber");expect(b.profile).toBe("timber");expect(count).toBe(1);
  await use("roof-hip");expect(b.selectedBlock?.roofStyle).toBe("hip");expect(count).toBe(2);
  expect(layout(b.state).blocks[0].skins).toEqual(b.selectedBlock!.skins);
  b.building=false;expect(actions.every(a=>a.hidden?.())).toBe(true);
});
it("shares mode, picture, view and fold targets on the wrist without overlap",()=>{
  vi.stubGlobal("Path2D",class{});
  const f=editor(),s=buildMode(f),actions=buildArmActions(f,()=>{},()=>{},()=>false);
  const g=new Proxy({measureText:(s:string)=>({width:s.length*9})},{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const ids=[...railGroups,...topGroups].flatMap(([,keys])=>keys.map(k=>"arm-"+k.toLowerCase()));
  const section={items:[...actions,...[...ids,"fg-align","fg-free","fg-trace","fg-grip-move","fg-grip-rotate","fg-grip-scale","fg-room-card-look-timber"].map(id=>({id,label:id}))]} as unknown as UiSectionView;
  for(const state of ["build","view","mode"]){
    s.folded.clear();s.menu=state==="mode";s.view=state==="view";
    const sheet=armWorkspace(f,false,"room"),{fixed,rows}=sheet.draw(g,section,"act:arm-b-mode",0,()=>({left:0,wide:1}));
    expect(fixed.some(a=>a.id==="act:arm-b-mode")).toBe(true);
    expect(fixed.some(a=>a.id==="act:arm-b-Studio")).toBe(s.menu);
    expect(fixed.some(a=>a.id==="act:arm-b-Top")).toBe(s.view);
    const stand=fixed.find(a=>a.id==="act:arm-b-stand")!;
    expect(stand.x+stand.w).toBeLessThan(839);
    expect(fixed.some(a=>a.id==="act:arm-b-table")).toBe(s.view);
    expect(rows.some(a=>a.id==="act:fg-room-card-look-timber")).toBe(true);
    for(const [i,a] of fixed.entries()){
      expect(a.x+a.w).toBeLessThanOrEqual(sheet.width);
      expect(a.y+a.h).toBeLessThanOrEqual(sheet.height);
      for(const b of fixed.slice(i+1))if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y)throw Error(a.id+" overlaps "+b.id);
    }
  }
  // A menu isn't lit, whatever is chosen in it.
  s.projection="Top";s.view=true;
  const bar=vi.fn();armBar(f,bar,0,0);
  expect(bar.mock.calls.find(([id])=>id==="act:arm-b-view")![6]).toBeFalsy();
  s.projection=undefined;s.view=false;
  partTool(f,"Point");expect(f.blockout.handles.clip).toBe(f.blockout.selectedBlock);
  partTool(f,"Object");expect(f.blockout.handles.clip).toBeUndefined();
});

it("keeps floor and ceiling registration through a move and turn in either order",()=>{
  const a=room();
  a.skins!.push({on:"ceiling",finish:"gray",x:120,y:35,turn:317,scale:95});
  for(const angle of [1500,9000,18000,27000])for(const firstTurn of [true,false]){
    const s={...studio(),blocks:[a]};
    let before=a;
    for(const [op,turn] of [firstTurn,!firstTurn].entries()){
      if(turn)rotate(s,0,angle);else translate(s,0,500,-200);
      const moved=anchorRoom(before,s.blocks[0],"world");
      for(const i of [0,2])for(const x of [3000,3500]){
        const origin=sample(a,i,x),previous=sample(before,i,x),next=sample(moved,i,x);
        // Two offsets rounded independently to the nearest millimeter per operation.
        // Bound displacement in physical space, including the tile's scale.
        const mm=(from:number[])=>Math.hypot(...next.map((v,j)=>v-from[j]))*10*a.skins![i].scale!;
        expect(mm(previous)).toBeLessThanOrEqual(Math.SQRT1_2+1e-8);
        expect(mm(origin)).toBeLessThanOrEqual((op+1)*Math.SQRT1_2+1e-8);
      }
      s.blocks[0]=before=moved;
    }
  }
});
it("keeps wall courses aligned at the room center when lifted and turned",()=>{
  const a=room(),s={...studio(),blocks:[a]};rotate(s,0,9000);
  const moved=anchorRoom(a,{...s.blocks[0],y:900},"world");
  same(sample(a,1,4000,0,-2000),sample(moved,1,4000,0,-2000));
  same(sample(a,1,4000,1500,-2000),sample(moved,1,4000,1500,-2000));
});
it("does not retarget a missing room to the next one, and leaves a held tool alone",()=>{
  const f=editor(),s=buildMode(f),b=f.blockout;
  const mock=f as any;
  mock.setMode=vi.fn((mode:string,tool:string)=>{mock.mode=mode;b.tool=tool as any;});
  mock.closeStudio=vi.fn();
  mock.busyDrawing=true;
  expect(()=>chooseMode(f,"World")).toThrow("Finish");
  expect(s.name).toBe("Build");expect(mock.setMode).not.toHaveBeenCalled();
  mock.busyDrawing=false;
  chooseMode(f,"World");
  b.state.blocks[0]={...room(),x:14000};
  chooseMode(f,"Build");
  expect(b.pick).toBeNull();
});
it("opens the wrist switch on the first press and retains the page on return",()=>{
  const f=editor(),s=buildMode(f),wrist=f.wrist as any;
  wrist.at="skins";wrist.open=vi.fn();
  (f as any).setMode=vi.fn();
  const commands=buildArmActions(f,()=>{},()=>{},()=>false);
  const press=(key:string)=>commands.find(r=>r.id==="arm-b-"+key)!.act();
  s.pressed=s.menu=true;
  press("mode");expect(s.menu).toBe(true);
  press("World");expect(s.name).toBe("World");expect(s.menu).toBe(false);
  press("mode");press("Build");expect(s.name).toBe("Build");
  expect(wrist.open).toHaveBeenLastCalledWith("skins");
});

import {made} from "./workshop-page.js";
it("gives the workshop the same world lock and a single undoable edit",async()=>{
  const t=made(),add=await t.build("hall",[{do:"place",kind:"room",set:{x:0,z:0,y:5,w:6,d:5,roof:"gable",
    surfaces:[{on:"floor",finish:"rock",x:.2,y:.15,scale:110,turn:20}]}}]);
  expect(add.ok,add.error).toBe(true);
  const [piece]=add.pieces,prior=recipeText(t.page.recipe()),a=t.state().blocks[0];
  const move=await t.build("align",[{do:"change",piece,set:{x:1,z:1,turn:90,anchor:"world"}}]);
  expect(move.ok,move.error).toBe(true);
  const shifted=t.state().blocks[0];
  same(sample(a,0),sample(shifted,0));
  const text=recipeText(t.page.recipe());
  expect(text).not.toContain("anchor");
  t.undo();expect(recipeText(t.page.recipe())).toEqual(prior);
  t.redo();expect(recipeText(t.page.recipe())).toEqual(text);
  const bad=await t.build("unknown",[{do:"change",piece,set:{x:2,anchor:"other"}}]);
  expect(bad.ok).toBe(false);
  expect(recipeText(t.page.recipe())).toEqual(text);
});

import * as T from "three";
import { Forge as Editor } from "../src/forge.js";
import { lakeside } from "../src/lakeside.js";
import { memory } from "./device-memory.js";
import type { MeshAnswer,MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";

async function liveCabin(check:(f:Editor,scene:T.Scene,camera:T.PerspectiveCamera,jobs:ReturnType<typeof vi.fn>)=>void,source=lakeside()){
  const jobs=vi.fn();
  class Terrain {
    constructor(url:URL){if(String(url).endsWith("plant-card-worker.js"))throw Error("No painter worker");}
    onmessage!:(event:{data:MeshAnswer})=>void;
    postMessage({job,keys}:MeshJob){
      jobs();
      for(const key of keys??[])queueMicrotask(()=>this.onmessage({data:{job,key,fieldMs:0,meshMs:0,digest:null,
        mesh:{positions:new Float32Array([0,0,0,0,0,1,1,0,0]),normals:new Float32Array(9),
          wear:new Uint8Array(3),paint:new Uint8Array(24),worn:false,indices:new Uint32Array([0,1,2])}}}));
    }
  }
  const pen:object=new Proxy({},{get:(_,key)=>key==="measureText"?()=>({width:10}):()=>pen,set:()=>true});
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({width:1,height:1,style:{},getContext:()=>pen})});
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("Worker",Terrain);
  try{
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(68,1.6,.05,800);
    camera.position.set(-2,1.65,-2.5);camera.rotation.y=Math.PI/2;scene.add(camera);
    const kit={scene,camera,head:camera.position.clone(),sign:()=>new T.Sprite(),audio:{context:{state:"suspended"}},
      controls:{say(){},add(){},means:()=>({done(){}})},editView:(move:()=>void)=>move(),sound(){},note(){}} as unknown as WorldKit;
    const f=new Editor(kit,source);
    expect(await f.build(false)).toBe(true);
    Object.assign(f,{camera});
    await check(f,scene,camera,jobs);
  }finally{vi.restoreAllMocks();vi.unstubAllGlobals();}
}

it("keeps the live cabin, neighbor, pond, terrain, light and camera through both switches",()=>liveCabin((f,scene,camera,jobs)=>{
    const b=f.blockout,state=b.state,world=f.group,drawing=f.recipe(),water=b.water,sky=b.atmosphere;
    const terrain=[...f["meshes"].values()],pond=world.getObjectByName("forge-water");
    const lights=world.children.filter((child):child is T.Light=>child instanceof T.Light);
    expect(terrain.length).toBeGreaterThan(0);expect(pond).toBeDefined();
    expect(state.blocks.filter(p=>p.type==="room").length).toBeGreaterThanOrEqual(2);
    expect(lights.some(l=>l instanceof T.DirectionalLight)).toBe(true);
    expect(lights.some(l=>l instanceof T.PointLight)).toBe(true);
    const load=vi.spyOn(f,"load"),apply=vi.spyOn(b,"apply"),studio=vi.fn(),turn=vi.spyOn(f,"toggleView");
    for(const table of [false,true]){
      Object.defineProperty(f,"inXR",{configurable:true,get:()=>table});
      if(table)f.view.fit(camera,true,camera.position);
      else f.view.active=false;
      scene.updateMatrixWorld(true);
      const pose=camera.matrixWorld.clone(),map=world.matrixWorld.clone();
      const objects=world.children.slice(),surfaces=terrain.map(m=>m.geometry);
      const boxes=b["boxes"],instances=boxes.instanceMatrix.array.slice(0,boxes.count*16);
      expect(boxes.count).toBeGreaterThan(0);
      const visible=pond!.visible,rooms=state.blocks.slice();
      const lightState=()=>lights.map(l=>[l.visible,l.intensity,l.color.getHex(),...l.position.toArray()]);
      const lit=lightState();
      jobs.mockClear();
      for(const name of ["Build","World"] as const){
        chooseMode(f,name,studio);
        scene.updateMatrixWorld(true);
        expect(buildMode(f).name).toBe(name);
        expect(f.editorCamera).toBe(camera);expect(camera.matrixWorld.equals(pose)).toBe(true);
        expect(f.group).toBe(world);expect(world.parent).toBe(scene);expect(world.visible).toBe(true);
        expect(f.view.active).toBe(table);expect(world.matrixWorld.equals(map)).toBe(true);
        expect(f.recipe()).toBe(drawing);expect(f.blockout).toBe(b);expect(b.state).toBe(state);
        expect(b.water).toBe(water);expect(world.getObjectByName("forge-water")).toBe(pond);expect(b.atmosphere).toBe(sky);
        expect(objects.every(o=>o.parent===world&&world.children.includes(o))).toBe(true);
        expect(terrain.every((m,i)=>m.geometry===surfaces[i])).toBe(true);
        expect(b["boxes"]).toBe(boxes);
        expect(boxes.instanceMatrix.array.slice(0,boxes.count*16)).toEqual(instances);
        expect(pond!.visible).toBe(visible);
        expect(rooms.every((p,i)=>b.state.blocks[i]===p)).toBe(true);
        expect(lightState()).toEqual(lit);
        for(const spy of [studio,turn,apply,load,jobs])expect(spy).not.toHaveBeenCalled();
      }
    }
}));

it("never requests a regional edit or full copy by switching to Build",()=>liveCabin(f=>{
  const editStream=vi.fn(),tool=f.blockout.tool,scene=f.group;
  Object.assign(f,{stream:{editing:false},editStream,refuse:vi.fn()});
  for(const editing of [false,true]){
    Object.assign(f.stream!,{editing});
    chooseMode(f,"Build");
    expect(editStream).not.toHaveBeenCalled();
    expect(buildMode(f).name).toBe("World");
    expect(f.group).toBe(scene);expect(f.blockout.tool).toBe(tool);
    expect(f.refuse).toHaveBeenCalledWith(expect.stringContaining("full copy"));
  }
}));

import {chosen} from "../src/delete-chosen.js";
import {skinTools} from "../src/skin-tools.js";

it("keeps a menu side separate from the other mode's floor and never widens Delete",()=>liveCabin(async f=>{
  const b=f.blockout,rows=new Map<string,UiAction>();
  const select=()=>{f.panel="build";f.setMode("off","select");b.pick={light:false,index:0};};
  select();
  skinTools(f,{add:r=>rows.set(r.id,r),hidden:()=>false,refresh(){},wall:()=>"-X",
    environment:{slider(){},openMaterial(){}} as never,change:async edit=>{
      const s=structuredClone(b.state);edit(s);await f.change(s);
    }});
  const face=(id:string)=>rows.get("fg-skin-"+id)!;
  face("face-floor").act();
  chooseMode(f,"Build");buildMode(f).select("Face");
  face("face-0").act();face("side-out").act();
  const outside=b.chosenFace!;
  expect(outside.side).toBe("out");
  expect(chosen(f)).toBeUndefined();
  // Whether a pattern stays in place belongs to the finishes of Build.
  const prior=JSON.stringify(b.state);
  expect(["stay-world","stay-piece"].map(id=>[face(id).hidden!(),face(id).on!()])).toEqual([[false,false],[false,true]]);
  face("stay-world").act();
  expect(buildMode(f).anchor).toBe("world");expect(face("stay-world").on!()).toBe(true);
  expect(JSON.stringify(b.state)).toBe(prior);
  chooseMode(f,"World");
  expect(face("stay-world").hidden!()).toBe(true);
  expect(face("face-floor").on?.()).toBe(true);
  expect(chosen(f)).toBeUndefined();
  await face("look-brick").act();
  chooseMode(f,"Build");
  expect(b.chosenFace).toEqual(outside);
  expect(face("side-out").on?.()).toBe(true);
  await face("look-brick").act();
  expect(b.selectedBlock?.skins).toEqual(expect.arrayContaining([
    expect.objectContaining({on:"floor",tint:0xa45c46}),
    expect.objectContaining({...outside,tint:0xa45c46}),
  ]));
}));

it("queues just the last mode request through a Studio hold and a pending edit",()=>{
  const f=editor(),s=buildMode(f),mock=f as any;
  mock.panel="studio";mock.bench={holdingTool:true};mock.refuse=vi.fn();
  mock.closeStudio=vi.fn(()=>{mock.panel="terrain"});mock.setMode=vi.fn();
  chooseMode(f,"Build");chooseMode(f,"World");s.afterRelease();
  expect(s.name).toBe("Studio");
  mock.bench.holdingTool=false;mock.transitioning=true;s.afterRelease();
  expect(s.name).toBe("Studio");
  mock.transitioning=false;s.afterRelease();s.afterRelease();
  expect(s.name).toBe("World");expect(mock.closeStudio).toHaveBeenCalledTimes(1);
});

it("preserves floor and ceiling placement at the room center through a fractional round trip",()=>{
  const first={...room(),x:21000,z:-2000};
  first.skins!.push({on:"ceiling",x:200,y:150,turn:20,finish:"rock"});
  const s={...studio(),blocks:[first]};
  for(const angle of [40,80,0]){
    const before=s.blocks[0];rotate(s,0,angle);
    const after=s.blocks[0]=anchorRoom(before,s.blocks[0],"world");
    for(const i of [0,2]){
      const a=sample(first,i,24000,500,0),b=sample(after,i,24000,500,0);
      expect(1000*Math.hypot(a[0]-b[0],a[1]-b[1])).toBeLessThan(1);
    }
  }
  expect(s.blocks[0].skins).toEqual(first.skins);
});

it("has Select in hand in front of a building, and Room on empty ground",async()=>{
  await liveCabin(f=>{
    expect(f.blockout.pick).toBeNull();
    chooseMode(f,"Build");expect(f.blockout.tool).toBe("select");
  });
  // The cabin is behind them, then too far away to be meant.
  await liveCabin((f,_,camera)=>{
    camera.position.set(60,1.65,-2.5);camera.rotation.y=-Math.PI/2;camera.updateMatrixWorld(true);
    chooseMode(f,"Build");expect(f.blockout.tool).toBe("room");
  });
  await liveCabin((f,_,camera)=>{
    camera.position.set(60,1.65,-2.5);camera.updateMatrixWorld(true);
    chooseMode(f,"Build");expect(f.blockout.tool).toBe("room");
  });
});
it("returns to the exact cut, then drops the selection if that cut is gone",()=>liveCabin(f=>{
  const b=f.blockout;
  chooseMode(f,"Build");
  b.pick={light:false,index:0};
  buildMode(f).select("Face");
  const p=b.selectedBlock!;
  // Use the real editor's cut selector. The neighboring cut must not inherit Delete.
  const cut={on:"-X" as const,points:[[900,600],[1500,600],[1500,1200],[900,1200]] as [number,number][],depth:-60};
  p.cuts=[cut,{...cut,depth:-80}];
  b.penFace.select(p,0,0);
  chooseMode(f,"World");chooseMode(f,"Build");
  expect(chosen(f)?.row).toBe("fg-skin-draw-delete");
  expect(b.penFace.selected?.cut).toEqual(cut);
  chooseMode(f,"World");
  p.cuts.shift();
  chooseMode(f,"Build");
  expect(b.pick).toBeNull();
  expect(chosen(f)).toBeUndefined();
}));

it("resumes the painted region over a newer layout, leaving the layout intact",()=>liveCabin(async f=>{
  const e=f.elevation,rows=new Map<string,UiAction>();
  f.view.active=true;
  e.actions(r=>rows.set(r.id,r));
  rows.get("fg-elevation-open")!.act();rows.get("fg-elevation-new")!.act();
  expect(e.begin(new T.Vector3(1,0,1),"mouse")).toBe(true);
  e.extend(new T.Vector3(6,0,2));
  chooseMode(f,"Build");
  const s=buildMode(f);s.afterRelease();
  expect(s.name).toBe("World");
  e.end();
  const points=structuredClone(e.draft!.local!.strokes);
  s.afterRelease();
  expect(s.name).toBe("Build");
  expect(e.open).toBe(false);
  const next=structuredClone(f.blockout.state);
  next.blocks.push(room());
  await f.change(next);
  const now=f.recipe();
  chooseMode(f,"World");
  try{
    expect(e.paintingRegion).toBe(true);
    expect(e.draft!.local!.strokes).toEqual(points);
    expect(e.draft!.source).toBe(now);
    expect(e.draft!.recipe().studio).toEqual(now.studio);
  }finally{e.close();}
},landscapeWorld(3,64,"dunes")));

import {landscapeWorld} from "../src/landscape-world.js";

it.each([false,true])("comes back to the painted region on the wrist, trigger still held: %s",held=>liveCabin(f=>{
  Object.defineProperty(f,"inXR",{value:true});
  f.view.active=true;
  const e=f.elevation,w=f.wrist,s=buildMode(f),rows:UiAction[]=[];
  e.actions(r=>rows.push(r));
  const all=[...w.rows(...rows),...w.shortcuts(rows,()=>false)];
  const press=(id:string)=>{
    const row=all.find(r=>r.id===id)!;
    expect(row.hidden?.(),id).not.toBe(true);
    row.act();
  };
  const mode=(name:string)=>{press("arm-b-mode");press("arm-b-"+name);};
  press("arm-heightmap");press("fg-elevation-new");
  expect(e.begin(new T.Vector3(1,0,1),0)).toBe(true);
  e.extend(new T.Vector3(9,0,2));
  if(held)mode("Build");
  expect(s.name).toBe("World");
  e.end();
  const points=structuredClone(e.draft!.local!.strokes);
  expect(points).toHaveLength(5);
  if(held)s.afterRelease();else mode("Build");
  expect(s.name).toBe("Build");expect(e.open).toBe(false);
  mode("World");
  expect(s.name).toBe("World");expect(w.at).toBe("heightmap");
  try{
    expect(e.paintingRegion).toBe(true);
    expect(e.draft?.local?.strokes).toEqual(points);
  }finally{e.close();}
  // Leaving by the wrist's own buttons still puts the draft away.
  press("arm-heightmap");press("fg-elevation-new");
  w.home();
  expect(e.open).toBe(false);expect(e.draft).toBeUndefined();
},landscapeWorld(3,64,"dunes")));

import {anchorTransform} from "../src/build-anchor.js";
import {toPlan} from "../src/voxel/frame.js";
it.each([9000,49,1234])("a group turned to %i hundredths keeps its lined-up floorboards together",angle=>{
  const r=lakeside(),start=r.studio!;
  // How far the boards of the two rooms miss each other in the doorway, in mm.
  const gap=(s:typeof start)=>{
    const door=toPlan(s.blocks[0].frame,1000,-2500);
    const [a,b]=s.blocks.slice(0,2).map(p=>{
      const k=p.skins!.find(k=>k.on==="floor")!;
      return patternAt(k,onFace(worldBasis(p,"floor"),[door.x,p.y,door.z])).map(n=>n*10*(k.scale??100));
    });
    return Math.hypot(a[0]-b[0],a[1]-b[1]);
  };
  const turned=(s:typeof start,to:number)=>{
    const next=structuredClone(s);
    expect(rotate(next,0,to)).toContain(1);
    return normalize({...r,studio:anchorTransform(s,next,"world")}).studio!;
  };
  expect(gap(start)).toBeLessThan(1);
  // Each room's place is rounded to whole millimeters, once per turn.
  expect(gap(turned(start,angle))).toBeLessThan(Math.SQRT2);
  expect(gap(turned(turned(start,777),angle))).toBeLessThan(2*Math.SQRT2);
});

import {createControls} from "nswp-sdk/three";
import {authoring} from "../src/tools.js";
import type {WorldKit as Kit} from "../../shared/world.js";
it("opens Studio from Build on foot, once the view has faded over to the map",()=>liveCabin(async f=>{
  const kit=(f as unknown as {kit:Kit}).kit,controls=createControls({title:"Forge"});
  vi.stubGlobal("window",new EventTarget());
  Object.assign(document,{addEventListener(){}});
  let arrive=()=>{};
  Object.assign(kit,{controls,editView:(change:()=>void)=>{arrive=change;}});
  authoring(kit,f,[]);
  const s=buildMode(f),studio=()=>{controls.run("fg-tab-studio");};
  chooseMode(f,"Build");
  expect(f.view.active).toBe(false);
  chooseMode(f,"Studio",studio);
  await vi.waitFor(()=>expect(f.transitioning).toBe(true));
  expect(s.name).toBe("Build");
  arrive();
  expect(f.view.active).toBe(true);expect(s.name).toBe("Studio");
  await vi.waitFor(()=>expect(f.bench).toBeDefined());
  chooseMode(f,"Build");expect(s.name).toBe("Build");
  // From the map there is nothing to wait for.
  chooseMode(f,"Studio",studio);
  await vi.waitFor(()=>expect(s.name).toBe("Studio"));
}));

it("puts people back where they stood after Studio, looking the same way, whichever way they leave",()=>liveCabin(async(f,scene,camera)=>{
  const kit=(f as unknown as {kit:Kit}).kit,controls=createControls({title:"Forge"});
  vi.stubGlobal("window",new EventTarget());
  Object.assign(document,{addEventListener(){}});
  const moved=vi.fn();
  // As in the kit: the head goes to the place, turned that way.
  Object.assign(kit,{controls,editView:(change:()=>void,at?:[number,number],yaw?:number)=>{
    change();moved(at,yaw);
    if(at){camera.position.x=at[0];camera.position.z=at[1];}
    if(yaw!==undefined)camera.rotation.y=yaw*Math.PI/180;
  }});
  // The wrist presses the row itself, whichever page is open.
  const add=vi.spyOn(controls,"add");
  authoring(kit,f,[]);
  const row=add.mock.calls.flat().find(r=>r.id==="fg-tab-studio")!;
  const b=f.blockout,s=buildMode(f),studio=()=>{void row.act();};
  const frame=()=>{camera.updateMatrixWorld(true);if(!f.view.active)f.follow(camera.position,.016);f.afterStudio?.();};
  const enter=async()=>{chooseMode(f,"Studio",studio);await vi.waitFor(()=>expect(s.name).toBe("Studio"));expect(f.view.active).toBe(true);frame();expect(f.view.active).toBe(true);};
  f.groundOffset=.1;
  const ways:[string,()=>void][]=[["the menu",()=>chooseMode(f,"Build")],["its own way back",()=>f.closeStudio()],["World",()=>chooseMode(f,"World")]];
  for(const xr of [false,true]){
    Object.defineProperty(f,"inXR",{configurable:true,get:()=>xr});
    for(const [name,leave] of ways){
      chooseMode(f,"Build");f.setMode("off","select");b.pick={light:false,index:0};frame();
      const pose=camera.position.clone(),turn=camera.rotation.y,offset=f.groundOffset;
      await enter();
      // In a headset people walk round the table.
      camera.position.x+=.4;camera.rotation.y+=.7;
      leave();frame();
      expect(f.view.active,name).toBe(false);expect(f.group.scale.x).toBe(1);
      expect(camera.position.distanceTo(pose)).toBeLessThan(1e-6);expect(camera.rotation.y).toBeCloseTo(turn);
      expect(f.groundOffset).toBe(offset);
      if(name==="the menu"){expect(b.pick?.index).toBe(0);expect(b.tool).toBe("select");}
    }
  }
  // From the table one comes back to the table.
  chooseMode(f,"Build");f.toggleView(true);
  await enter();chooseMode(f,"Build");frame();
  expect(f.view.active).toBe(true);
  f.toggleView();expect(f.view.active).toBe(false);frame();
  // A wall stands there now: the nearest free place on the same floor.
  const from=camera.position.clone(),floor=f.groundOffset;
  await enter();
  const clear=b.bodyClear.bind(b);
  vi.spyOn(b,"bodyClear").mockImplementation((x,y,z,...more)=>Math.hypot(x-from.x,z-from.z)>.3&&clear(x,y,z,...more));
  const now=f.recipe();vi.spyOn(f,"recipe").mockReturnValue({...now});
  chooseMode(f,"Build");frame();
  expect(f.view.active).toBe(false);
  const away=Math.hypot(camera.position.x-from.x,camera.position.z-from.z);
  expect(away).toBeGreaterThan(.3);expect(away).toBeLessThan(1.6);
  expect(Math.abs(f.groundOffset-floor)).toBeLessThan(.25);
}));

import {buildView} from "../src/build-view.js";
it("puts the live world on the table, carries it and lands inside facing the selected wall",()=>liveCabin((f,scene,camera,jobs)=>{
  const b=f.blockout,world=f.group,pond=world.getObjectByName("forge-water"),drawing=f.recipe();
  const load=vi.spyOn(f,"load"),apply=vi.spyOn(b,"apply"),fade=vi.spyOn(f["kit"],"editView");
  const reject=vi.spyOn(f,"refuse").mockImplementation(()=>{});
  b.soil=()=>0;
  f.panel="build";f.setMode("off","select");b.pick={light:false,index:0};
  chooseMode(f,"Build");buildMode(f).select("Face","Openings");
  b.wallTarget={index:0,wall:"-X",cut:-1};
  b.chooseFace({on:"-X",side:"in"});
  const pose=camera.position.clone();
  jobs.mockClear();
  for(const xr of [false,true]){
    Object.defineProperty(f,"inXR",{configurable:true,get:()=>xr});
    buildView(f,false);
    expect(f.view.active).toBe(true);expect(world.scale.x).toBeLessThan(1);
    expect(b.chosenFace).toEqual({on:"-X",side:"in"});
    if(xr){
      expect(world.scale.x*10).toBeCloseTo(.6,2);
      const start=world.position.clone();
      f.view.grab(new T.Vector3(0,1,0),null);
      f.view.grab(new T.Vector3(.2,1,0),null);f.view.grab(null,null);
      expect(world.position.x-start.x).toBeCloseTo(.2);
    }
    const stamp=world.matrixWorld.clone();
    const denied=vi.spyOn(b,"bodyClear").mockReturnValue(false);
    fade.mockClear();buildView(f,true);
    expect(fade).not.toHaveBeenCalled();
    expect(world.matrixWorld.equals(stamp)).toBe(true);expect(f.view.active).toBe(true);
    denied.mockRestore();reject.mockClear();
    buildView(f,true);
    expect(reject).not.toHaveBeenCalled();
    expect(fade).toHaveBeenCalledWith(expect.any(Function),[-2,-2.5],90);
    expect(f.view.active).toBe(false);expect(world.scale.x).toBe(1);
    expect(b.pick?.index).toBe(0);expect(b.chosenFace).toEqual({on:"-X",side:"in"});
    expect(camera.position.equals(pose)).toBe(true);expect(f.group).toBe(world);
    expect(world.getObjectByName("forge-water")).toBe(pond);expect(f.recipe()).toBe(drawing);
  }
  expect(load).not.toHaveBeenCalled();expect(apply).not.toHaveBeenCalled();expect(jobs).not.toHaveBeenCalled();
}));

it("World names the way to walls and rooms in one row",()=>{
  expect(railGroups).toContainEqual(["Places",["Room","Path"]]);
  expect(toolLabels.Room).toBe("Walls and rooms");
});
