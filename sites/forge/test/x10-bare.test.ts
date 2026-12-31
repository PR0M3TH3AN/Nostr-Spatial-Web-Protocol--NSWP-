import {expect,it,vi} from "vitest";
import * as T from "three";
import {GuardCosts} from "../src/room-costs-switches.js";
import {x10} from "../src/x10-spots.js";
vi.hoisted(()=>Object.assign(globalThis,{__x10Try:true}));

function setup(){
  const eye=new T.PerspectiveCamera(),scene=new T.Scene(),group=new T.Group();
  const calls:T.Material[]=[];
  const renderer={xr:{isPresenting:true,enabled:true,getCamera:()=>({cameras:[eye]})},
    shadowMap:{render:vi.fn()},renderBufferDirect:(_c:T.Camera,_s:T.Scene,_g:T.BufferGeometry,m:T.Material)=>calls.push(m)};
  const sheet={step:vi.fn(),read:{texture:{}}};
  const sky={clouds:{air:{sheet}},rain:{update:vi.fn()}};
  const rooms={sharpen:vi.fn()}, probes={render:vi.fn()}, water={ripples:{frame:vi.fn()}};
  const fx={roomCapture:vi.fn(),probe:{step:vi.fn()}},surroundings={step:vi.fn()};
  const forge={roomView:{wallsOnce:true},group,renderer,fx,surroundings,blockout:{atmosphere:sky,water,coatings:{shade:{rooms,probes,contacts:{}}}}};
  const room=new GuardCosts(forge as never,scene,{} as never,{} as never,{lend() {}} as never);
  room.spot=x10[2];
  const obj=new T.Mesh(new T.BoxGeometry(),new T.MeshPhongMaterial());
  group.add(obj);
  const draw=(camera=eye)=>(renderer as unknown as T.WebGLRenderer).renderBufferDirect(camera,scene,obj.geometry,obj.material,obj,null);
  return {room,view:forge.roomView,renderer,calls,draw,obj,eye,sheet,steps:()=>[rooms.sharpen,probes.render,fx.roomCapture,fx.probe.step,
    surroundings.step,water.ripples.frame,sky.rain.update,renderer.shadowMap.render]};
}
it("keeps the same eye submissions, grays only opaque meshes and restores the prior renderer",()=>{
  const s=setup(),original=s.renderer.renderBufferDirect;
  s.room.away("plain");
  s.draw();s.draw();
  expect(s.calls[0]).toBeInstanceOf(T.MeshBasicMaterial);
  expect(s.calls[1]).toBe(s.calls[0]);
  s.draw(new T.PerspectiveCamera());
  s.obj.material.transparent=true;s.draw();
  expect(s.calls.slice(2)).toEqual([s.obj.material,s.obj.material]);
  s.room.away("full");
  expect(s.renderer.renderBufferDirect).toBe(original);
  s.room.away("plain");s.obj.material.transparent=false;s.draw();
  expect(s.calls.at(-1)).toBe(s.calls[0]);
  s.room.lend(false);
  expect(s.renderer.renderBufferDirect).toBe(original);
});
it("holds the latest side pictures across both turns, then gives every producer back",()=>{
  const s=setup(),before=s.steps(),step=s.sheet.step;
  s.room.away("side-pictures");s.room.away("side-pictures");
  for(const fn of s.steps())fn();
  expect(s.sheet.step()).toBe(s.sheet.read.texture);
  for(const fn of before)expect(fn).not.toHaveBeenCalled();
  s.draw();expect(s.calls[0]).toBe(s.obj.material);
  s.room.away("full");
  expect(s.steps()).toEqual(before);
  expect(s.sheet.step).toBe(step);
});
it("restores already held passes if a later producer cannot be held",()=>{
  const s=setup(),before=s.steps(),step=s.sheet.step;
  Object.freeze(s.renderer.shadowMap);
  expect(()=>s.room.away("side-pictures")).toThrow();
  expect(s.steps()).toEqual(before);
  expect(s.sheet.step).toBe(step);
});

it("only accepts a complete v16 bare comparison for X10 control",async()=>{
  const {roomCosts}=await import("../src/room-costs-body.js");
  const names=["full","plain","side-pictures","walls-once","walls-once","side-pictures","plain","full"] as const;
  const head={planned:8,map:"x10-control",ran:{browser:"bitbrowser"},picture:{width:1680,height:1760}};
  const turns=names.map(name=>({name,frames:120,seconds:6,longestMs:75,programs:33,draws:90,triangles:140000,readings:0,MHz:null,gpuMs:null,cpuMs:12}));
  const send=(map:string,sequence=turns)=>roomCosts({...head,map} as never,0,sequence,"a".repeat(32),true,true);
  expect(send(head.map)?.turns.map(row=>row[0])).toEqual(names);
  expect(send("x10-desk")).toBeUndefined();
  expect(send("guard")).toBeUndefined();
  expect(send(head.map,turns.slice(0,4))).toBeUndefined();
  expect(send(head.map,[turns[1],turns[0],...turns.slice(2)])).toBeUndefined();
});

it("finds both control-room passes in the real GuardCosts even without hideable layers",()=>{
  const {room}=setup();
  room.spot={...x10[2],parts:["plain","side-pictures","walls-once"]};
  expect(room.parts()).toEqual(["plain","side-pictures","walls-once"]);
});

it("compares the old full pass with visible walls only and restores play on exit",()=>{
  const s=setup();
  s.room.spot={...x10[2],parts:["plain","side-pictures","walls-once"]};
  for(const turn of ["full","plain","side-pictures","walls-once","walls-once","side-pictures","plain","full"] as const){
    s.room.away(turn);
    expect(s.view.wallsOnce).toBe(turn==="walls-once");
  }
  s.room.lend(false);
  expect(s.view.wallsOnce).toBe(true);
});

it("promises to go on from Travel only after the nine places, for the bare room starts over",async()=>{
  const {X10Tour}=await import("../src/x10-speed-tour.js"), ends:string[]=[];
  const host={busy:()=>false,begin(){},move:()=>new Promise<void>(()=>{}),measure:()=>undefined,stop(){},restore(){},refresh(){},
    finish:(why:string)=>{ends.push(why);},sharing:()=>""};
  for(const bare of [true,false]){
    const tour=new X10Tour(host);
    tour.bare=bare;
    void tour.start(false);
    tour.stop();
  }
  expect(ends).toEqual(["Stopped.","Stopped. Continue from Travel."]);
});

it("waits for the water cut before counting the visible walls in a bare comparison",()=>{
  const roomView={wallsOnce:true,preparing:true};
  const shade={contacts:{},programs:{preparing:false},rooms:{place:{ready:true,risen:()=>1}}};
  const blockout={planting:{changing:false},water:{},coatings:{shade}};
  const close={comes:{damage:"off"},room:{ready:()=>true}};
  const room=new GuardCosts({group:new T.Group(),blockout,roomView} as never,new T.Scene(),{inPlace:true} as never,close as never,{} as never);
  room.spot={...x10[2],parts:["plain","side-pictures","walls-once"]};
  room.away("full");
  expect(room.ready()).toBe(true);
  room.away("walls-once");
  expect(room.ready()).toBe(false);
  roomView.preparing=false;
  expect(room.ready()).toBe(true);
  room.away("full");
  expect(room.ready()).toBe(true);
});
