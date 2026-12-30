import {pumpHouse} from "../src/pump.js";
import {LocalReflection} from "../src/local-reflection.js";
import {roomTransmit} from "../src/room-glass.js";
import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {roomPane,roomSkylight,roomFrame} from "../../../trials/forge-room-scene.mjs";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {checked} from "../src/library.js";
import type {Workshop} from "../src/fx.js";
import {roomBoxes,roomBounce} from "../src/room-bounce.js";
import type {RoomWindow} from "../src/room-window.js";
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
  // Its own field, for whoever has the probes off.
  b.coatings.shade.probes.here=false;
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

// Sample the fitted window in room space with the same angular disc.
function through(job:RoomJob,frame:RoomWindow,p:RoomXYZ){
  const {wall,clear,bars}=frame;
  const {centre,cos,sin}=job.interior!;
  const local=([x,y,z]:RoomXYZ)=>[x*cos+z*sin,y,z*cos-x*sin];
  const a=local(job.sun!.axis),d=local([p[0]-centre[0],p[1]-centre[1],p[2]-centre[2]]);
  const side=wall[0]?2:0,depth=2-side;
  const t=(wall[2]*Math.sign(a[depth])-d[depth])/a[depth];
  return [side,1].reduce((light,k,i)=>{
    const x=d[k]+a[k]*t,width=Math.max(.003,.00465*t)*Math.hypot(1,a[k]/a[depth]);
    const gap=Math.min(x-clear[i],clear[i+2]-x,Math.max(bars[i]-x,x-bars[i+2]));
    return light*T.MathUtils.smoothstep(gap,-width,width);
  },1);
}

// Orthographic depth of the fitted texel at the receiver.
function lit(job:RoomJob){
  const {pixels,aperture,window}=new RoomRaster().draw(job);
  const {axis,u,v,centre}=job.sun!,fit=job.fit!;
  return (p:RoomXYZ)=>{
    if(window && through(job,window,p)<.5)return false;
    if(aperture){
      const r=job.interior!,rise=r.centre[1]+r.half[1]-p[1];
      for(const height of [rise,rise+aperture.thickness]){
        const dx=p[0]-r.centre[0]+height*axis[0]/axis[1],dz=p[2]-r.centre[2]+height*axis[2]/axis[1];
        if(Math.abs(dx*r.cos+dz*r.sin-aperture.x)>aperture.w ||
          Math.abs(dz*r.cos-dx*r.sin-aperture.z)>aperture.d)return false;
      }
    }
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
  expect(new RoomRaster().draw(job).aperture).toMatchObject({x:0,z:0,w:.75,d:.75});
  expect(see(p)).toBe(true);
  expect(see([p[0]+1,.1,p[2]])).toBe(false);
  expect(at([0,.1,0])[1]).toBeGreaterThan(.1);
  r.studio.blocks.push({...r.studio.blocks[2],x:-750,z:-750,w:1500,d:1500});
  const closed=input(r);
  expect(new RoomRaster().draw(closed.job).aperture).toBeUndefined();
  expect(lit(closed.job)(p)).toBe(false);
  expect(closed.at([0,.1,0])).toEqual([0,0,0]);
});

