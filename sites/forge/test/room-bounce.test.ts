import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import * as T from "three";
import { roomCabin, roomScene, roomDaylight, roomCellar } from "../../../trials/forge-room-scene.mjs";
import {sampleRoom} from "./room-sample.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { bunker } from "../src/bunker.js";
import { checked } from "../src/library.js";
import type { Workshop } from "../src/fx.js";
import { W,H,SITES,probeAt,type Box,type RGB } from "../src/probe-grid.js";
import { roomBoxes, roomBounce } from "../src/room-bounce.js";
import { roomPitch,roomRows,roomSide,roomSun,type RoomJob } from "../src/room-depth.js";
import {probeTracer} from "../src/probe-solve.js";
import { daylight } from "../src/solar.js";

const fixture=(name:string)=>JSON.parse(readFileSync(new URL("../../../trials/forge-room-"+name+".json",import.meta.url),"utf8"));
// The room's own bounced light: what stands in where a visitor has the probes off.
const blockout=()=>{const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial());b.coatings.shade.probes.here=false;return b;};
const box=(x:number,y:number,z:number,w:number,h:number,d:number):Box=>({x,y,z,w,h,d,c:1,s:0,tint:[.6,.4,.2]});
const shell=[box(0,0,0,4,.05,4),box(0,3,0,4,.05,4),
  ...[-1,1].flatMap(s=>[box(s*4,1.5,0,.05,1.5,4),box(0,1.5,s*4,4,1.5,.05)])];
const index=(x:number,y:number,z:number)=>x+W*(y+H*z);
const lobe=(data:Uint8Array,i:number,j:number)=>data[4*(i+j*SITES)];
function bulbs(centre:RGB):RoomJob{
  return {room:1,gates:[],lamps:[[-2,1.5,0,8]],bounce:{centre,sun:[0,0,0],bulbs:[[32,30,28]]}};
}
function peak(data:Uint8Array,i:number){
  return Math.max(...Array.from({length:6},(_,j)=>lobe(data,i,j)));
}
function geometry(b:Blockout){
  const shapes=b.coatings.shade.contacts.sources;
  return roomBoxes(new Float32Array(shapes.flatMap(({p,half,cos,sin})=>
    [...p.toArray(),...half.toArray(),cos,sin])),new Uint32Array(shapes.map(s=>s.tint)));
}

it("resolves the beam as a directional ceiling contribution and retains the floor color",()=>{
  const b=blockout();
  b.apply(checked(roomScene()).studio!);
  const axis=daylight(720,210).sun.toArray(), centre:RGB=[0,1.6,0];
  const input:RoomJob={room:1,lamps:[],gates:[],sun:roomSun(axis,centre),bounce:{centre,sun:[4,4,4],bulbs:[]}};
  const shapes=geometry(b);
  for(const shape of shapes)shape.tint=[.65,.25,.12];
  const data=roomBounce(input,shapes);
  const near=index(6,4,3), far=index(6,4,8);
  expect(lobe(data,near,3)).toBeGreaterThan(2*lobe(data,far,3));
  expect(lobe(data,near,3)).toBeGreaterThan(lobe(data,near,2)+20);
  expect(lobe(data,near,3)).toBeGreaterThan(2*data[4*(near+3*SITES)+2]);
  const closed=roomBounce({...input,gates:[0,1.7,-2.9,1.4,1,.09,1,0]},shapes);
  expect(lobe(closed,near,3)).toBe(0);
});

it("retains a divider after 219 pieces and keeps both legs of lamp bounce on the same side",()=>{
  const input=bulbs([0,1.5,0]);
  const pieces=[...shell,...Array.from({length:219},(_,i)=>box(12+i*.01,1,0,.1,.2,.1)),box(0,1.5,0,.05,1.5,4)];
  const data=roomBounce(input,pieces);
  expect(peak(data,index(4,2,5))).toBeGreaterThan(20);
  for(const n of [0,1,2,3,4,5]){
    expect(sampleRoom(data,input.bounce!.centre,[.051,1.5,0],n)).toEqual([0,0,0]);
  }
  for(let i=0;i<SITES;i++)if(i%W>=6)expect(peak(data,i)).toBe(0);
  const through=roomBounce(input,pieces.slice(0,-1));
  expect(peak(through,index(6,2,5))).toBeGreaterThan(0);
});

