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
  expect(roomLightPars("live")).toContain("#define FG_TOUR_LIGHT");
  const shader=roomLightChunk(forgeLighting,"live");
  const guard=shader.indexOf("dot(deltaLight,geometryNormal)>0.");
  expect(guard).toBeGreaterThan(0);
  const beforeLamp=shader.slice(guard,shader.indexOf("visibility=fgRoomLamp"));
  expect(beforeLamp).toContain("any(notEqual(pointLight.color");
  expect(beforeLamp).toContain("dot(deltaLight,deltaLight)");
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
  const replies={defer:false,queue:[] as (()=>void)[]};
  vi.stubGlobal("Worker",class{
    onmessage!:(e:unknown)=>void;
    postMessage(job:RoomJob){
      jobs.push(job);ticks.push(now);
      const reply=()=>this.onmessage({data:{room:job.room,pixels,bounce:job.bounce?bounce:undefined}});
      if(replies.defer)replies.queue.push(reply);
      else reply();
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
  return {frame,r,b,jobs,eye,ticks,incident,replies,bounce};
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
  expect(jobs.at(-1)?.lamps[0][0]).toBeCloseTo(1.44);
  expect(jobs.at(-1)?.bounce).toBeDefined();
  // Its shadows go along, a few centimetres at a time, and without the light that comes back.
  const shadows=jobs.slice(1).filter(j=>!j.bounce);
  expect(shadows.length).toBeGreaterThan(15);
  let last=0;
  for(const j of shadows){expect(j.lamps[0][0]-last).toBeLessThan(.08);last=j.lamps[0][0];}
  for(let i=1;i<ticks.length;i++)expect(ticks[i]-ticks[i-1]).toBeGreaterThanOrEqual(70);
  // The whole light is worked out now and then, and at rest.
  expect(jobs.length-shadows.length).toBeLessThanOrEqual(3);
  r.preview(b,false);
});

it("knows whether it can follow a lamp while somebody edits, and not where walls have changed",async()=>{
  const {b,frame,r,eye}=await tour();
  expect(r.stands(b)).toBe(true);
  b.roomLamps[0].position.x=.04;
  expect(r.stands(b)).toBe(true);
  const next=structuredClone(b.state);next.blocks[0].x+=100;
  b.apply(next);
  expect(r.stands(b)).toBe(false);
  eye.x=.01;for(let i=0;i<20;i++)frame();
  expect(r.stands(b)).toBe(true);
  r.preview(b,false);
});

it("shows every shadow of a lamp that moves, however late its worker answers",async()=>{
  const {b,frame,r,replies}=await tour();
  replies.defer=true;
  let shown=0,held=r.uniforms.fgRoomHeld.value[0].x;
  for(let i=1;i<=144;i++){
    b.roomLamps[0].position.x=i*.01;
    frame();
    // A quarter of a second behind, while the lamp takes a step with every picture.
    if(i%18===0){replies.queue.shift()?.();frame();}
    const now=r.uniforms.fgRoomHeld.value[0].x;
    if(now!==held){shown++;held=now;}
    expect(r.uniforms.fgRoomBulbs.value[0].w).toBeGreaterThan(0);
  }
  expect(shown).toBeGreaterThanOrEqual(6);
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

it("draws only the lamp that moved, and the same bytes as if all were drawn anew",()=>{
  const kept=new RoomRaster();
  const boxes=()=>Float32Array.from([0,0,2,1,1,.05,1,0, 2,0,0,.05,1,1,1,0, 0,-2,0,3,.05,3,1,0]);
  const other=()=>Float32Array.from([0,0,2,1,1,.05,1,0, 1.5,0,0,.05,1,1,1,0]);
  const table=[.5,-1,.6,.4,.1,.3,1,0, -.8,-1.2,-.4,.2,.6,.2,.8,.6],lamps:RoomJob["lamps"]=[[0,0,0,6],[1,.5,-1,5],[-1,.4,1,7],[0,0,0,0]];
  const job=(o:Partial<RoomJob>):RoomJob=>({room:1,focus:0,staticRoom:true,gates:table,lamps,...o});
  let standing=boxes;
  const same=(o:Partial<RoomJob>,fresh=false)=>{
    const got=kept.draw(job({...o,...(fresh && {boxes:standing()})})),want=new RoomRaster().draw(job({...o,boxes:standing()}));
    const asked=job(o);
    // A lamp that is out has no part that anybody reads: what stood there last may stay.
    asked.lamps.forEach((lamp,i)=>{
      const {start,size}=roomLayout(i,asked.focus),part=(p:Uint8Array)=>p.subarray(4*start,4*(start+6*size**2));
      if(lamp[3])expect(Buffer.compare(part(got.pixels),part(want.pixels)),`lamp ${i}`).toBe(0);
    });
    // It is handed over for good: whatever becomes of it, the next one is right.
    got.pixels.fill(7);
  };
  same({},true);
  for(let i=1;i<5;i++)same({lamps:[[i*.04,0,0,6],...lamps.slice(1)]});
  same({lamps:[...lamps.slice(0,3),[.3,1,.3,4]]});
  same({gates:table.map((v,i)=>i===0?v+.1:v)});
  same({gates:[]});
  same({staticRoom:false});
  same({focus:undefined,staticRoom:false});
  same({});
  standing=other;same({},true);
  same({lamps:[[.2,0,0,6],...lamps.slice(1)]});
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

it("prioritizes a new owner, keeps the old field, and ramps only the received slot",async()=>{
  const {b,frame,r,jobs}=await tour();
  const u=r.uniforms;
  const field=u.fgRoomFlux.value;
  const replace=(x:number)=>{
    b.roomLamps[0].position.x=x;
    (b.roomOwners as Int16Array)[0]++;
    frame();
    expect(u.fgRoomBulbs.value[0].w).toBe(-1);
    expect(u.fgRoomGain.value.x).toBe(0);
    expect(jobs.at(-1)?.bounce).toBeUndefined();
    expect(jobs.at(-1)?.lamps[0][0]).toBe(x);
    frame();
    expect(u.fgRoomBulbs.value[0].w).toBe(1);
    expect(u.fgRoomGain.value.x).toBeGreaterThan(0);
    expect(u.fgRoomGain.value.x).toBeLessThan(.01);
    expect(u.fgRoomFlux.value).toBe(field);
    expect(r.preview(b)).toBe(false);
  };
  replace(1);
  replace(2);
  let last=u.fgRoomGain.value.x;
  for(let i=0;i<45;i++){
    frame();
    const gain=u.fgRoomGain.value.x;
    expect(gain).toBeGreaterThanOrEqual(last);
    expect(gain-last).toBeLessThan(.07);
    last=gain;
  }
  expect(last).toBe(1);
  expect(r.preview(b)).toBe(true);
  expect(jobs.filter(j=>j.bounce)).toHaveLength(2);
  r.preview(b,false);
  expect(u.fgRoomGain.value.toArray()).toEqual([1,1,1,1]);
});

it("keeps a single delayed solve and requests only the last owner when it finishes",async()=>{
  const {b,frame,r,jobs,replies}=await tour();
  replies.defer=true;
  const lamp=b.roomLamps[0], owners=b.roomOwners as Int16Array;
  lamp.position.x=.125;
  frame();
  expect(jobs.at(-1)?.holdField).toBe(true);
  for(let i=0;i<60;i++){
    if(i%20===0){
      ++owners[0];
      lamp.position.x+=.5;
    }
    frame();
    expect(r.uniforms.fgRoomGain.value.x).toBe(0);
    expect(r.preview(b)).toBe(false);
  }
  expect(replies.queue).toHaveLength(1);
  replies.queue.shift()!();
  frame();
  frame();
  expect(jobs).toHaveLength(3);
  expect(jobs[2].lamps[0][0]).toBe(1.625);
  expect(jobs[2].bounce).toBeUndefined();
  expect(replies.queue).toHaveLength(1);
  replies.defer=false;
  replies.queue.shift()!();
  frame();
  expect(r.uniforms.fgRoomGain.value.x).toBeLessThan(.01);
  for(let i=0;i<40;i++)frame();
  expect(r.preview(b)).toBe(true);
  expect(jobs).toHaveLength(4);
  r.preview(b,false);
});

it("blends a fixed grid on the CPU without interpolating the divider words",async()=>{
  const {r,b,bounce,frame}=await tour();
  const u=r.uniforms,flux=u.fgRoomFlux.value!;
  const divider=24*SITES;
  bounce[0]=200;
  bounce[divider]=71;
  b.roomLamps[0].position.x+=.2;
  frame();frame();
  expect(r.preview(b)).toBe(false);
  const page=flux.image.data as Uint8Array;
  // Its shadow first. What comes back is worked out once it hangs still.
  for(let i=0;i<72 && page[divider]!==71;i++){expect(page[0]).toBe(0);frame();}
  expect(page[0]).toBe(0);
  let previous=0;
  for(let i=0;i<30;i++){
    frame();
    expect(u.fgRoomPrior.value.w).toBe(0);
    expect(page[divider]).toBe(71);
    expect(page[0]-previous).toBeLessThanOrEqual(12);
    expect(page[0]).toBeGreaterThanOrEqual(previous);
    previous=page[0];
  }
  expect(previous).toBe(200);
  expect(r.preview(b)).toBe(true);
  r.preview(b,false);
});

it("keeps both origins in one sampler during a move and releases the prior field",async()=>{
  const {r,b,bounce,eye,frame}=await tour();
  const u=r.uniforms,flux=u.fgRoomFlux.value!;
  const origin=u.fgRoomOrigin.value.clone();
  const data=flux.image.data as Uint8Array;
  data[0]=19;
  data[24*SITES]=158;
  bounce[0]=204;
  bounce[24*SITES]=23;
  eye.x=5;
  for(let i=0;i<30 && !u.fgRoomPrior.value.w;i++)frame();
  expect(u.fgRoomPrior.value.toArray()).toEqual([...origin.toArray(),1]);
  expect(u.fgRoomOrigin.value.x).not.toBe(origin.x);
  expect(u.fgRoomFlux.value).toBe(flux);
  expect(data.byteLength).toBe(56*SITES);
  expect([data[0],data[24*SITES],data[28*SITES],data[52*SITES]]).toEqual([204,23,19,158]);
  expect(r.preview(b)).toBe(false);
  const version=flux.version;
  let w=1;
  for(let i=0;i<32;i++){
    frame();
    expect(u.fgRoomPrior.value.w).toBeLessThanOrEqual(w);
    expect(w-u.fgRoomPrior.value.w).toBeLessThan(.061);
    w=u.fgRoomPrior.value.w;
  }
  expect(w).toBe(0);
  expect(flux.version).toBe(version);
  expect(r.preview(b)).toBe(true);
  eye.x=0;
  for(let i=0;i<30 && !u.fgRoomPrior.value.w;i++)frame();
  expect(u.fgRoomPrior.value.w).toBe(1);
  r.preview(b,false);
  expect(u.fgRoomPrior.value.w).toBe(0);
  expect(u.fgRoomFlux.value).toBeNull();
});
