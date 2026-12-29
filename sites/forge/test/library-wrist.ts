import { expect, vi } from "vitest";
import { layout } from "../src/voxel/studio.js";
import * as T from "three";
import { createControls } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { authoring } from "../src/tools.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { memory } from "./device-memory.js";

export function wrist(){
  vi.useFakeTimers();
  const nothing=(own:object={}):any=>new Proxy(own,{get:(o:any,k)=>k in o?o[k]:k==="then"||typeof k==="symbol"?undefined:()=>undefined});
  const pen:any=new Proxy({},{get:(_,k)=>k==="measureText"?()=>({width:10}):k==="createImageData"?(w:number,h:number)=>({data:new Uint8ClampedArray(4*w*h)}):()=>pen,set:()=>true});
  class Canvas {width=1;height=1;style={};dataset={};getContext(){return pen;}}
  vi.stubGlobal("HTMLCanvasElement",Canvas);
  vi.stubGlobal("Path2D",class {});
  vi.stubGlobal("Image",class {});
  vi.stubGlobal("Worker",class { postMessage(){} terminate(){} });
  vi.stubGlobal("document",nothing({baseURI:"https://forge.test/",createElement:()=>nothing(new Canvas()),querySelector:()=>null}));
  vi.stubGlobal("localStorage",memory().store);
  vi.stubGlobal("window",nothing());
  vi.stubGlobal("location",new URL("https://forge.test/"));
  const controls=createControls({title:"Forge"});
  const kit:any={scene:new T.Scene(),camera:new T.PerspectiveCamera(),head:new T.Vector3(0,1.6,0),controls,sign:()=>new T.Sprite(),
    editView:(cb:()=>void)=>cb(),sound(){},note(){},audio:nothing({context:nothing(),voices:[]})};
  const f=new Forge(kit,newRecipe(7));
  Object.defineProperties(f,{inXR:{configurable:true,get:()=>true},ready:{get:()=>true}});
  controls.addSection({id:"my-worlds",label:"My Worlds"});
  authoring(kit,f,[]);
  const changes=vi.spyOn(f,"change").mockImplementation(async s=>{f.blockout.state=layout(s);});
  const run=async(id:string,v?:string)=>{
    expect(controls.run(id,v),id).toBe(true);
    if(id==="arm-library")await vi.waitFor(()=>expect(f.library).toBeDefined());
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
    const button=targets().find(b=>b.label===label&&b.id!=="act:fg-library-search");
    expect(button,label).toBeDefined();
    await run(button!.id.slice(4));
  };
  return {f,changes,run,select,targets};
}
