import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { createDragLook } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { normalize } from "../src/voxel/recipe.js";
import { layout, studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { stepHeld } from "../../shared/held-step.js";
import { memory } from "./device-memory.js";

class FlatGround {
  onmessage!: (event:{data:MeshAnswer})=>void;
  postMessage({job,keys}:MeshJob){
    for(const key of keys??[]) queueMicrotask(()=>this.onmessage({data:{job,key,fieldMs:0,meshMs:0,digest:null,mesh:null}}));
  }
}
afterEach(()=>vi.unstubAllGlobals());

async function standing(){
  vi.stubGlobal("Worker",FlatGround);
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({dataset:{},getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true})})});
  vi.stubGlobal("Image",class {});
  vi.stubGlobal("matchMedia",()=>({matches:false}));
  vi.stubGlobal("localStorage",memory().store);
  const kit={scene:new T.Scene(),head:new T.Vector3(),editView:(fn:()=>void)=>fn(),sign:()=>new T.Sprite(),
    controls:{say(){},add(){},signal(){},means:()=>({done(){}})},sound(){},note(){}} as unknown as WorldKit;
  const f=new Forge(kit,normalize({seed:7,terrain:{heightMm:0}}));
  await f.build();
  const rig=new T.Object3D(), camera=new T.PerspectiveCamera(), look=createDragLook({rig,camera}), stop=vi.fn();
  look.drag(-90,-160);
  let held=0;
  /** One picture, as world.ts draws it. */
  const frame=()=>{
    if(stepHeld({editingCanvas:()=>f.hasView,holdsStep:()=>f.holdsStep},stop,look,.016))held++;
    else look.update(.016,{walking:false,active:true});
  };
  /** Pictures go on being drawn while an edit is put in. */
  const through=async(edit:()=>Promise<unknown>)=>{
    held=0;
    const inner=f as unknown as {replace(...a:unknown[]):Promise<boolean>}, replace=inner.replace.bind(f);
    const spy=vi.spyOn(inner,"replace").mockImplementation(async(...a)=>{frame();const done=await replace(...a);frame();return done;});
    await edit();
    spy.mockRestore();
    frame();
    return held;
  };
  return {f,camera,rig,look,stop,through,frame};
}
const lamp={x:1000,y:2000,z:-2000,color:0xffdda0,power:55,range:8000};

it("leaves the view where they look while a lamp is put down, undone and put back, and takes no step meanwhile",async()=>{
  const {f,camera,rig,stop,through}=await standing();
  const tilt=camera.rotation.x, yaw=rig.rotation.y, at=f.groundOffset;
  expect(Math.abs(tilt)).toBeGreaterThan(.3);
  for(const [edit,lamps] of [[()=>f.change(layout({...studio(),lights:[lamp]} as never)),1],[()=>f.undo(),0],[()=>f.redo(),1]] as const){
    expect(await through(edit)).toBeGreaterThan(0);
    expect(f.blockout.state.lights).toHaveLength(lamps);
    expect([camera.rotation.x,rig.rotation.y,f.groundOffset]).toEqual([tilt,yaw,at]);
  }
  expect(stop).toHaveBeenCalled();
});

it("still hands the view over, level, to another place",async()=>{
  const {f,camera,through}=await standing();
  expect(await through(()=>f.load(normalize({seed:8,terrain:{heightMm:0}}),"other"))).toBeGreaterThan(0);
  expect(camera.rotation.x).toBe(0);
});
