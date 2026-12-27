import {afterEach, expect, it, vi} from "vitest";
import * as T from "three";
import {roomScene} from "../../../trials/forge-room-scene.mjs";
import {Blockout, groundMaterial} from "../src/blockout.js";
import {bunker} from "../src/bunker.js";
import {checked} from "../src/library.js";
import {roomDot, roomFace, roomRows, roomSide, roomSlots, roomSpan, roomStride, roomSun, type RoomJob, type RoomXYZ} from "../src/room-depth.js";
import {RoomRaster} from "../src/room-raster.js";
import {daylight} from "../src/solar.js";
import {architecture} from "../src/voxel/architecture.js";
import {sockets} from "../src/voxel/joints.js";
import {recipeText, stateRoot} from "../src/voxel/recipe.js";
import {MAX_LIGHTS, type Studio} from "../src/voxel/studio.js";
import type {Workshop} from "../src/fx.js";
import {LocalReflection} from "../src/local-reflection.js";

const fixture = checked(roomScene()), studio = fixture.studio!;
function boxes(s:Studio){
  const cuts=sockets(s.blocks,s.joints);
  return new Float32Array(s.blocks.flatMap((b,i)=>architecture(b,cuts[i]).filter(p=>!p.detail).flatMap(p=>[
    (p.x+p.w/2)/1000,(p.y+p.h/2)/1000,(p.z+p.d/2)/1000,p.w/2000,p.h/2000,p.d/2000,1,0,
  ])));
}
const signed = (pixels:Uint8Array,x:number,y:number) => {
  const k=2*(x+roomSide*y);
  return (256*pixels[k]+pixels[k+1])/512;
};
function sunlight(minutes:number,azimuth=210) {
  const axis=daylight(minutes,azimuth).sun.toArray();
  const sun=roomSun(axis,[0,1,0]);
  const {pixels}=new RoomRaster().draw({room:1,boxes:boxes(studio),sun,gates:[],lamps:[]});
  return (x:number,z:number,y=.1)=>{
    const p:RoomXYZ=[x,y,z];
    const index=(u:RoomXYZ,i:number)=>Math.floor(((roomDot(u,p)-sun.centre[i])/roomSpan+.5)*roomSide);
    const depth=signed(pixels,index(sun.u,0),index(sun.v,1));
    return 64-roomDot(axis,p)+sun.centre[2]-.008<=depth;
  };
}

it("projects the sill, lintel and jambs through both faces of the window at two hours",()=>{
  // Independent of the atlas: intersect a ray with the two planes of
  // the wall. Only compare points clear of the one-texel filter edge.
  const patches:number[][]=[];
  for(const minutes of [720,960]){
    const test=sunlight(minutes), {x,y,z}=daylight(minutes,210).sun;
    let count=0, total=0, checks=0;
    for(let i=-25;i<=25;i++)for(let j=-27;j<=-7;j++){
      const a=i/10,b=j/10;
      const gap=Math.min(...[-2.8,-3].map(wall=>{
        const t=(wall-b)/z;
        return Math.min(1.35-Math.abs(a+x*t),y*t-.7,2.45-y*t);
      }));
      if(Math.abs(gap)<.13)continue;
      expect(test(a,b),[minutes,a,b].join("/")).toBe(gap>0);
      checks++;
      if(gap>0){count++;total+=b;}
    }
    expect(checks).toBeGreaterThan(700);
    expect(count).toBeGreaterThan(45);
    patches.push([count,total/count]);
  }
  expect(patches[1][1]).toBeGreaterThan(patches[0][1]+.75);
  const door=sunlight(720,0);
  expect(door(0,2.5)).toBe(true);
  expect(door(1,2.5)).toBe(false);
  expect(door(0,1.5)).toBe(false);
});

function lampAt(job:RoomJob, slot=0, raster=new RoomRaster()){
  const {pixels}=raster.draw(job), lamp=job.lamps[slot];
  return (...p:RoomXYZ)=>{
    const d=p.map((v,i)=>v-lamp[i]), depth=Math.max(...d.map(Math.abs));
    const i=d.findIndex(v=>Math.abs(v)===depth), face=2*i+Number(d[i]<0);
    const pixel=(k:number)=>Math.min(roomFace-1,Math.floor((1+d[k%3]/depth)*roomFace/2));
    return +(depth-.008<=signed(pixels,face*roomFace+pixel(i+1),roomSide+slot*roomFace+pixel(i+2)));
  };
}