it("keeps the cellar below a bright floor clear of bounced light",()=>{
  const data=roomBounce(bulbs([0,0,0]),[...shell,box(0,-3,0,4,.05,4)]);
  expect(peak(data,index(4,4,5))).toBeGreaterThan(20);
  expect(sampleRoom(data,[0,0,0],[0,-.051,0],2)).toEqual([0,0,0]);
  for(let i=0;i<SITES;i++)if(probeAt({x:0,y:0,z:0,pitch:roomPitch},i).y<0)expect(peak(data,i)).toBe(0);
});

it("lights the guard room in both bunker recipes and reads the cabin with the trial panel",()=>{
  const b=blockout();
  for(const r of [bunker(),checked(fixture("dressed"))]){
    b.apply(r.studio!);
    const shapes=geometry(b);
    expect(shapes.length).toBeGreaterThan(219);
    const input=bulbs([4,1.5,6.7]);
    input.lamps=[[4.2,1.55,6,8.5]];
    const data=roomBounce(input,shapes);
    expect(peak(data,index(6,3,5))).toBeGreaterThan(0);
  }
  b.apply(checked(roomCabin(fixture("cabin"))).studio!);
  expect(b.coatings.shade.contacts.sources.some(s=>Math.abs(s.half.x-.1875)<.001)).toBe(true);
});

it("keeps the displayed field while a newer hour replaces a pending one, independently of contrast",()=>{
  const model=new T.Group(),b=blockout(), rooms=b.coatings.shade.rooms;
  const fx={fixtures:new Map(),list:[]} as unknown as Workshop;
  const setTime=(t:number)=>b.apply(checked(roomScene(t)).studio!);
  setTime(720);
  const jobs:RoomJob[]=[];
  let answer:(i:number)=>void;
  class WorkerStub {
    onmessage!:(data:unknown)=>void;
    constructor(){
      answer=i=>this.onmessage({data:{room:jobs[i].room,pixels:new Uint8Array(4*roomSide*roomRows),bounce:new Uint8Array(28*SITES).fill(i+1)}});
    }
    postMessage(job:RoomJob, transfer:Transferable[]){jobs.push(structuredClone(job,{transfer}));}
    terminate(){}
  }
  vi.stubGlobal("Worker",WorkerStub);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  const render=(x=0)=>{
    for(let i=0;i<10;i++)rooms.render(b,fx,new T.Vector3(x,1.6,1),model);
  };
  const field=()=>rooms.uniforms.fgRoomFlux.value?.image.data;
  try{
    rooms.enabled=rooms.bounce=false;
    expect(rooms.running).toBe(false);
    rooms.bounce=true;
    render();
    expect(jobs[0].colors!.length).toBeGreaterThan(0);
    answer!(0);render();render(1.85);
    expect(rooms.ready).toBe(true);
    expect(rooms.uniforms.fgRoomOn.value).toBe(false);
    expect(rooms.uniforms.fgRoomIndirect.value).toBe(true);
    expect(jobs).toHaveLength(1);
    setTime(780);render();
    setTime(960);answer!(1);render();
    expect(rooms.ready).toBe(false);
    expect(field()?.[0]).toBe(1);
    expect(jobs).toHaveLength(3);
    answer!(2);render();
    expect(field()?.[0]).toBe(3);
    rooms.detail=false;
    render();
    expect(jobs[3].bounce).toBeUndefined();
    answer!(3);render();
    expect(rooms.ready).toBe(true);
    expect(field()?.[0]).toBe(3);
    rooms.bounce=false;
    expect(field()).toBeUndefined();
  } finally {rooms.bounce=false;vi.unstubAllGlobals();}
});

