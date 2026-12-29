import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {Forge} from "../src/forge.js";
import {Store} from "../src/store-panel.js";
import {assetId} from "../src/studio-assets.js";
import {normalize} from "../src/voxel/recipe.js";
import {opening} from "../src/opening.js";
import type {MeshAnswer, MeshJob} from "../src/voxel/worker.js";
import type {WorldKit} from "../../shared/world.js";
import {memory} from "./device-memory.js";

// Flat scratch world. Only terrain replies, the screen and device are stand-ins.
class FlatGround {
  onmessage!: (event:{data:MeshAnswer})=>void;
  postMessage({job,keys}:MeshJob){
    for(const key of keys??[]) queueMicrotask(()=>this.onmessage({data:{
      job,key,fieldMs:0,meshMs:0,digest:null,mesh:null,
    }}));
  }
}
afterEach(()=>vi.unstubAllGlobals());

it("puts the chosen chair in a Forge draft, reopens the pinned copy and undoes it in one step",async()=>{
  vi.stubGlobal("Worker",FlatGround);
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({getContext:()=>({beginPath(){},roundRect(){},fill(){},fillText(){}})})});
  vi.stubGlobal("localStorage",memory().store);
  const kit={scene:new T.Scene(),head:new T.Vector3(),editView:(fn:()=>void)=>fn(),sign:()=>new T.Sprite(),
    controls:{say:vi.fn(),add:vi.fn(),means:()=>({done(){}})},sound(){},note(){}} as unknown as WorldKit;
  const f=new Forge(kit,normalize({seed:7,terrain:{heightMm:0}}));
  await f.build();
  const before=f.root;
  f.view.active=true;
  const store=f.store=new Store(f,kit);
  const entry=store.entries.find(e=>e.id==="armchair")!;
  store.active=true;
  store.pick(entry);
  expect(store.previewing).toBe(true);
  store.turn(1);
  const change=vi.spyOn(f,"change");
  f.begin(new T.Vector3(1.25,0,-2),"mouse");
  expect(change).toHaveBeenCalledOnce();
  await change.mock.results[0].value;
  f.setMode("off");
  expect(store.previewing).toBe(false);
  expect(f.root).not.toBe(before);
  const opened=await opening(new URL("https://forge.test/?resume=1"));
  expect(opened.from).toBe("last");
  const assets=opened.recipe.studio!.models!;
  expect(assets).toHaveLength(1);
  expect(assets[0].poses).toEqual([{x:1250,y:0,z:-2000,yaw:15,scale:100}]);
  expect(assetId(assets[0].model)).toBe(entry.hash);
  expect(f.group.getObjectByName("forge-object-"+entry.hash)).toBeDefined();
  await f.undo();
  expect(f.root).toBe(before);
  expect(f.group.getObjectByName("forge-object-"+entry.hash)).toBeUndefined();
});
