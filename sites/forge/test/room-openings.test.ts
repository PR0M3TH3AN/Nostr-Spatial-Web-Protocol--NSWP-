import {roomTransmit} from "../src/room-glass.js";
import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {roomPane,roomSkylight,roomFrame} from "../../../trials/forge-room-scene.mjs";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {checked} from "../src/library.js";
import type {Workshop} from "../src/fx.js";
import {roomBoxes,roomBounce} from "../src/room-bounce.js";
import {RoomRaster} from "../src/room-raster.js";
import {roomDot,roomNear,roomWide,type RoomJob,type RoomXYZ} from "../src/room-depth.js";
import {sampleRoom} from "./room-sample.js";
import {PlacedModels} from "../src/studio-instances.js";
import {Motion,lift} from "../src/timeline.js";
import {putModel} from "../src/studio-assets.js";
import {site} from "../src/fx-data.js";

afterEach(()=>vi.unstubAllGlobals());

function input(recipe:ReturnType<typeof roomFrame>, fixtures=new Map<number,T.Mesh>(),models?:PlacedModels){
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial());
  const s=checked(recipe).studio!;
  b.apply(s);
  const fx={fixtures,list:s.effects??[],models} as unknown as Workshop;
  const rooms=b.coatings.shade.rooms;
  let job:RoomJob|undefined;
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  vi.stubGlobal("Worker",class{
    postMessage(data:RoomJob){job=data;}
    terminate(){}
  });
  rooms.preview(b,true);
  for(let i=0;!job && i<32;i++)rooms.render(b,fx,new T.Vector3(1,1.7,1),model);
  if(!job?.boxes || !job.bounce || !job.fit)throw Error("No room projection");
  const shapes=roomBoxes(job.boxes,job.colors),centre=job.bounce.centre;
  const field=roomBounce(job,shapes);
  rooms.preview(b,false);
  return {job,at:(p:RoomXYZ,n=2)=>sampleRoom(field,centre,p,n)};
}

// Orthographic depth of the fitted texel at the receiver.
function lit(job:RoomJob){
  const {pixels}=new RoomRaster().draw(job);
  const {axis,u,v,centre}=job.sun!,fit=job.fit!;
  return (p:RoomXYZ)=>{
    const x=Math.floor(((roomDot(p,u)-fit.u)/fit.width+.5)*roomNear);
    const y=Math.floor(((roomDot(p,v)-fit.v)/fit.height+.5)*roomNear);
    const i=4*(roomWide**2+y*roomNear+x);
    return (pixels[i]*256+pixels[i+1])/512>=64+centre[2]-roomDot(p,axis)-.035;
  };
}

it("admits a beam through a roof panel opening and illuminates probes beneath it",()=>{
  const r=roomSkylight(),{job,at}=input(r),see=lit(job);
  const [x,y,z]=job.sun!.axis;
  const p:RoomXYZ=[-3*x/y,.1,-3*z/y];
  expect(see(p)).toBe(true);
  expect(see([p[0]+1,.1,p[2]])).toBe(false);
  expect(at([0,.1,0])[1]).toBeGreaterThan(.1);
  r.studio.blocks.push({...r.studio.blocks[2],x:-750,z:-750,w:1500,d:1500});
  const closed=input(r);
  expect(lit(closed.job)(p)).toBe(false);
  expect(closed.at([0,.1,0])).toEqual([0,0,0]);
});

it("casts a moving frame shadow and follows the actual shutter pose",()=>{
  const r=roomFrame(true);
  const shutter=new T.Mesh();
  shutter.position.set(0,1.675,-2.83);
  shutter.scale.set(2.76,1.82,.1);
  const fixtures=new Map([[0,shutter]]);
  const motion=new Motion({...site("Gate"),track:{...lift,dx:2850,dy:0}},shutter.position,shutter.rotation);
  const closed=input(r,fixtures);
  expect(closed.at([0,.1,-2])).toEqual([0,0,0]);
  motion.update(3,true);
  const open=input(r,fixtures);
  const [x,y,z]=open.job.sun!.axis;
  const t=(1.45-.1)/y;
  const p:RoomXYZ=[-t*x,.1,-2.995-t*z];
  const side:RoomXYZ=[p[0]+.38,.1,p[2]];
  expect(lit(open.job)(p)).toBe(false);
  expect(lit(open.job)(side)).toBe(true);
  expect(lit(closed.job)(side)).toBe(false);
  expect(open.at([0,.1,-2])[1]).toBeGreaterThan(.1);
});

it("uses the scaled animated Studio placement as a shadow caster",()=>{
  const models=new PlacedModels(new T.Group());
  const asset=putModel(undefined,{version:1,next:2,parts:[{id:1,shape:"Box",finish:"Iron",name:"Cabinet",
    x:0,y:200,z:0,width:500,height:400,depth:300,yaw:0}]},
    {x:500,y:100,z:900,scale:200,yaw:90,track:{...lift,dx:1500,dy:0}});
  models.apply(asset,()=>.1);
  const r=roomSkylight(),a=input(r,new Map(),models);
  expect(a.job.gates.slice(0,3)).toEqual([.5,expect.closeTo(.5),.9]);
  expect(a.job.gates[3]).toBeCloseTo(.5);
  expect(a.job.gates[7]).toBeCloseTo(1);
  const p:RoomXYZ=[.55,.1,1];
  expect(lit(a.job)(p)).toBe(false);
  models.animate(3,true,()=>true);
  const b=input(r,new Map(),models);
  expect(b.job.gates[0]).toBeCloseTo(2);
  expect(lit(b.job)(p)).toBe(true);
});