it("returns warm light along the cabin panel's side and reads the floor and ceiling finishes",()=>{
  const b=blockout();
  b.apply(checked(roomCabin(fixture("cabin"))).studio!);
  const eye=new T.Vector3(-2,1.7,-3.75);
  for(let i=0;i<25;i++)b.viewer(eye,false,false);
  const shapes=b.coatings.shade.contacts.sources;
  expect(shapes.some(s=>s.tint===0x997250 && s.half.x>1)).toBe(true);
  expect(shapes.some(s=>s.tint===0xffe3b3)).toBe(true);
  const axis=b.roomSun.position.clone().sub(b.roomSun.target.position).normalize().toArray();
  const input:RoomJob={room:1,gates:[],sun:roomSun(axis,eye.toArray()),
    lamps:b.roomLamps.map(l=>[l.position.x,l.position.y,l.position.z,l.distance]),
    bounce:{centre:[-2,1.6,-2.5],sun:b.roomSun.color.clone().multiplyScalar(b.roomSun.intensity).toArray(),
      bulbs:b.roomLamps.map(l=>l.color.clone().multiplyScalar(l.intensity).toArray())}};
  const solids=geometry(b),trace=probeTracer(solids);
  const end=trace(-4.6,1.6,-3,0,0,1,.3);
  expect(end.t).toBeCloseTo(.1);
  expect(end.nz).toBe(-1);
  const soffit=trace(-4.9,1.9,-3.75,0,1,0,.3);
  expect(soffit.t).toBeCloseTo(.1);
  expect(soffit.ny).toBe(-1);
  for(const lamp of input.lamps){
    expect(lamp[2]).toBeGreaterThan(-2.9);
    expect(lamp[1]).toBeGreaterThanOrEqual(2);
  }
  const data=roomBounce(input,solids);
  const side=sampleRoom(data,input.bounce!.centre,[-4.6,1.6,-2.9],5);
  expect(side[0]).toBeGreaterThan(.025);
  expect(side[0]).toBeGreaterThan(side[2]);
  const underside=sampleRoom(data,input.bounce!.centre,[-4.9,2,-3.75],3);
  expect(underside[0]).toBeGreaterThan(.02);
  expect(underside[0]).toBeGreaterThan(underside[2]);
  const i=index(3,3,4),red=lobe(data,i,5);
  expect(red).toBeGreaterThan(30);
  expect(red).toBeGreaterThan(data[4*(i+5*SITES)+2]);
});

it("binds the room to opaque loose materials after their own vertex work",()=>{
  const place=blockout(), {shade}=place.coatings, metal=new T.MeshPhysicalMaterial();
  // Open land has no room to light.
  place.apply(checked(roomScene(720)).studio!);
  metal.onBeforeCompile=s=>{s.vertexShader="// painted\n"+s.vertexShader;};
  shade.rooms.bounce=true;
  shade.loose(metal);shade.loose(metal);
  const shader={...T.ShaderLib.physical,uniforms:{},defines:metal.defines} as T.WebGLProgramParametersWithUniforms;
  metal.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain("// painted");
  expect(shader.vertexShader.indexOf("vec3 worldP=")).toBeGreaterThan(shader.vertexShader.indexOf("#include <skinning_vertex>"));
  expect(shader.fragmentShader.match(/uniform highp sampler3D fgRoomFlux/g)).toHaveLength(1);
  expect(shader.uniforms.fgRoomFlux).toBe(shade.rooms.uniforms.fgRoomFlux);
});

