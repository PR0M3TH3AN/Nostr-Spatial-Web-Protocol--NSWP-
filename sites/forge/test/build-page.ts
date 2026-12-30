// Two rooms side by side in the real editor: its rows, its presses and its history, without a screen.
import * as T from "three";
import {expect,vi} from "vitest";
import {createControls} from "nswp-sdk/three";
import type {UiAction} from "nswp-sdk/ui";
import type {WorldKit} from "../../shared/world.js";
import {Forge} from "../src/forge.js";
import {authoring} from "../src/tools.js";
import {newRecipe,type Recipe} from "../src/voxel/recipe.js";
import {layout,studio,type Block} from "../src/voxel/studio.js";
import {memory} from "./device-memory.js";

export const room=(x:number,z=0):Block=>({type:"room",x,y:4000,z,w:6000,d:8000,h:3200,thickness:200,finish:"gray",roof:true});
export const rooms=()=>layout({...studio(),blocks:[room(0),room(6000,1000)]});

export async function buildPage(recipe:Recipe={...newRecipe(7),studio:rooms()}){
  const canvas={setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:800,height:800})};
  const events=new EventTarget(),page=new EventTarget();
  const pen:object=new Proxy({},{get:(_,k)=>k==="measureText"?()=>({width:10}):()=>pen});
  const stub=(o:object={}):any=>new Proxy(o,{get:(t:any,k)=>k in t?t[k]:k==="then"?undefined:()=>undefined});
  const el=():any=>stub({dataset:{},style:{},querySelector:el,attachShadow:el,getContext:()=>pen});
  vi.stubGlobal("document",stub({hidden:false,addEventListener:page.addEventListener.bind(page),baseURI:"https://forge.test/",createElement:el,body:el(),elementFromPoint:()=>canvas}));
  vi.stubGlobal("window",stub());
  vi.stubGlobal("HTMLElement",class{});
  vi.stubGlobal("location",new URL("https://forge.test/"));
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("addEventListener",events.addEventListener.bind(events));
  vi.stubGlobal("removeEventListener",events.removeEventListener.bind(events));
  vi.stubGlobal("Worker",class{postMessage(){}terminate(){}});
  const controls=createControls({title:"Forge"}),said=vi.spyOn(controls,"say");
  const added=vi.spyOn(controls,"add"),sections=vi.spyOn(controls,"addSection");
  const kit={scene:new T.Scene(),head:new T.Vector3(),audio:{context:{state:"suspended"}},editView:(change:()=>void)=>change(),
    sign:()=>new T.Sprite(),controls,sound(){},note(){}} as unknown as WorldKit;
  const f=new Forge(kit,recipe,[null,null]);
  Object.assign((f as any).jobs,{run:async()=>[],shore:async()=>undefined});
  vi.spyOn(f.blockout.planting.leaves,"prepare").mockResolvedValue(undefined);
  expect(await f.build(false)).toBe(true);
  const camera=new T.PerspectiveCamera(75,1,.01,100);
  Object.assign(f,{camera,renderer:{domElement:canvas,xr:{isPresenting:false,getSession:()=>null}}});
  authoring(kit,f,[]);
  f.listenDesk();
  const row=(id:string):UiAction=>added.mock.calls.flat().findLast(r=>r?.id===id)!;
  /** Stands at a place in the world, looking at another one. */
  const look=(from:number[],to:number[])=>{
    camera.position.copy(f.group.localToWorld(new T.Vector3(...from)));
    camera.lookAt(f.group.localToWorld(new T.Vector3(...to)));camera.updateMatrixWorld(true);
  };
  const send=(type:string,at:number[],pointerType="mouse",pointerId=1,by=0,target:object=canvas,shiftKey=false)=>{
    const p=f.group.localToWorld(new T.Vector3(...at)).project(camera);
    const e=Object.assign(new Event(type),{pointerType,pointerId,shiftKey,isPrimary:pointerId!==2,button:0,buttons:Number(type!=="pointerup"),
      clientX:400*(1+p.x)+by,clientY:400*(1-p.y)});
    Object.defineProperty(e,"target",{value:target});
    events.dispatchEvent(e);
  };
  const key=(code:string)=>events.dispatchEvent(Object.assign(new Event("keydown",{cancelable:true}),{code,key:code}));
  const cuts=()=>f.blockout.state.blocks.map(b=>b.openings?.length??0);
  const settled=()=>vi.waitFor(()=>expect(f.ready).toBe(true));
  return {f,b:f.blockout,controls,said,added,sections,row,look,send,key,cuts,settled,page};
}