it("transmits the pane's cells along finite rays and colors the diffuse return",()=>{
  const mesh=new T.Mesh();
  mesh.position.set(0,1.675,-2.89);
  mesh.scale.set(2.7,1.75,.1);
  const fixtures=new Map([[0,mesh]]);
  const clear=input(roomPane("Clear"),fixtures),stained=input(roomPane(),fixtures);
  expect(clear.job.glass).toBeUndefined();
  const g=stained.job.glass!;
  const incident=(x:number,y:number,limit=4)=>{
    const rgb:RoomXYZ=[1,1,1];
    roomTransmit(g,rgb,x,y,0,0,0,-1,limit);
    return rgb;
  };
  expect(incident(0,1.675,2)).toEqual([1,1,1]);
  expect(incident(2,1.675)).toEqual([1,1,1]);
  expect(Math.max(...incident(0,1.675))).toBeLessThan(.03);
  const colors=new Set<string>();
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const rgb=incident((i/8-.5)*2.7,.8+(j+.5)/8*1.75);
    if(Math.max(...rgb)>.4)colors.add(rgb.join(","));
  }
  expect(colors.size).toBe(4);
  const a=clear.at([0,.1,-2]),b=stained.at([0,.1,-2]);
  expect(Math.max(...b)).toBeGreaterThan(.05);
  expect(Math.max(...b)).toBeLessThan(Math.max(...a)*.75);
  expect(Math.max(...b)-Math.min(...b)).toBeGreaterThan(.015);
  mesh.rotation.y=Math.PI/2;
  const turned=input(roomPane(),fixtures).job.glass!;
  const rgb:RoomXYZ=[1,1,1];
  roomTransmit(turned,rgb,-2,1.675,-2.89,1,0,0,3);
  expect(Math.max(...rgb)).toBeLessThan(.03);
});

it("places a capture in free space beside a tall furnishing",()=>{
  const job:RoomJob={room:2,host:0,interior:{centre:[0,1.5,0],half:[3,1.5,3],cos:0,sin:1},
    gates:[0,1.5,0,.44,1,.44,1,0],lamps:[]};
  const r=new RoomRaster();
  expect(r.draw(job).captureAt).toEqual([0,1.5,expect.closeTo(1.2)]);
  expect(r.draw({...job,gates:[]}).captureAt).toEqual([0,1.5,0]);
});

it("tracks the nearest compact furniture as two placements trade places",()=>{
  const r=new RoomRaster();
  const job:RoomJob={room:1,focus:0,boxes:new Float32Array([0,1,3,.4,.5,.4,1,0]),
    gates:[0,1,1.5,.3,.3,.3,1,0],lamps:[[0,1,0,7]]};
  const a=r.draw(job);
  expect(a.compact[2]).toBe(1.5);
  const b=r.draw({...job,boxes:undefined,gates:[0,1,4,.3,.3,.3,1,0]});
  expect(b.compact[2]).toBe(3);
  const again=r.draw({...job,boxes:undefined});
  expect(again.compact[2]).toBe(1.5);
  expect(Buffer.compare(a.pixels,again.pixels)).toBe(0);
});

it("refreshes the moving shutter first and settles its field at rest",()=>{
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial());
  const studio=checked(roomFrame(true)).studio!;
  b.apply(studio);
  const gate=new T.Mesh();
  gate.position.set(0,1.675,-2.83);gate.scale.set(2.76,1.82,.1);
  const fx={fixtures:new Map([[0,gate]]),list:studio.effects} as unknown as Workshop;
  let now=100;
  const jobs:RoomJob[]=[];
  vi.stubGlobal("performance",{now:()=>now});
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  vi.stubGlobal("Worker",class{
    onmessage!:(e:unknown)=>void;
    postMessage(job:RoomJob){
      jobs.push(job);
      this.onmessage({data:{room:job.room,pixels:new Uint8Array(384*640*4),
        bounce:job.bounce && new Uint8Array(28*12*12*6)}});
    }
    terminate(){}
  });
  const r=b.coatings.shade.rooms;
  const frame=()=>{
    for(let i=0;i<12;i++)r.render(b,fx,new T.Vector3(1,1.7,1),model);
    return r.preview(b);
  };
  r.preview(b,true);
  expect(frame()).toBe(true);
  const old=r.uniforms.fgRoomFlux.value!.image.data;
  for(let i=1;i<=3;i++){
    gate.position.x=.95*i;
    now+=85;
    expect(frame()).toBe(false);
    expect(jobs.at(-1)?.gates[0]).toBe(gate.position.x);
    expect(jobs.at(-1)?.bounce).toBeUndefined();
    expect(r.uniforms.fgRoomFlux.value!.image.data).toBe(old);
  }
  now+=150;
  expect(frame()).toBe(true);
  expect(jobs.at(-1)?.bounce).toBeDefined();
  expect(r.uniforms.fgRoomFlux.value!.image.data).not.toBe(old);
  expect(jobs).toHaveLength(5);
  r.preview(b,false);
});
