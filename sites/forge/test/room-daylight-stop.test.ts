import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {roomDaylight} from "../../../trials/forge-room-scene.mjs";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {checked} from "../src/library.js";
import type {Workshop} from "../src/fx.js";
import {RoomDaylightStop} from "../src/room-daylight-stop.js";
import {RoomRaster} from "../src/room-raster.js";
import {roomBoxes,roomBounce} from "../src/room-bounce.js";
import {roomDot,roomWide,type RoomJob,type RoomXYZ} from "../src/room-depth.js";
import {sampleRoom} from "./room-sample.js";

afterEach(()=>vi.unstubAllGlobals());

/** `quiet`: somebody has the light of rooms and the probes off, so that what runs is the stop's own. */
function windowSeat(quiet=true){
  const model=new T.Group(), b=new Blockout(new T.Scene(),model,groundMaterial());
  const s=checked(roomDaylight(75,true)).studio!;
  b.apply(s);
  const rooms=b.coatings.shade.rooms;
  if(quiet)b.coatings.shade.probes.here=rooms.enabled=rooms.bounce=false;
  const fx={fixtures:new Map(),list:[]} as unknown as Workshop;
  const eye=new T.Vector3(1,1.7,1);
  const jobs:RoomJob[]=[];
  let now=0,starts=0,ends=0;
  let worker:TestWorker;
  vi.stubGlobal("performance",{now:()=>now});
  vi.stubGlobal("document",{baseURI:"file:///"});
  class TestWorker {
    onmessage!:(event:unknown)=>void;
    onerror!:()=>void;
    constructor(){worker=this;starts++;}
    postMessage(job:RoomJob){jobs.push(job);}
    terminate(){ends++;}
  }
  vi.stubGlobal("Worker",TestWorker);
  const stop=new RoomDaylightStop(b,180);
  function frame(ms=1000/72){
    now+=ms;
    if(rooms.running)rooms.render(b,fx,eye,model);
    return stop.poll();
  }
  function submit(){
    const n=jobs.length;
    expect(stop.toggle()).toBe("pending");
    for(let i=0;i<15 && jobs.length===n;i++)frame();
    expect(jobs).toHaveLength(n+1);
    return jobs[n];
  }
  return {s,b,rooms,stop,frame,submit,jobs,worker:()=>worker,counts:()=>[starts,ends]};
}

