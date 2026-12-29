import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
vi.hoisted(()=>{ vi.stubGlobal("__forgeLibrary",true); vi.stubGlobal("__roomFittings",false); });
import { Forge } from "../src/forge.js";
import { Library } from "../src/library-panel.js";
import { assetId } from "../src/studio-assets.js";
import { normalize } from "../src/voxel/recipe.js";
import { opening } from "../src/opening.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { memory } from "./device-memory.js";

class FlatGround {
  onmessage!: (event:{data:MeshAnswer})=>void;
  postMessage({job,keys}:MeshJob){
    for(const key of keys??[]) queueMicrotask(()=>this.onmessage({data:{job,key,fieldMs:0,meshMs:0,digest:null,mesh:null}}));
  }
}
afterEach(()=>vi.unstubAllGlobals());

async function hand(){
  vi.stubGlobal("Worker",FlatGround);
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({dataset:{},getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true})})});
  vi.stubGlobal("Image",class {});
  vi.stubGlobal("matchMedia",()=>({matches:false}));
  vi.stubGlobal("localStorage",memory().store);
  const say=vi.fn(),comfort={moveHand:"left"};
  const kit={scene:new T.Scene(),head:new T.Vector3(),comfort,editView:(fn:()=>void)=>fn(),sign:()=>new T.Sprite(),
    controls:{say,add:vi.fn(),signal:vi.fn(),means:()=>({done(){}})},sound(){},note(){}} as unknown as WorldKit;
  const f=new Forge(kit,normalize({seed:7,terrain:{heightMm:0}}));
  await f.build();
  Object.defineProperty(f,"inXR",{configurable:true,get:()=>true});
  const view=(active:boolean)=>Object.defineProperty(f.view,"active",{value:active,configurable:true,writable:true});
  // The panel here is the headset's: only the press on the card is made at a phone.
  const take=async(xr=true)=>{
    f.setMode("off");
    const l=f.library=new Library(f,kit,[],()=>false);
    l.open();l.filter("Models");
    Object.defineProperty(f,"inXR",{configurable:true,get:()=>xr});
    await l.choose(l.page.items.find(c=>c.title==="Trestle table")!);
    Object.defineProperty(f,"inXR",{configurable:true,get:()=>true});
    return String(say.mock.lastCall![0]);
  };
  return {f,view,take,comfort};
}

it("names the button that puts a model away as that button is called where one stands",async()=>{
  const {f,view,take}=await hand();
  expect(await take()).toMatch(/Clear puts it away\.$/);
  view(true);
  expect(await take()).toMatch(/Pan puts it away\.$/);
  vi.stubGlobal("matchMedia",(q:string)=>({matches:q==="(pointer:coarse)"}));
  expect(await take(false)).toBe("Trestle table · Tap to put it down. Turn turns it, Done puts it away.");
});

it("turns the model on foot with the stick that turns the person otherwise, 15 degrees a push, and the person stays",async()=>{
  const {f,take,comfort}=await hand(), axes={left:[0,0,0,0],right:[0,0,0,0]};
  const hands=(["left","right"] as const).map(handedness=>({handedness,gamepad:{axes:axes[handedness],buttons:[]}}));
  Object.assign(f,{hands});
  const push=(side:"left"|"right",x:number)=>{axes[side][2]=x;(f as unknown as {turnHeld(palette:boolean,src:object):void}).turnHeld(false,hands[side==="left"?0:1]!);return f.turnsModel;};
  axes.right[2]=1;
  expect(f.turnsModel).toBe(false); // Nothing in hand: the stick is theirs.
  axes.right[2]=0;
  await take();
  const yaw=f.placing!.yaw;
  expect([push("right",1),push("right",1),f.placing!.yaw]).toEqual([true,true,yaw+15]);
  expect(push("right",0)).toBe(false);
  push("right",1);
  expect(f.placing!.yaw).toBe(yaw+30);
  push("right",0);
  // The other stick goes on walking.
  expect([push("left",1),f.placing!.yaw]).toEqual([false,yaw+30]);
  push("left",0);comfort.moveHand="right";
  expect([push("left",-1),f.placing!.yaw]).toEqual([true,yaw+15]);
  // A press on Turn, on a phone.
  f.modelInHand!.turnBy(45);
  expect(f.placing!.yaw).toBe(yaw+60);
});

it("takes a table in hand with one press, puts it down with a second and away with one Undo, on foot",async()=>{
  vi.stubGlobal("Worker",FlatGround);
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({dataset:{},getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true})})});
  vi.stubGlobal("Image",class {});
  vi.stubGlobal("matchMedia",()=>({matches:false}));
  vi.stubGlobal("localStorage",memory().store);
  const say=vi.fn();
  const kit={scene:new T.Scene(),head:new T.Vector3(),editView:(fn:()=>void)=>fn(),sign:()=>new T.Sprite(),
    controls:{say,add:vi.fn(),signal:vi.fn(),means:()=>({done(){}})},sound(){},note(){}} as unknown as WorldKit;
  const f=new Forge(kit,normalize({seed:7,terrain:{heightMm:0}}));
  await f.build();
  const before=f.root;
  expect(f.view.active).toBe(false);
  Object.defineProperty(f,"inXR",{configurable:true,get:()=>true});
  const l=f.library=new Library(f,kit,[],()=>false);
  l.open();
  l.filter("Models");
  const card=l.page.items.find(c=>c.title==="Trestle table")!;
  await l.choose(card);
  expect(l.active).toBe(false);
  expect(f.modelInHand!.held).toBe(true);
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/^Trestle table · The trigger puts it down/));
  expect(f.root).toBe(before);
  // Its front looks at whoever holds it, and it is drawn as large as it will stand.
  const brush=new T.Mesh(new T.SphereGeometry(),new T.MeshBasicMaterial());
  brush.scale.setScalar(.12);
  Object.defineProperty(f,"editorCamera",{configurable:true,get:()=>Object.assign(new T.PerspectiveCamera(),{getWorldPosition:(v:T.Vector3)=>v.set(5,1.6,.4)})});
  f.modelInHand!.aim(brush);
  expect(f.placing!.yaw).toBe(90);
  expect(brush.children[0]!.scale.x*brush.scale.x).toBeCloseTo(2.3);
  const change=vi.spyOn(f,"change");
  f.begin(new T.Vector3(1.25,0,-2),"mouse");
  expect(change).toHaveBeenCalledOnce();
  await change.mock.results[0]!.value;
  f.setMode("off");
  expect(f.modelInHand!.held).toBe(false);
  expect(brush.children).toHaveLength(0);
  const kept=(await opening(new URL("https://forge.test/?resume=1"))).recipe;
  expect(kept.format??0).toBeLessThan(35);
  expect(kept.studio!.models!.map(a=>[a.hash,a.poses])).toEqual([[assetId(card.piece!.load() as never),[{x:1250,y:0,z:-2000,yaw:90,scale:230}]]]);
  await f.undo();
  expect(f.root).toBe(before);
});
