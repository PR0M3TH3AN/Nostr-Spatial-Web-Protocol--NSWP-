import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {roomDaylight} from "../../../trials/forge-room-scene.mjs";
import {Blockout,groundMaterial} from "../src/blockout.js";
import type {Workshop} from "../src/fx.js";
import {checked} from "../src/library.js";
import {forgeLighting} from "../src/light-lod.js";
import {roomLayout,roomRows,roomSide,type RoomJob} from "../src/room-depth.js";
import {RoomRaster} from "../src/room-raster.js";
import {SITES} from "../src/probe-grid.js";

afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});

async function tour(){
  vi.stubGlobal("__questTour",true);
  vi.resetModules();
  const {RoomLight,roomLightPars,roomLightChunk}=await import("../src/room-light.js");
  expect(roomLightPars).toContain("#define FG_TOUR_LIGHT");
  const shader=roomLightChunk(forgeLighting);
  const guard=shader.indexOf("dot(deltaLight,geometryNormal)>0.");
  expect(guard).toBeGreaterThan(0);
  expect(shader.slice(guard,shader.indexOf("visibility=fgRoomLamp"))).toContain("any(notEqual(pointLight.color");
  expect(shader.indexOf("dot(deltaLight,deltaLight)")).toBeLessThan(shader.indexOf("visibility=fgRoomLamp"));
  const model=new T.Group(), b=new Blockout(new T.Scene(),model,groundMaterial());
  const scene=roomDaylight();
  Object.assign(scene.studio.blocks[0],{x:-4000,z:-4500,w:8000,d:9000});
  scene.studio.lights=[{x:0,y:2400,z:0,power:20,range:6000,color:0xffffff}];
  b.apply(checked(scene).studio!);
  const r=new RoomLight(),eye=new T.Vector3(0,1.7,0);
  const fx={fixtures:new Map(),list:[]} as unknown as Workshop;
  const jobs:RoomJob[]=[],ticks:number[]=[];
  let now=100;
  vi.stubGlobal("performance",{now:()=>now});
  vi.stubGlobal("document",{baseURI:"file:///"});
  const pixels=new Uint8Array(4*roomSide*roomRows),bounce=new Uint8Array(28*SITES);
  vi.stubGlobal("Worker",class{
    onmessage!:(e:unknown)=>void;
    postMessage(job:RoomJob){
      jobs.push(job);ticks.push(now);
      this.onmessage({data:{room:job.room,pixels,bounce}});
    }
    terminate(){}
  });
  const incident=b.roomSun.intensity;
  Object.defineProperty(b.atmosphere,"sunBeforeClouds",{value:incident});
  r.preview(b,true,false);
  function frame(){
    now+=1000/72;
    r.render(b,fx,eye,model);
  }
  for(let i=0;i<72;i++)frame();
  return {frame,r,b,jobs,eye,ticks,incident};
}

it("anchors an inn-sized room and keeps direct fades out of the static solve",async()=>{
  const {b,frame,r,jobs,eye,incident}=await tour();
  expect(r.preview(b)).toBe(true);
  expect(jobs[0].staticRoom).toBe(true);
  for(let i=0;i<432;i++){
    eye.z=3*Math.sin(i/40);
    b.roomLamps[0].intensity=1+i%20;
    b.roomSun.intensity=incident*(i%10)/10;
    frame();
  }
  expect(jobs).toHaveLength(1);
  expect(jobs[0].bounce?.bulbs[0]).toEqual([20,20,20]);
  expect(r.uniforms.fgRoomOn.value).toBe(true);
  expect(r.uniforms.fgRoomIndirect.value).toBe(true);
  r.preview(b,false);
});

it("coalesces moving lamp poses and installs the final position",async()=>{
  const {b,frame,r,jobs,ticks}=await tour();
  for(let i=1;i<=144;i++){
    b.roomLamps[0].position.x=i*.01;
    frame();
  }
  expect(r.preview(b)).toBe(false);
  for(let i=0;i<40;i++)frame();
  expect(r.preview(b)).toBe(true);
  expect(jobs.length).toBeLessThanOrEqual(8);
  expect(jobs.at(-1)?.lamps[0][0]).toBeCloseTo(1.44);
  for(let i=1;i<ticks.length;i++)expect(ticks[i]-ticks[i-1]).toBeGreaterThanOrEqual(350);
  r.preview(b,false);
});

it("leaves furniture in the tour lamp atlas and keeps the full layout separately",()=>{
  const raster=new RoomRaster();
  const job:RoomJob={room:1,lamps:[[0,1,0,6]],focus:0,gates:[0,1,2,.4,.4,.4,1,0]};
  const full=raster.draw(job),tour=raster.draw({...job,staticRoom:true});
  expect(full.compact[3]).toBeCloseTo(.4);
  expect(tour.compact[3]).toBe(0);
  expect(Buffer.compare(tour.pixels,full.pixels)).not.toBe(0);
});

it("caches single planes and empty squares but filters both edges of a caster",()=>{
  const {start,size}=roomLayout(0,0),mid=(size-1)/2;
  const job:RoomJob={room:1,focus:0,staticRoom:true,gates:[],lamps:[[0,0,0,6]],
    boxes:Float32Array.from([0,0,2,1,1,.05,1,0, 2,0,0,.05,1,1,1,0, 0,-2,0,1,.05,1,1,0])};
  const {pixels:p}=new RoomRaster().draw(job);
  const at=(face:number,x=mid,y=mid)=>4*(start+(face*size+y)*size+x);
  for(const [face,axis] of [[0,1],[3,2],[4,3]]){
    const i=at(face);
    expect(p[i]>>6).toBe(axis);
    expect(((p[i]&63)*256+p[i+1])/512).toBeCloseTo(1.95,2);
  }
  expect(p[at(4,6)]).toBe(255);
  for(const x of [22,71]){
    const i=at(4,x);
    expect(p[i]>>6).toBe(0);
    const lit=(j:number)=>Number(p[j+2]===255);
    const filter=(t:number)=>lit(i)*(1-t)+lit(i+4)*t;
    expect(filter(.25)).toBe(x===22?.75:.25);
    expect(filter(.75)).toBe(x===22?.25:.75);
  }
});