it("moves the sun across a fixed window with one solve per time and no idle jobs",()=>{
  const {b,s,rooms,stop,frame,submit,jobs,worker,counts}=windowSeat();
  const bytes=JSON.stringify(s),revision=b.structureRevision;
  const sky=b.water.sky.clone(),sunlight=b.water.sunlight.clone();
  const raster=new RoomRaster();
  let shapes:ReturnType<typeof roomBoxes>;
  function solve(){
    const job=submit();
    if(job.boxes)shapes=roomBoxes(job.boxes,job.colors);
    const result=raster.draw(job),bounce=roomBounce(job,shapes);
    worker().onmessage({data:{...result,bounce}});
    for(let i=0;i<60 && stop.poll()==="pending";i++)frame();
    expect(stop.poll()).toBe("ready");
    expect(rooms.reflections).toBe(false);
    const {axis,u,v,centre}=job.sun!;
    function beam(p:RoomXYZ){
      const cell=(a:RoomXYZ,c:number)=>Math.floor(((roomDot(p,a)-c)/16+.5)*roomWide);
      const i=4*(cell(u,centre[0])+roomWide*cell(v,centre[1]));
      return (result.pixels[i]*256+result.pixels[i+1])/512>=64+centre[2]-roomDot(p,axis)-.05;
    }
    return {axis,beam,bytes:result.pixels.byteLength+bounce.byteLength,
      ceiling:sampleRoom(bounce,job.bounce!.centre,[0,3.1,-1],3)[0]};
  }
  const morning=solve();
  expect(stop.label).toBe("8:30 am");
  expect(stop.action).toBe("Show 3:30 pm");
  const map=rooms.uniforms.fgRoomDepth.value,flux=rooms.uniforms.fgRoomFlux.value;
  const afternoon=solve();
  expect(stop.label).toBe("3:30 pm");
  expect(stop.action).toBe("Show 8:30 am");
  expect(afternoon.axis[0]).toBeCloseTo(0);
  expect(afternoon.axis[1]).toBeCloseTo(morning.axis[1]);
  expect(afternoon.axis[2]).toBeLessThan(0);
  for(const x of [-.8,0,.8]){
    expect(morning.beam([x,.1,-1])).toBe(false);
    expect(afternoon.beam([x,.1,-1])).toBe(true);
  }
  expect(afternoon.beam([2,.1,-1])).toBe(false);
  expect(afternoon.ceiling).toBeGreaterThan(morning.ceiling);
  expect(afternoon.bytes).toBe(384*640*4+12*6*12*7*4);
  expect(rooms.uniforms.fgRoomDepth.value).toBe(map);
  expect(rooms.uniforms.fgRoomFlux.value).toBe(flux);
  for(let i=0;i<720;i++)frame();
  expect(jobs).toHaveLength(2);
  expect(jobs[1].boxes).toBeUndefined();
  expect(counts()).toEqual([1,0]);
  expect(JSON.stringify(b.state)).toBe(bytes);
  expect(stop.reset()).toBe("idle");
  expect(stop.reset()).toBe("idle");
  expect(b.water.sky.equals(sky)).toBe(true);
  expect(b.water.sunlight.equals(sunlight)).toBe(true);
  expect(b.structureRevision).toBe(revision);
  expect(rooms.testing).toBe(false);
  expect(rooms.running).toBe(false);
  expect(rooms.uniforms.fgRoomDepth.value).toBeNull();
  expect(rooms.uniforms.fgRoomFlux.value).toBeNull();
  expect(counts()).toEqual([1,1]);
});

it("takes one press at a time, waits for a slow device and ignores work from an earlier visit",()=>{
  const {b,rooms,stop,frame,submit,worker,counts}=windowSeat();
  const sky=b.water.sunlight.clone();
  const old=submit(),first=worker();
  expect(frame(1600)).toBe("pending");
  expect(stop.toggle()).toBe("pending");
  expect(frame(5000)).toBe("pending");
  expect(stop.action).toBeUndefined();
  expect(rooms.testing && rooms.enabled).toBe(true);
  stop.reset();
  expect(b.water.sunlight.equals(sky)).toBe(true);
  expect(counts()).toEqual([1,1]);
  submit();
  first.onmessage({data:{room:old.room}});
  expect(frame()).toBe("pending");
  stop.reset();
  expect(counts()).toEqual([2,2]);
  expect(rooms.testing).toBe(false);
});

it("ends its worker where the light is on by itself, and leaves the world the one that is its own",()=>{
  const {rooms,stop,frame,worker,counts}=windowSeat(false);
  const alive=()=>counts()[0]-counts()[1];
  for(let visit=0;visit<4;visit++){
    expect(stop.toggle()).toBe("pending");
    for(let i=0;i<30;i++)frame();
    expect(alive()).toBe(1);
    const before=worker();
    stop.reset();
    // Its own is over, and the ordinary light goes on with one of its own.
    expect(rooms.testing).toBe(false);
    expect(rooms.running).toBe(true);
    expect(worker()).not.toBe(before);
    for(let i=0;i<30;i++)frame();
    expect(alive()).toBe(1);
  }
  rooms.enabled=rooms.bounce=false;
  expect(alive()).toBe(0);
});

it("returns a borrowed preview and leaves a replacement level's sky alone",()=>{
  const {b,rooms,stop,submit}=windowSeat();
  rooms.preview(b,true,true);
  submit();
  expect(rooms.reflections).toBe(false);
  const next=checked(roomDaylight(95)).studio!;
  next.atmosphere!.minutes=1110;
  b.apply(next);
  const sunlight=b.water.sunlight.clone();
  expect(stop.poll()).toBe("idle");
  expect(b.water.sunlight.equals(sunlight)).toBe(true);
  expect(rooms.testing && rooms.enabled && rooms.reflections).toBe(true);
  rooms.preview(b,null);
});