it("keeps the full cabin wall below the start of the roof fade",()=>{
  const b=blockout(), cabin=checked(fixture("cabin")).studio!;
  b.apply(cabin);
  const shade=b.coatings.shade, wall=cabin.blocks[0];
  shade.clear(64);
  shade.cover(new T.Box3(new T.Vector3(-5,.1,-5),new T.Vector3(1,3.1,0)),new T.Matrix4(),wall);
  const shader={...T.ShaderLib.lambert,uniforms:{},defines:{FG_ROOMS:1}} as unknown as T.WebGLProgramParametersWithUniforms;
  shade.bind(shader);
  const {data,width}=shader.uniforms.roomField.value.image;
  const start=Number(shader.fragmentShader.match(/smoothstep\(story\.y\+([.\d]+),/)?.[1]);
  // Include the two neighbouring texels of the inner wall at either end.
  let low=Infinity;
  for(let i=-20;i<4;i++)for(let j=-20;j<0;j++){
    const k=4*(i+width/2+(j+width/2)*width);
    if(data[k+2]!==255)throw Error("Roof coverage at "+i+","+j);
    low=Math.min(low,data[k+1]*32/255-8+start);
  }
  expect(low).toBeGreaterThan((wall.y+wall.h)/1000);
  expect(start).toBeGreaterThan(16/255);
});

// Exercise the production sky, lamp selection, geometry transfer and solver.
function solved(r:ReturnType<typeof roomDaylight>,at:RGB,change?:(shapes:Box[],input:RoomJob)=>void){
  const b=blockout(),model=new T.Group(),eye=new T.Vector3(...at);
  b.apply(checked(r).studio!);
  for(let i=0;i<25;i++)b.viewer(eye,false,false);
  const rooms=b.coatings.shade.rooms;
  let job:RoomJob|undefined;
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  vi.stubGlobal("Worker",class{
    postMessage(req:RoomJob){job=req;}
    terminate(){}
  });
  try{
    rooms.bounce=true;
    const fx={fixtures:new Map(),list:[]} as unknown as Workshop;
    for(let i=0;i<40&&!job;i++)rooms.render(b,fx,eye,model);
    if(!job?.boxes || !job.bounce?.sky)throw Error("Missing daylight input");
    const shapes=roomBoxes(job.boxes,job.colors);
    change?.(shapes,job);
    const data=roomBounce(job,shapes),centre=job.bounce.centre;
    return (p:RGB,face:number)=>sampleRoom(data,centre,p,face);
  } finally {rooms.bounce=false;vi.unstubAllGlobals();}
}

it("brings clear and overcast daylight through the window and reflects it once",()=>{
  for(const clouds of [12,100]){
    const r=roomDaylight(clouds,true);
    const field=solved(r,[1,1.7,1],(_,job)=>{job.sun=undefined;});
    const floor=(z:number)=>field([0,.1,z],2)[1];
    expect(floor(-2)).toBeGreaterThan(.08);
    expect(floor(-2)).toBeGreaterThan(floor(0)*1.6);
    expect(floor(0)).toBeGreaterThan(floor(2)*1.4);
    const front=field([2,1.6,-2.8],4)[1];
    expect(front).toBeGreaterThan(.005);
    expect(field([2,1.6,2.8],5)[1]).toBeGreaterThan(front*1.6);
    const closed=solved(r,[1,1.7,1],shapes=>shapes.push(box(0,1.65,-2.9,1.38,.92,.1)));
    expect(closed([0,.1,-2],2)).toEqual([0,0,0]);
  }
  const night=roomDaylight(12,true);
  night.studio.atmosphere.minutes=0;
  expect(solved(night,[1,1.7,1])([0,.1,-2],2)[1]).toBeLessThan(.01);
});

it("keeps the lower room sealed from sky and lit ground across a shared slab",()=>{
  const r=roomCellar();
  expect(solved(r,[2,5.1,2])([0,3.5,-2],2)[1]).toBeGreaterThan(.08);
  const lower=solved(r,[2,1.7,2]);
  expect(lower([0,.1,-2],2)).toEqual([0,0,0]);
  expect(lower([0,3.1,-2],3)).toEqual([0,0,0]);
  const input=bulbs([0,0,0]);
  input.lamps=[];
  input.bounce!.sky={horizon:[1,1,1],zenith:[.7,.8,1],soil:[.7,.5,.3]};
  const cellar=[...shell.map(b=>({...b,y:b.y-3})),box(0,3,0,4,.05,4)];
  const data=roomBounce(input,cellar);
  expect(peak(data,index(5,4,5))).toBeGreaterThan(0);
  for(let i=0;i<SITES;i++)if(probeAt({x:0,y:0,z:0,pitch:roomPitch},i).y<0)expect(peak(data,i)).toBe(0);
});

it("interpolates continuously on the study walls and ceiling and on white plaster",()=>{
  for(const [recipe,x0,x1,z0,z1] of [
    [roomCabin(fixture("cabin")),1.2,4.8,-4.8,-.2],
    [roomDaylight(12,true),-2.8,2.8,-2.8,2.8],
  ] as const){
    const field=solved(recipe,[(x0+x1)/2,1.7,(z0+z1)/2]);
    let jump=0;
    const sweep=(length:number,at:(t:number)=>RGB,face:number)=>{
      let last=field(at(.02),face)[1];
      for(let t=.025;t<length-.02;t+=.005){
        const light=field(at(t),face)[1];
        jump=Math.max(jump,Math.abs(last-light));
        last=light;
      }
    };
    for(const z of [z0+.04,z0+.29,(z0+z1)/2,z1-.06]){
      sweep(3,t=>[x1,.1+t,z],1);
      sweep(x1-x0,t=>[x0+t,3.1,z],3);
    }
    for(const y of [2.63,2.86,3.04])sweep(x1-x0,t=>[x0+t,y,z0],4);
    expect(jump).toBeLessThan(.05);
  }
});

it("uses two corners for filtering only when each axis has independent reach",()=>{
  const b=blockout();
  b.apply(checked(roomDaylight(12,true)).studio!);
  const input=bulbs([0,1.6,0]),data=roomBounce(input,geometry(b)).subarray(24*SITES);
  const limits=(p:number,axis:number)=>{
    const i=4*p;
    return [0,2].map(o=>((data[i+o]+256*data[i+o+1])>>(5*axis))&31);
  };
  let marked=0;
  for(let z=0;z<W-1;z++)for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++){
    const p=index(x,y,z);
    if(!(data[4*p+1]&128))continue;
    marked++;
    for(let i=0;i<8;i++){
      const q=index(x+(i&1),y+(i>>1&1),z+(i>>2));
      for(let k=0;k<3;k++){
        const corner=i&(1<<k)?index(x+1,y+1,z+1):p;
        expect(limits(q,k)).toEqual(limits(corner,k));
      }
    }
  }
  expect(marked).toBeGreaterThan(300);
  expect(marked).toBeLessThan((W-1)**2*(H-1));
});