it("measures an offset opening in a rotated ceiling and retains irregular slabs in the map",()=>{
  const r=roomSkylight();
  for(const b of r.studio.blocks)Object.assign(b,{frame:{angle:3500,x:0,z:0}});
  const [, ,left,right,near,far]=r.studio.blocks;
  left.w+=300;right.x+=300;right.w-=300;
  near.x+=300;far.x+=300;
  const raster=new RoomRaster();
  const {job}=input(r);
  expect(raster.draw(job).aperture).toMatchObject({x:expect.closeTo(.3),z:0,w:.75,d:.75});
  r.studio.blocks.push({...near,z:-750,w:300,d:300});
  expect(raster.draw(input(r).job).aperture).toBeUndefined();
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

it("fits the pane, exterior casing and two crossbars to the projected floor",()=>{
  const {job}=input(roomPane());
  const raster=new RoomRaster(),frame=raster.draw(job).window!;
  const [x,y,z]=job.sun!.axis;
  const see=lit(job);
  expect(frame.wall).toEqual([0,-1,expect.closeTo(2.8),expect.closeTo(3)]);
  expect(raster.draw({...job,boxes:undefined}).window).toEqual(frame);
  // From the actual outer edge of the lintel, both faces of the
  // horizontal bar and the inside edge of the sill.
  for(const [height,depth,direction] of [[2.55,3.08,-1],[1.966,2.96,1],[1.92,3.015,-1],[.8,2.8,1]]){
    const t=(height-.1)/y;
    for(let i=-10;i<=10;i++){
      if(Math.abs(i)<2)continue; // Outside the vertical bar’s penumbra.
      const p:RoomXYZ=[i*.108-t*x,.1,-depth-t*z];
      const sample=(mm:number):RoomXYZ=>[p[0],p[1],p[2]+mm*.001*direction];
      expect(through(job,frame,p)).toBeCloseTo(.5,3);
      expect(through(job,frame,sample(-3))).toBeLessThan(.5);
      expect(through(job,frame,sample(3))).toBeGreaterThan(.5);
      expect(see(sample(-12))).toBe(false);
      expect(see(sample(12))).toBe(true);
    }
  }
});

it("turns the window with the room and retains a nonrectangular wall in the atlas",()=>{
  const r=roomFrame();
  for(const b of r.studio.blocks)Object.assign(b,{frame:{angle:3500,x:0,z:0}});
  const {job}=input(r);
  const raster=new RoomRaster();
  expect(raster.draw(job).window?.wall.slice(0,2)).toEqual([0,-1]);
  const boxes=job.boxes!.slice();
  const i=boxes.findIndex((v,i)=>i%8===3 && Math.abs(v-1.35)<.0001);
  expect(i).toBeGreaterThan(0);
  boxes[i]-=.1;
  expect(raster.draw({...job,boxes}).window).toBeUndefined();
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
  expect(Math.max(...b)-Math.min(...b)).toBeLessThan(.035);
  expect(Math.min(...b)).toBeGreaterThan(Math.min(...a)*.5);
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

function roomClock(){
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
  return {jobs,advance:(ms:number)=>{now+=ms;}};
}

it("refreshes the moving shutter first and settles its field at rest",()=>{
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial());
  const studio=checked(roomFrame(true)).studio!;
  b.apply(studio);
  const gate=new T.Mesh();
  gate.position.set(0,1.675,-2.83);gate.scale.set(2.76,1.82,.1);
  const fx={fixtures:new Map([[0,gate]]),list:studio.effects} as unknown as Workshop;
  const {jobs,advance}=roomClock();
  const r=b.coatings.shade.rooms;
  // Its own field, for whoever has the probes off.
  b.coatings.shade.probes.here=false;
  const frame=()=>{
    for(let i=0;i<12;i++)r.render(b,fx,new T.Vector3(1,1.7,1),model);
    return r.preview(b);
  };
  r.preview(b,true);
  expect(frame()).toBe(false);
  advance(500);
  expect(frame()).toBe(true);
  const old=r.uniforms.fgRoomFlux.value!.image.data;
  for(let i=1;i<=3;i++){
    gate.position.x=.95*i;
    advance(85);
    expect(frame()).toBe(false);
    expect(jobs.at(-1)?.gates[0]).toBe(gate.position.x);
    expect(jobs.at(-1)?.bounce).toBeUndefined();
    expect(r.uniforms.fgRoomFlux.value!.image.data).toBe(old);
  }
  advance(150);
  expect(frame()).toBe(true);
  expect(jobs.at(-1)?.bounce).toBeDefined();
  expect(r.uniforms.fgRoomFlux.value!.image.data).not.toBe(old);
  expect(jobs).toHaveLength(5);
  // A driven panel may also run continuously. The reflection has time
  // to complete and the indirect field still refreshes periodically.
  const settled=r.reflectionJob;
  for(let i=1;i<=30;i++){
    gate.position.x=1+Math.sin(i);
    advance(85);
    if(i===30)expect(frame()).toBe(true);
    else {
      const ready=frame();
      if(i>=10)expect(ready).toBe(true);
      expect(r.reflectionJob).toBe(settled);
    }
  }
  expect(r.reflectionJob).not.toBe(settled);
  // A frame can take longer than the pose debounce. Accept the
  // outstanding sample before deciding whether motion has stopped.
  const final=r.reflectionJob;
  for(let i=0;i<8;i++){
    gate.position.x=1+Math.cos(i);
    advance(167);
    r.render(b,fx,new T.Vector3(1,1.7,1),model);
  }
  expect(r.ready).toBe(true);
  expect(r.reflectionJob).toBe(final);
  r.preview(b,false);
});

it("interpolates beneath and above a narrow frame while it casts a solar shadow",()=>{
  const frame=roomFrame(true);
  frame.studio.atmosphere.minutes=960;
  for(const r of [frame,roomPane()]){
    const fixture=new T.Mesh();
    const site=r.studio.effects[0];
    fixture.scale.set(site.w,site.h,site.d).multiplyScalar(.001);
    fixture.position.set(r===frame?2850:site.x,site.y,site.z).multiplyScalar(.001);
    const {at}=input(r,new Map([[0,fixture]]));
    for(const [y,z,face] of [[.38,-2.8,4],[2.8,-2.8,4],[.1,-2.74,2]]){
      const row=Array.from({length:61},(_,i)=>at([(i-30)*.005,y,z],face)[1]);
      expect(Math.min(...row)).toBeGreaterThan(.045);
      for(let i=1;i<row.length;i++)expect(Math.abs(row[i]-row[i-1])).toBeLessThan(.01);
    }
  }
});

it("keeps full dye on direct rays and one third of the dye on diffuse rays",()=>{
  const g={planes:[0,0,0,1,0,1,1],scale:2,seed:3,lead:.03,strength:1,tint:[1,1,1] as RoomXYZ};
  const direct:RoomXYZ=[1,1,1],diffuse:RoomXYZ=[1,1,1];
  roomTransmit(g,direct,.25,0,1,0,0,-1,2);
  roomTransmit(g,diffuse,.25,0,1,0,0,-1,2,true);
  expect(Math.max(...direct)-Math.min(...direct)).toBeGreaterThan(.25);
  for(let k=0;k<3;k++)expect(1-diffuse[k]).toBeCloseTo((1-direct[k])/3,6);
});

it("presents all three Pump House panes and a complete reflection during sustained motion",()=>{
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial());
  const studio=pumpHouse(true).studio!;
  b.apply(studio);
  const fixtures=new Map<number,T.Mesh>();
  const list=studio.effects!;
  for(const [i,site] of list.entries()){
    const m=new T.Mesh();
    m.position.set(site.x,site.y,site.z).multiplyScalar(.001);
    m.scale.set(site.w,site.h,site.d).multiplyScalar(.001);
    m.rotation.y=site.yaw*Math.PI/180;
    fixtures.set(i,m);
  }
  const fx={fixtures,list} as unknown as Workshop;
  const {advance}=roomClock();
  const probe=b.coatings.reflection=new LocalReflection(),r=b.coatings.shade.rooms;
  b.coatings.shade.probes.here=false;
  const renderer={getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    xr:{enabled:false},shadowMap:{enabled:false},setRenderTarget(){},clear(){},render(){}};
  const crate=fixtures.get(list.findIndex(s=>s.kind==="Crate" && s.buoyancy===165))!;
  const eye=new T.Vector3(0,5.7,-4.5);
  r.preview(b,true,true);
  for(let i=0;i<50 && !r.preview(b);i++){
    advance(167);
    crate.position.y=4.2+.1*Math.sin(i*.167);
    r.render(b,fx,eye,model);
    probe.room(renderer as unknown as T.WebGLRenderer,model,b,.05,()=>b.captureObjects());
  }
  expect(r.preview(b)).toBe(true);
  expect(probe.uniforms.roomAuto.value).toBe(true);
  expect(r.uniforms.fgPaneCount.value).toBe(3);
  r.preview(b,false);
  expect(r.uniforms.fgPaneCount.value).toBe(0);
});

it("measures slow prop travel and rotation from the submitted pose",()=>{
  const model=new T.Group(),b=new Blockout(new T.Scene(),model,groundMaterial());
  b.apply(checked(roomFrame()).studio!);
  const crate=new T.Mesh();
  crate.position.set(0,.6,0);
  crate.scale.set(1,1,1);
  const fx={fixtures:new Map([[0,crate]]),list:[site("Crate")]} as unknown as Workshop;
  const {jobs,advance}=roomClock(),r=b.coatings.shade.rooms;
  b.coatings.shade.probes.here=false;
  r.preview(b,true);
  const tick=()=>{
    advance(100);
    for(let i=0;i<10;i++)r.render(b,fx,new T.Vector3(1,1.7,1),model);
  };
  tick();
  for(let i=0;i<18;i++){crate.position.x+=.0001;tick();}
  expect(jobs).toHaveLength(1);
  crate.position.x+=.0003;
  tick();
  expect(jobs.at(-1)?.gates[0]).toBe(crate.position.x);
  crate.rotation.y=.004;
  tick();
  expect(jobs.at(-1)?.gates[7]).toBeCloseTo(Math.sin(.004),6);
  r.preview(b,false);
});
