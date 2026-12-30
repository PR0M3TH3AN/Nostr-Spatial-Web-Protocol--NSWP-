import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { Box3, Group, Ray, Vector3 } from "three";
import { Forge } from "../src/forge.js";
import { Blockout } from "../src/blockout.js";
import { layout, studio, type Studio } from "../src/voxel/studio.js";
import { resize } from "../src/voxel/joints.js";
import { made } from "./workshop-page.js";
import { uxFixes } from "../src/ux-fixes.js";
import { Water } from "../src/water.js";
import { Landscape } from "../src/landscape.js";
import { normalize } from "../src/voxel/recipe.js";
const original=uxFixes.open;
beforeEach(()=>{uxFixes.open=true;});
afterEach(()=>{uxFixes.open=original;vi.unstubAllGlobals();});

async function labels(before:Studio,after:Studio){
  const calls:string[]=[];
  const f=Object.assign(Object.create(Forge.prototype),{kit:{controls:{say:(s:string)=>calls.push(s),add(){}}},pen:{enabled:false},blockout:{penFace:{back:()=>false}},
    cursor:1,requested:0,changes:[{at:0,before,after}],displayed:{history:[]},stepLayout:vi.fn(async()=>true),refused:{n:0}});
  Object.defineProperty(f,"ready",{value:true});
  const undo=f.historyHint();
  await f.undo();
  expect(f.stepLayout).toHaveBeenCalledWith(before,undefined);
  const redo=f.historyHint(true);
  await f.redo();
  expect(f.stepLayout).toHaveBeenLastCalledWith(after,undefined);
  return [undo,calls[0],redo,calls[1]];
}
it("guest changes existing wall and adds a room in one accepted build, never adds another wall",async()=>{
  const t=made();
  const [wall]=(await t.build("outside",[{do:"place",kind:"wall",set:{from:[10,0],to:[13,0],y:5}}])).pieces;
  const before=t.state();
  const added=await t.build("porch",[{do:"change",piece:wall,set:{h:4}},{do:"place",kind:"room",set:{x:0,z:0,w:6,d:6,y:6}}]);
  expect(added).toMatchObject({ok:true});
  const after=t.state();
  expect(before.blocks.map(b=>b.type)).toEqual(["wall"]);
  expect(after.blocks.map(b=>b.type)).toEqual(["wall","room"]);
  expect(after.blocks[0].h).toBe(4000);
  expect(await labels(before,after)).toEqual(["Undo last change","Undone: last change","Redo last change","Redone: last change"]);
  expect(await labels(after,before)).toEqual(["Undo last change","Undone: last change","Redo last change","Redone: last change"]);
});

it("resizing the shared partition with the right room first does not translate the building",async()=>{
  const room={type:"room",x:0,z:0,y:6000,w:5000,d:5000,h:3000,thickness:200,finish:"gray"};
  const before=layout({...studio(),blocks:[{...room,x:5000},room],joints:[[0,1]]});
  const s=structuredClone(before);
  resize(s,1,{...s.blocks[1],w:6000});
  const after=layout(s);
  expect(after.blocks.map(b=>[b.x,b.w])).toEqual([[6000,4000],[0,6000]]);
  expect(await labels(before,after)).toEqual(["Undo last change","Undone: last change","Redo last change","Redone: last change"]);
});