it("keeps the lamp on its side of a wall and above the cellar",()=>{
  const job:RoomJob={room:2,boxes:boxes(studio),gates:[],lamps:studio.lights.map(l=>[l.x/1000,l.y/1000,l.z/1000,l.range/1000])};
  const beside=lampAt(job), upstairs=lampAt(job,1), night=lampAt(job,2);
  expect(beside(10,.1,0)).toBe(1);
  expect(beside(13,.1,0)).toBe(0);
  expect(upstairs(-9,3.5,0)).toBe(1);
  expect(upstairs(-9,.1,0)).toBe(0);
  expect(night(-.8,.1,.15)).toBe(0);
  expect(night(1,.1,0)).toBe(1);
});

it("keeps a rotated gate, the 97th wall and all six lamp faces",()=>{
  const h=Math.SQRT1_2, raster=new RoomRaster();
  const job:RoomJob={room:1,lamps:[[0,0,0,8]],gates:[1,0,-1,.06,2,1,h,h],
    boxes:new Float32Array([...Array(96).fill([14,0,0,1,1,1,1,0]).flat(),-1,0,0,.05,1,1,1,0])};
  const closed=lampAt(job,0,raster);
  expect(closed(2,0,-2)).toBe(0);
  expect(closed(-2,0,0)).toBe(0);
  expect(closed(2,0,2)).toBe(1);
  const opened=lampAt({...job,boxes:undefined,gates:[]},0,raster);
  expect(opened(2,0,-2)).toBe(1);
  expect(opened(-2,0,0)).toBe(0);
  const shell=[0,1,2].flatMap(i=>[-1,1].flatMap(s=>{
    const p=[0,0,0],size=[1,1,1];p[i]=s;size[i]=.05;
    return [...p,...size,1,0];
  }));
  const test=lampAt({...job,gates:[],boxes:new Float32Array(shell)});
  for(const [a,b,c] of [[1,.3,.4],[.2,1,.5],[.4,.3,1]])for(const k of [-1,1]){
    expect(test(a*k*2,b*k*2,c*k*2)).toBe(0);
    expect(test(a*k*.5,b*k*.5,c*k*.5)).toBe(1);
  }
});

it("keeps a stationary bulb's map through a change of hour and a walk",()=>{
  const raster=new RoomRaster(), job:RoomJob={room:1,boxes:boxes(studio),gates:[],lamps:[[1,2,0,6]]};
  const before=raster.draw(job).pixels, start=2*roomSide*roomSide;
  const sun=roomSun([0,1,0],[0,1,0]);
  const after=raster.draw({...job,boxes:undefined,sun}).pixels;
  expect(after.byteLength).toBe(480*1024);
  expect(after.subarray(start).every((v,i)=>v===before[start+i])).toBe(true);
  expect(roomSun([0,1,0],[3,1,0],sun)).toEqual(sun);
  const next=roomSun([0,1,0],[5,1,0],sun);
  expect((next.centre[0]-sun.centre[0])*roomSide/roomSpan).toBe(96);
});

it("includes the bunker pieces around the guard room",()=>{
  const s=bunker().studio!, rows=boxes(s);
  let count=0;
  for(let i=0;i<rows.length;i+=roomStride){
    const reach=24+rows[i+3]+rows[i+5];
    if(Math.abs(rows[i]-4)<=reach&&Math.abs(rows[i+2]-6.7)<=reach)count++;
  }
  console.log("bunker boxes",rows.length/roomStride,"within the guard preview",count);
  expect(count).toBeGreaterThan(96);
  const map=lampAt({room:1,boxes:rows,gates:[],lamps:[[4,2.2,6.7,10]]});
  expect(map(4,.01,6.7)).toBe(1);
  expect(map(4,.01,3.8)).toBe(0);
});

