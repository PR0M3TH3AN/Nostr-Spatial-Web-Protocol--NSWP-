import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Forge } from "../src/forge.js";
import { normalize, type Recipe } from "../src/voxel/recipe.js";
import { layout, studio, type Studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { chosen, deleteRow, deleteWords } from "../src/delete-chosen.js";
import { gripsNow } from "../src/transform-toolbar.js";
import { selection } from "../src/transform-selection.js";
import { assetId } from "../src/studio-assets.js";
import { lantern, type Model } from "../src/studio-model.js";
import { seat } from "../src/agent-camp.js";
import { memory } from "./device-memory.js";

class FlatGround {
  onmessage!: (event:{data:MeshAnswer})=>void;
  postMessage({job,keys}:MeshJob){
    for(const key of keys??[]) queueMicrotask(()=>this.onmessage({data:{job,key,fieldMs:0,meshMs:0,digest:null,mesh:null}}));
  }
}
afterEach(()=>vi.unstubAllGlobals());

/** The whole Forge over flat ground, with nothing of its way to change a world replaced. */
async function forge(recipe:Partial<Recipe>={}){
  vi.stubGlobal("Worker",FlatGround);
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({dataset:{},getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true})})});
  vi.stubGlobal("Image",class {});
  vi.stubGlobal("matchMedia",()=>({matches:false}));
  vi.stubGlobal("localStorage",memory().store);
  const said:string[]=[];
  const kit={scene:new T.Scene(),head:new T.Vector3(),editView:(fn:()=>void)=>fn(),sign:()=>new T.Sprite(),
    controls:{say:(m:string)=>said.push(m),add(){},signal(){},means:()=>({done(){}})},sound(){},note(){}} as unknown as WorldKit;
  const f=new Forge(kit,normalize({seed:7,terrain:{heightMm:0},...recipe} as never));
  await f.build();
  const idle=()=>vi.waitFor(()=>expect(f.ready).toBe(true));
  const b=f.blockout;
  const poses=(model:Model)=>b.state.models?.find(a=>a.hash===assetId(model))?.poses??[];
  return {f,b,said,idle,poses,
    async put(model:Model,x:number,z:number){
      const n=poses(model).length;
      f.placeModel(model,0,100,false,true);
      f.begin(new T.Vector3(x,4,z),"mouse");
      await vi.waitFor(()=>expect(poses(model)).toHaveLength(n+1));
      await idle();
    },
    /** The ground is at 4 m. A press with Select from 3 m in front of (x, z), at its middle. */
    press(x:number,z:number,y=4.2){
      const o=new T.Vector3(x,5.6,z+3),d=new T.Vector3(x,y,z).sub(o).normalize();
      const at=b.aim(o,d,new T.Vector3(x,4,z-.4),false);
      if(at)f.begin(at.clone(),"mouse");
    },
    async drag(op:"x"|"y"|"z"|"turn"|"size",v:number){
      const before=b.state;
      selection(f)!.commit(op,v);
      await vi.waitFor(()=>expect(b.state).not.toBe(before));
      await idle();
    },
    remove:()=>deleteRow(f,[],async edit=>{const s=structuredClone(b.state);edit(s);await f.change(s);},m=>said.push(m)).act(),
  };
}

it("chooses the very copy that is pressed, moves, turns and sizes it, and each goes back with one Undo",async()=>{
  const t=await forge(),{f,b}=t;
  await t.put(seat,0,0);await t.put(seat,3,0);await t.put(seat,6,0);
  f.setMode("off","select");
  t.press(3,0);
  expect(b.copy).toEqual({hash:assetId(seat),copy:1});
  expect(t.said.at(-1)).toBe("Oak seat");
  expect(chosen(f)).toEqual({name:"model"});
  expect(deleteWords(f)).toBe("Delete: this model");
  expect(selection(f)!.axes).toBe("xyzrs");
  expect(gripsNow({blockout:b,handles:{source:selection(f)}} as never)).toBe("xyzrs");
  const others=()=>t.poses(seat).filter((_,i)=>i!==1).map(p=>[p.x,p.yaw,p.scale]);
  const rest=others();
  for(const [op,v,want] of [["x",500,{x:3500}],["z",-250,{z:-250}],["y",400,{liftMm:400}],["turn",45,{yaw:45}],["size",1.5,{scale:150}]] as const){
    const was=structuredClone(t.poses(seat)[1]);
    await t.drag(op,v);
    expect(t.poses(seat)[1]).toMatchObject(want);
    expect(others()).toEqual(rest);
    expect(b.copy?.copy).toBe(1);
    await f.undo();await t.idle();
    expect(t.poses(seat)[1]).toEqual(was);
    expect(selection(f)).toBeTruthy();
  }
});

it("does so after the world is opened again, and Delete takes only that copy, with one Undo",async()=>{
  const first=await forge();
  await first.put(seat,0,0);await first.put(lantern(),3,0);await first.put(seat,6,0);
  const t=await forge({studio:JSON.parse(JSON.stringify(first.b.state))}),{f,b}=t;
  f.setMode("off","select");
  t.press(0,0);
  expect(b.copy).toEqual({hash:assetId(seat),copy:0});
  const before=structuredClone(b.state.models);
  await t.remove();await t.idle();
  expect(t.poses(seat).map(p=>p.x)).toEqual([6000]);
  expect(t.poses(lantern())).toHaveLength(1);
  expect(b.copy).toBeUndefined();
  expect(chosen(f)).toBeUndefined();
  expect(t.said.at(-1)).toBe("Model deleted · Undo brings it back");
  await f.undo();await t.idle();
  expect(b.state.models).toEqual(before);
});