it("separates the lower hemisphere and the diffuse return to the window wall",()=>{
  const scene=roomDaylight(100,true);
  const from=(soil:RGB)=>{
    const r=solved(scene,[1,1.7,1],(solids,job)=>{
      job.sun=undefined;
      job.bounce!.sky!.soil=soil;
      for(const s of solids)s.tint=[0,0,0];
    });
    expect(r([2,1.6,-2.8],4)).toEqual([0,0,0]);
    return r([0,3.1,-2],3);
  };
  const red=from([1,0,0]),green=from([0,1,0]);
  expect(red[0]).toBeGreaterThan(.05);
  expect(green[1]).toBeGreaterThan(.05);
  expect(red[1]).toBe(0);
  expect(green[0]).toBe(0);
});

it("exposes the board room by its window while retaining gentle gradients on the returns",()=>{
  for(const minutes of [720,960]){
    const r=roomScene(minutes);
    r.studio.lights=[];
    const field=solved(r,[1.85,1.7,1.85]);
    const near=field([0,.1,-2],2),far=field([2,.1,2],2);
    expect(near[1]).toBeGreaterThan(.45);
    expect(near[1]).toBeGreaterThan(2.5*far[1]);
    expect(far[1]).toBeGreaterThan(.1);
    expect(near[2]/near[0]).toBeLessThan(1.14);
    for(const s of [-1,1])for(const y of [.45,1,1.7,2.5]){
      for(const at of [(v:number):RGB=>[s*v,y,-2.8],(v:number):RGB=>[s*2.8,y,-v]]){
        const face=at(2)[0]===s*2?4:s===1?1:0;
        let old=field(at(1.4),face)[1];
        for(let k=141;k<280;k++){
          const v=field(at(k/100),face)[1];
          expect(v).toBeGreaterThan(.025);
          expect(Math.abs(v-old)).toBeLessThan(.018);
          old=v;
        }
      }
    }
  }
});

it("preserves nearest surface distances for oblique rays through dense fittings",()=>{
  const b=blockout();
  b.apply(checked(fixture("dressed")).studio!);
  const shapes=geometry(b),old=probeTracer(shapes),dense=probeTracer(shapes,true);
  for(let i=0;i<1000;i++){
    const a=i*2.39996;
    const ray=[4.1,1.57,6.4,Math.sin(a),Math.cos(7*a),Math.cos(a),32] as const;
    expect(dense(...ray).t).toBeCloseTo(old(...ray).t,7);
  }
});