afterEach(()=>vi.unstubAllGlobals());
it("accepts only the current result, reuses it at rest and leaves the world bytes alone",async()=>{
  const world=checked(roomScene()), text=recipeText(world), hash=await stateRoot(world);
  const model=new T.Group(), b=new Blockout(new T.Scene(),model,groundMaterial());
  b.apply(world.studio!);
  const rooms=b.coatings.shade.rooms;
  const fx={fixtures:new Map(),list:[]} as unknown as Workshop;
  const eye=new T.Vector3(0,1,0);
  const jobs:RoomJob[]=[];
  let worker:Fake;
  class Fake{
    constructor(){worker=this;}
    terminate=vi.fn();
    postMessage(data:RoomJob){jobs.push(structuredClone(data));}
    onmessage!:(e:unknown)=>void;
    answer(i:number){this.onmessage({data:{room:jobs[i].room,pixels:new Uint8Array(roomSide*roomRows*2).fill(i+1)}});}
  }
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  vi.stubGlobal("Worker",Fake);
  const render=()=>rooms.render(b,fx,eye,model);
  render();expect(jobs).toHaveLength(0);
  rooms.enabled=true;render();
  expect(jobs).toHaveLength(1);
  const moved=structuredClone(world.studio!);moved.blocks[5].x+=200;
  b.apply(moved);
  worker!.answer(0);render();
  expect(rooms.ready).toBe(false);
  expect(jobs[1].boxes).toBeDefined();
  worker!.answer(0);render();
  expect(rooms.uniforms.fgRoomDepth.value).toBeNull();
  worker!.answer(1);render();render();
  expect(rooms.ready).toBe(true);
  expect(jobs).toHaveLength(2);
  const first=rooms.uniforms.fgRoomDepth.value!.image.data;
  b.apply(world.studio!);
  render();
  expect(rooms.ready).toBe(false);
  expect(rooms.uniforms.fgRoomOn.value).toBe(true);
  expect(rooms.uniforms.fgRoomDay.value).toBe(true);
  expect(rooms.uniforms.fgRoomBulbs.value[0].w).toBe(1);
  expect(rooms.uniforms.fgRoomDepth.value!.image.data).toBe(first);
  worker!.answer(2);render();
  expect(rooms.ready).toBe(true);
  expect(rooms.uniforms.fgRoomDepth.value!.image.data).not.toBe(first);
  b.roomLamps[0].position.x+=.5;
  render();
  expect(rooms.uniforms.fgRoomBulbs.value[0].w).toBe(-1);
  expect(rooms.uniforms.fgRoomBulbs.value[1].w).toBe(1);
  expect(jobs[3].boxes).toBeUndefined();
  rooms.enabled=false;render();
  worker!.answer(3);render();
  expect(worker!.terminate).toHaveBeenCalledOnce();
  expect(rooms.uniforms.fgRoomDepth.value).toBeNull();
  expect(recipeText(world)).toBe(text);
  expect(await stateRoot(world)).toBe(hash);
});