it("keeps what lies on the other copies, and the same copy chosen, when one before it goes",async()=>{
  const t=await forge(),{f,b}=t;
  await t.put(seat,0,0);
  f.placeModel(seat,0,100,true,true);
  f.begin(new T.Vector3(3,4,0),"mouse");
  await vi.waitFor(()=>expect(b.state.effects).toHaveLength(1));await t.idle();
  f.setMode("off","select");
  t.press(3,0);
  expect(b.copy?.copy).toBe(1);
  const s:Studio=structuredClone(b.state),{removeCopy}=await import("../src/remove-copy.js");
  await f.change(removeCopy(s,assetId(seat),0));await t.idle();
  expect(b.state.effects![0]!.studioBody).toEqual({hash:assetId(seat),copy:0});
  expect(b.state.effects![0]!.x).toBeGreaterThan(2500);
  expect(b.copy?.copy).toBe(0);
  expect(b.selectedCopy?.x).toBe(3000);
  await t.remove();await t.idle();
  expect(b.state.models).toBeUndefined();
  expect(b.state.effects).toBeUndefined();
});

it("stands a model that is moved on what is there, and leaves a wall and an empty spot to themselves",async()=>{
  const t=await forge({studio:layout({...studio(),blocks:[{type:"floor",x:2000,y:4000,z:-1000,w:2000,d:2000,h:300,thickness:300,finish:"gray"},{type:"wall",x:-4000,y:4000,z:-100,w:2000,d:200,h:2500,thickness:200,finish:"gray"}]} as never)}),{f,b}=t;
  await t.put(seat,0,0);
  f.setMode("off","select");
  t.press(0,0);
  await t.drag("x",3000);
  expect(t.poses(seat)[0]!.y).toBe(4300);
  t.press(-3,0);
  expect(b.copy).toBeUndefined();
  expect(b.selectedBlock?.type).toBe("wall");
  t.press(-9,5);
  expect(b.copy).toBeUndefined();
  expect(chosen(f)).toBeUndefined();
});

it("keeps what hangs on a wall at its height when it is moved sideways, and lets what stands go on standing",async()=>{
  const t=await forge({studio:layout({...studio(),blocks:[{type:"floor",x:3000,y:4000,z:-1000,w:2000,h:300,d:2000,finish:"gray",thickness:300}]} as never)}),{f,b}=t;
  // Pressed onto a wall, 1.5 m up: that is where it was put.
  f.placeModel(seat,0,100,false,true);f.begin(new T.Vector3(0,5.5,0),"mouse");
  await vi.waitFor(()=>expect(t.poses(seat)).toHaveLength(1));await t.idle();
  await t.put(lantern(),0,0);
  f.setMode("off","select");
  b.copy={hash:assetId(seat),copy:0};
  await t.drag("x",500);
  expect(t.poses(seat)[0]).toMatchObject({x:500,y:5500});
  b.copy={hash:assetId(lantern()),copy:0};
  await t.drag("x",4000);
  expect(t.poses(lantern())[0]).toMatchObject({x:4000,y:4300});
});

it("says so when a model can't be larger, and changes nothing",async()=>{
  const t=await forge(),{f,b}=t;
  await t.put(seat,0,0);
  f.setMode("off","select");t.press(0,0);
  await t.drag("size",4);
  const before=b.state;
  selection(f)!.commit("size",1.5);
  expect(b.state).toBe(before);
  expect(f.refused.why).toBe("This model can't be larger.");
});

it("says at the press why no more models go in, by the size of the map and by how much detail there is",async()=>{
  const many=(model:Model,n:number,x=(i:number)=>i%20)=>({hash:assetId(model),model,poses:Array.from({length:n},(_,i)=>({x:1000*x(i),y:4000,z:0,yaw:0,scale:100}))});
  const full=async(models:object[],model:Model,recipe:object={},at=new T.Vector3(0,4,5))=>{
    const {f,b,idle}=await forge({...recipe,studio:{...studio(),models} as never});
    f.placeModel(model,0,100,false,true);
    const before=b.state,n=f.refused.n;
    f.begin(at,"mouse");await idle();
    return f.refused.n===n?b.state!==before&&"placed":f.refused.why;
  };
  // The 64th goes in, the 65th doesn't.
  expect(await full([many(seat,63)],seat)).toBe("placed");
  expect(await full([many(seat,64)],seat)).toBe("This world holds 64 models already. Remove one first.");
  // The largest map holds more, but not more of one, nor more in one place.
  const largest={boundsMm:[-320000,-8000,-320000,320000,24000,320000]},two=[many(seat,40),many(lantern(),24)];
  expect(await full([many(seat,64)],seat,largest)).toBe("This world holds 64 of this model already. Choose another one, or remove one of them first.");
  expect(await full(two,seat,largest)).toBe("There are 64 models around here already. Place this one farther away, or remove one first.");
  expect(await full(two,seat,largest,new T.Vector3(200,4,200))).toBe("placed");
  // 480 triangles a capsule: 6 in each of 55 copies are all it holds.
  const round:Model={version:1,next:7,parts:Array.from({length:6},(_,i)=>({id:i+1,name:"Bead",shape:"Capsule",finish:"Brass",x:0,y:100*i+50,z:0,width:80,height:90,depth:80,yaw:0}))} as never;
  expect(await full([many(round,55)],round)).toBe("The models in this world have as much detail as it can hold. Remove one first, or choose a simpler one.");
},60000);