it("names a single insertion in the middle only if both sides match",async()=>{
  const block={type:"room" as const,x:0,z:0,y:6000,w:5000,d:5000,h:3000,thickness:200,finish:"gray" as const};
  const before=layout({...studio(),blocks:[block,{...block,x:15000}]});
  const after=structuredClone(before);
  after.blocks.splice(1,0,{...block,x:7500});
  expect(await labels(before,after)).toEqual(["Undo add room","Undone: add room","Redo add room","Redone: add room"]);
  after.blocks[2].h+=500;
  expect(await labels(before,after)).toEqual(["Undo last change","Undone: last change","Redo last change","Redone: last change"]);
});
function picker(baseMm=0){
  const r=normalize({seed:7,studio:{...studio(),sea:2000},terrain:{heightMm:0,baseMm}});
  const plan=new Landscape(256);
  plan.compile(r.studio!,[],()=>true);
  const coast={side:128,step:500,levels:new Int16Array(128*128).fill(2000),depth:()=>2000-baseMm};
  const water=Object.assign(Object.create(Water.prototype),{plan,coast});
  vi.spyOn(water,"which");
  const b={tool:"water",aim:Blockout.prototype.aim,begin:Blockout.prototype.begin,pointsAtWater:Blockout.prototype.pointsAtWater,
    chooseFace:Blockout.prototype.chooseFace,aimFrom:new Vector3(),ray:new Ray(),at:new Vector3(),faceNormal:new Vector3(),aimDir:new Vector3(),state:studio(),water,penFace:{cancel(){},eye:new Vector3(),take:()=>false},handles:{mesh:{visible:false}},
    ranges:[],shapeBoxes:[],sketches:{aim(){}},model:new Group(),highlight(){}};
  const say=vi.fn();
  const f=Object.assign(Object.create(Forge.prototype),{pointed:new Ray(),group:new Group(),inputBox:new Box3(new Vector3(-32,-8,-32),new Vector3(32,24,32)),
    elevation:{},pen:{},mode:"off",view:{active:true},recipe:()=>r,building:null,blockout:b,kit:{controls:{say,add(){}}},note(){}});
  Object.defineProperty(f,"ready",{value:true});
  return {f,b,say};
}
it("visible near-edge water without a terrain hit still gives Select a water hint",()=>{
  const {f,b,say}=picker();
  const eye=new Vector3(27,3,0),dir=new Vector3(3,-1,0).normalize();
  const target=f.hit(eye,dir);
  expect(target.x).toBeCloseTo(30,1);
  expect(b.water.which(target.x*1000,target.y*1000,0).kind).toBe("sea");
  b.tool="select";
  const at=f.hit(eye,dir);
  if(at)f.begin(at,"mouse");
  expect({at,words:say.mock.calls}).toMatchObject({words:[[expect.stringContaining("Water")]]});
});
it("leaves the old Select path alone and respects the 60 m walking reach",()=>{
  const {f,b}=picker();
  b.tool="select";
  const eye=new Vector3(27,3,0),dir=new Vector3(3,-1,0).normalize();
  uxFixes.open=false;
  expect(f.hit(eye,dir)).toBeNull();
  uxFixes.open=true;
  f.view.active=false;
  expect(f.hit(eye,new Vector3(100,-1,0).normalize())).toBeNull();
  expect(f.hit(eye,dir)?.x).toBeCloseTo(30,1);
});
it("a light in front of the water keeps its selection",()=>{
  const {f,b,say}=picker();
  b.tool="select";
  Object.assign(b,{state:{...studio(),lights:[{}]},bulbs:[{visible:true,position:new Vector3(0,3,0)}]});
  const at=f.hit(new Vector3(0,5,0),new Vector3(0,-1,0));
  f.begin(at,"mouse");
  expect(f.blockout.pick).toEqual({index:0,light:true});
  expect(b.water.which).not.toHaveBeenCalled();
  expect(say).not.toHaveBeenCalledWith(expect.stringContaining("Water"));
});