it("keeps fixed sampler counts with both shadows and leaves terrain alone",()=>{
  const ground=groundMaterial(), b=new Blockout(new T.Scene(),new T.Group(),ground);
  b.coatings.reflection=new LocalReflection();
  b.apply(studio);
  const binding=(material:T.Material)=>{
    const shader={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    return shader;
  };
  const building=binding((b.captureObjects()[0] as T.Mesh).material as T.Material);
  const names=(f:string)=>[...f.matchAll(/uniform (?:highp )?sampler\w+ ([^;]+);/g)]
    .flatMap(m=>m[1].split(",")).filter(n=>f.split(n).length>2);
  expect(building.vertexShader).toContain("sampler2D woodField");
  expect(names(building.fragmentShader).length+2).toBe(12);
  expect(building.fragmentShader).toContain("fgRoomLamp(fgRoomP,geometryPosition-pointLight.position)");
  expect(building.fragmentShader).toContain("fgRoomP=2.*roomP-contactP");
  expect(roomSlots).toBe(MAX_LIGHTS);
  expect(binding(ground).fragmentShader).not.toContain("fgRoomDepth");
  expect(names(binding(ground).fragmentShader).length+2).toBe(14);
  expect(names(binding(b.roofs.cap.material).fragmentShader).length+2).toBe(3);
});

it("moves the door's shadow while keeping the same light behind it",()=>{
  const job:RoomJob={room:1,boxes:boxes(studio),gates:[],lamps:[[0,1.2,4.2,6]],sun:roomSun(daylight(720,0).sun.toArray(),[0,1,0])};
  const raster=new RoomRaster();
  const measure=(input:RoomJob)=>{
    const {pixels}=raster.draw(input), p:RoomXYZ=[0,.1,2.5], sun=input.sun!;
    const cell=(a:RoomXYZ,k:number)=>Math.floor(((roomDot(a,p)-sun.centre[k])/roomSpan+.5)*roomSide);
    const depth=signed(pixels,cell(sun.u,0),cell(sun.v,1));
    return [lampAt({...input,boxes:undefined},0,raster)(0,1.2,2),+(depth>=64-roomDot(sun.axis,p)+sun.centre[2]-.008)];
  };
  expect(measure(job)).toEqual([1,1]);
  const gate={...job,boxes:undefined,gates:[0,1.2,2.9,.75,1.1,.05,1,0]};
  expect(measure(gate)).toEqual([0,0]);
  expect(measure({...gate,gates:[2,1.2,2.9,.75,1.1,.05,1,0]})).toEqual([1,1]);
});

it("keeps night free of solar work, airless worlds on the original lighting and a failed worker harmless",()=>{
  const model=new T.Group(), b=new Blockout(new T.Scene(),model,groundMaterial());
  b.apply(checked(roomScene(0)).studio!);
  const fx={fixtures:new Map(),list:[]} as unknown as Workshop, rooms=b.coatings.shade.rooms;
  const jobs:RoomJob[]=[];
  class WorkerStub {
    postMessage(data:RoomJob){jobs.push(data);}
    terminate(){}
  }
  vi.stubGlobal("Worker",WorkerStub);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  const render=()=>rooms.render(b,fx,new T.Vector3(),model);
  rooms.enabled=true;
  render();
  expect(jobs[0].sun).toBeUndefined();
  expect(jobs[0].lamps).toHaveLength(3);
  b.apply({...b.state,atmosphere:{...b.state.atmosphere!,minutes:720,space:true}});
  render();
  expect(jobs).toHaveLength(1);
  expect(rooms.uniforms.fgRoomOn.value).toBe(false);
  vi.stubGlobal("Worker",undefined);
  b.apply(studio);render();
  expect(rooms.failed).toBe(true);
  expect(rooms.uniforms.fgRoomOn.value).toBe(false);
});

it("coalesces changes of hour and gate pose, including an edit during a pending job",()=>{
  const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial());
  b.apply(studio);
  const rooms=b.coatings.shade.rooms, gate=new T.Mesh();
  gate.position.set(0,1.2,2.9);
  gate.scale.set(1.5,2.2,.1);
  const fx={fixtures:new Map([[0,gate]]),list:[{kind:"Gate"}]} as unknown as Workshop;
  const jobs:RoomJob[]=[];
  let send:(i:number)=>void;
  class WorkerStub {
    constructor(){
      send=i=>this.onmessage({data:{room:jobs[i].room,pixels:new Uint8Array(2*roomSide*roomRows)}});
    }
    onmessage!:(message:unknown)=>void;
    postMessage(job:RoomJob, transfer:Transferable[]){jobs.push(structuredClone(job,{transfer}));}
    terminate(){}
  }
  vi.stubGlobal("Worker",WorkerStub);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  let time=0;
  const clock=vi.spyOn(performance,"now").mockImplementation(()=>time);
  const render=()=>rooms.render(b,fx,new T.Vector3(0,1,0),new T.Group());
  try {
    rooms.enabled=true;
    render();
    const noon=jobs[0].sun!.axis;
    expect(jobs[0].gates).toEqual([0,1.2,2.9,.75,1.1,.05,1,0]);
    b.apply(checked(roomScene(960)).studio!);
    render();
    gate.position.x=2;
    time=95;
    render();
    expect(jobs).toHaveLength(1);
    send!(0);render();
    expect(rooms.ready).toBe(false);
    expect(jobs[1].sun!.axis).not.toEqual(noon);
    expect(jobs[1].gates[0]).toBe(2);
    expect(jobs[1].boxes).toBeUndefined();
    send!(1);render();
    expect(rooms.ready).toBe(true);
    expect(rooms.uniforms.fgRoomAxis.value.toArray()).toEqual(jobs[1].sun!.axis);
    time=195;
    render();
    expect(jobs).toHaveLength(2);
    b.apply({...studio,blocks:[],lights:[]});
    render();
    expect(rooms.uniforms.fgRoomOn.value).toBe(false);
    expect(rooms.uniforms.fgRoomDepth.value).toBeNull();
  } finally {
    rooms.enabled=false;
    clock.mockRestore();
  }
});