import { forgeWelcome } from "../src/welcome.js";
import { firstStroke } from "../src/ux-fixes.js";
it("a phone visit after Start creating and Got it should not present the same mandatory card",()=>{
  const data=new Map<string,string>();
  vi.stubGlobal("localStorage",{getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v)});
  const start={parentElement:{prepend(){}},style:{},textContent:"",onclick:()=>{}};
  const link={style:{},removeAttribute(){}};
  vi.stubGlobal("document",{getElementById:()=>null,body:{append(){}},
    createElement:()=>({open:false,setAttribute(){},classList:{toggle(){}},showModal(){this.open=true;},close(){this.open=false;},
      querySelector:(key:string)=>key==="button"?start:link})});
  const visit=forgeWelcome(true);
  expect(visit(false)).toBe(true);
  expect(start.textContent).toBe("Start creating");
  start.onclick();
  expect(forgeWelcome(true)(false)).toBe(false);
  expect(firstStroke.active).toBe(true);
  firstStroke.dismiss();
  expect(data.get("forge:first-stroke:closed")).toBe("1");
  expect(visit(false)).toBe(false);
  const returnVisit=forgeWelcome(true);
  expect(returnVisit(false)).toBe(false);
  data.delete("forge:welcome:phone");
  expect(forgeWelcome(true)(false)).toBe(false);
  uxFixes.open=false;
  expect(forgeWelcome(true)(false)).toBe(true);
});
it("dry ground one centimetre above sea level should not give water advice",()=>{
  const {f,b,say}=picker(2010);
  b.tool="select";
  const at=f.hit(new Vector3(0,5,0),new Vector3(0,-1,0));
  expect(at.y).toBeCloseTo(2.01);
  expect(b.water.which(0,2010,0)?.kind).toBe("sea"); // Water keeps its picking tolerance.
  expect(b.water.hit(b.ray.origin,b.ray.direction,b.ray.origin.distanceTo(at))).toBeUndefined();
  f.begin(at,"mouse");
  expect(say).not.toHaveBeenCalledWith(expect.stringContaining("Water"));
});

it("still gives water advice above a submerged bed within the final fraction of a ray",()=>{
  const {f,b,say}=picker(1990);
  b.tool="select";
  const at=f.hit(new Vector3(0,5.1,0),new Vector3(0,-1,0));
  expect(at.y).toBeCloseTo(1.99);
  f.begin(at,"mouse");
  expect(say).toHaveBeenCalledWith(expect.stringContaining("Water"));
});

import { BenchSession, type Job, type Probe } from "../src/mesh-bench-session.js";
import { HandDriver } from "../src/mesh-hands-driver.js";
import { MeshBench } from "../src/mesh-bench.js";
it("a rejected mesh undo must not be announced as successful",async()=>{
  const session=new BenchSession(),queue:{id:number;job:Job}[]=[];
  const hands=new HandDriver({send:(id,job)=>queue.push({id,job}),show(){},highlight(){},changed(){}});
  const next=()=>{const {id,job}=queue.shift()!; hands.receive({id,result:session.request(job)});};
  const probe=(x:number):Probe=>({origin:[x,60,260],direction:[0,0,-1],radius:6});
  hands.open("Mug"); next();
  hands.down(probe(1)); hands.move(probe(12)); hands.release(); next(); next();
  const mesh=Object.assign(Object.create(MeshBench.prototype),{hands});
  expect(mesh.canUndo).toBe(true);
  const say=vi.fn();
  const f=Object.assign(Object.create(Forge.prototype),{kit:{controls:{say,add(){}}},pen:{enabled:false},blockout:{penFace:{back:()=>false}},refused:{n:0},
    bench:{active:true,importedHistory:mesh,draft:{past:[]}}});
  const before=hands.committed;
  const pending=f.undo();
  const {id,job}=queue.shift()!;
  expect(job[0]).toBe("undo");
  await Promise.resolve();
  hands.receive({id,error:"Step refused"});
  await pending;
  expect(hands.error).toBe("Step refused");
  expect(hands.committed).toBe(before);
  expect(mesh.canUndo).toBe(true);
  expect(say).not.toHaveBeenCalled();
  await f.undo();
  expect(say).not.toHaveBeenCalled();
  next();
  expect(say.mock.calls).toEqual([["Undone: mesh edit"]]);
  await f.redo();
  expect(say).toHaveBeenCalledOnce();
  next();
  expect(say.mock.calls).toEqual([["Undone: mesh edit"],["Redone: mesh edit"]]);
});

it("can name a local step or a return to an empty layout without a saved after image",()=>{
  const f=Object.assign(Object.create(Forge.prototype),{pen:{enabled:false},cursor:1,requested:0,
    changes:[{at:0,local(){}}],displayed:{history:[]}});
  expect(f.historyHint()).toBe("Undo last change");
  f.changes[0]={at:0,before:studio(),after:undefined};
  expect(f.historyHint()).toBe("Undo last change");
});
