import {expect,it} from "vitest";
import {RippleClock, rippleGrid, rippleOrigin, RippleBed} from "../src/ripples.js";
import {RippleContacts} from "../src/ripple-contacts.js";
import type {Landscape} from "../src/landscape.js";

import * as T from "three";
import {vi} from "vitest";
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";
import {Landscape as Plan} from "../src/landscape.js";
import {studio} from "../src/voxel/studio.js";
import type {Forge} from "../src/forge.js";

vi.hoisted(()=>{vi.stubGlobal("__waterRipples",true);vi.stubGlobal("__waterMirror",true);});

function walk(fps:number, y:number, speed:number, drop=0){
  const clock=new RippleClock(), feet=new RippleContacts(), hits:number[][]=[];
  const level=()=>0;
  function frame(t:number){
    feet.sample("foot",t*60,-1+t*speed,y-drop*t,0,.19,1,35,level);
  }
  frame(0);
  for(let f=1;f<=fps;f++){
    frame(f/fps);
    clock.advance(1/fps,t=>feet.tick(t,(x,z,r,p)=>hits.push([t,x,z,r,p].map(v=>Math.round(v*1e6)))));
  }
  expect(clock.tick).toBe(60);
  return hits;
}
it("strobes the same wading path on fixed ticks",()=>{
  const at30=walk(30,-.4,1.3);
  expect(at30.length).toBeGreaterThan(14);
  expect(walk(72,-.4,1.3)).toEqual(at30);
  expect(walk(120,-.4,1.3)).toEqual(at30);
});
it("quiet on a bridge, overhead, under water and still, one entry on fast descent",()=>{
  expect(walk(72,.02,1)).toEqual([]);
  expect(walk(30,2,1)).toEqual([]);
  expect(walk(30,-2,1)).toEqual([]);
  expect(walk(120,-.4,0)).toEqual([]);
  for(const hz of [30,72,120])expect(walk(hz,1,0,15)).toHaveLength(1);
});
it("follows negative coordinates in whole texels and invalidates history after teleport",()=>{
  for(const g of [rippleGrid(true,8),rippleGrid(true,16),rippleGrid(false,16)]){
    const a=rippleOrigin(g,-.01,-.7);
    const b=rippleOrigin(g,-.01+g.cell*2,-.7-g.cell,a);
    expect([b.dx,b.dz,b.reset]).toEqual([2,-1,false]);
    expect(a.x+24*g.cell).toBe(b.x+(24-b.dx)*g.cell);
    expect(rippleOrigin(g,22,-.7,b).reset).toBe(true);
  }
});
it("sleeps exactly four seconds after the last impulse",()=>{
  const clock=new RippleClock();
  expect(clock.awake).toBe(false);
  clock.wake();
  for(let i=0;i<239;i++)clock.advance(1/60,()=>{});
  expect(clock.awake).toBe(true);
  clock.advance(1/60,()=>{});
  expect(clock.awake).toBe(false);
});
it("keeps channel flow across a page halo and rereads the bank after an edit",()=>{
  const page={x:0,z:0,side:6,halo:1,levels:new Int16Array(36),flow:new Int8Array(72),grade:new Uint8Array(36),rivers:[]};
  page.flow[14]=100;
  const plan={half:500,side:4,channel:()=>page} as unknown as Landscape;
  const coast={side:2,data:new Uint8Array(16).fill(255),texture:{version:1}};
  const bed=new RippleBed(8);
  bed.follow(plan,coast,0,0);
  expect(bed.at(-.4,-.4)?.x).toBeGreaterThan(0);
  expect(bed.at(.4,.4)?.x).toBe(0);
  coast.data.fill(0); coast.texture.version++;
  bed.follow(plan,coast,0,0);
  expect(bed.at(-.4,-.4)).toBeUndefined();
});

function pond(supported=true){
  const group=new T.Group(),water=new Water(group,new Wind()),plan=new Plan(256);
  const scene={...studio(),marks:[{kind:"pond" as const,natural:true,after:0,radius:7400,depth:1600,points:[[-14000,13000,3950] as [number,number,number]]}]};
  plan.compile(scene,[],()=>true);
  water.rebuild(plan,"Lagoon");
  water.coast.update(plan,()=>2300);
  const rainPatch={value:new T.Vector4()},rainMap={value:null};
  const eye=new T.Vector3(-14,5,13),standing={x:-14,z:13,y:3.39,head:1.61};
  const f={blockout:{water,plan,atmosphere:{rain:{uniforms:{rainPatch,rainMap}}}},group,localEye:eye,standing} as unknown as Forge;
  const rendered:number[][]=[];
  const renderer={
    xr:{isPresenting:true,enabled:true},autoClear:true,extensions:{has:()=>supported},
    getRenderTarget:()=>null,getActiveCubeFace:()=>3,getActiveMipmapLevel:()=>2,setRenderTarget:vi.fn(),
    render:(scene:T.Scene)=>{
      expect(renderer.xr.enabled).toBe(false);
      const m=(scene.children[0] as T.Mesh).material as T.ShaderMaterial;
      rendered.push([...m.uniforms.shift.value.toArray(),m.uniforms.count.value,m.uniforms.shower.value.x]);
    },
  };
  const w=water.ripples!;
  const frame=(dt=1/60,motion=true)=>w.frame(f,renderer as unknown as T.WebGLRenderer,dt,motion,[]);
  return {w,renderer,water,frame,standing,eye,rainPatch,rendered,group};
}

it("wades in an actual rebuilt pond, shares one pass and restores the XR target",()=>{
  const {water,w,renderer,frame,standing,eye,rendered,group}=pond();
  frame();
  expect(w.status.draws).toBe(0);
  const before=water.surfaceLevel(-14000,13000);
  standing.x=eye.x=-13.91;
  frame(1/30);
  expect(rendered).toHaveLength(1);
  expect(rendered[0][2]).toBe(1);
  expect(w.uniforms.rippleMap.value?.format).toBe(T.RGFormat);
  expect(w.uniforms.rippleMap.value?.type).toBe(T.HalfFloatType);
  expect(renderer.xr.enabled&&renderer.autoClear).toBe(true);
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null,3,2);
  expect(water.surfaceLevel(-14000,13000)).toBe(before);
  const m=(group.getObjectByName("forge-water") as T.Mesh).material as T.ShaderMaterial;
  expect(m.uniforms.rippleMap).toBe(w.uniforms.rippleMap);
  expect(m.fragmentShader).toContain("slope+=rings.xy;");
  expect(m.fragmentShader).not.toContain("slope+=bankDrops");
  standing.x=eye.x=-13.91+.125;
  frame();
  expect(rendered.at(-1)?.slice(0,2)).toEqual([2,0]);
  water.coast.texture.needsUpdate=true;
  frame();
  expect(w.status.active).toBe(false);
  w.shot(eye,new T.Vector3(0,-2,0));
  frame();
  expect(rendered.at(-1)?.[2]).toBe(1);
  expect(w.status.active).toBe(true);
  standing.x=eye.x=13;
  frame();
  expect(w.status.active).toBe(false);
});
it("uses the film clock and rate, clears on reduced motion and provides painted fallback",()=>{
  for(const ok of [true,false]){
    const {w,rainPatch,frame,rendered}=pond(ok);
    rainPatch.value.set(-14,12,8.25,1.5);
    frame(1/30);
    expect(w.uniforms.rippleRain.value.toArray()).toEqual([8.25,.5]);
    expect(w.status.active).toBe(ok);
    expect(rendered.map(a=>a[3])).toEqual(ok?[.5,.5]:[]);
    frame(1/30,false);
    expect(w.status.active).toBe(false);
    expect(w.status.rain).toBe(0);
  }
});

it("respects a closed lake identified by SeaReach without waking the adjacent sea",()=>{
  const plan=new Plan(256);
  plan.compile({...studio(),sea:3950},[],()=>true);
  const coast={side:2,data:new Uint8Array(16).fill(255),texture:{version:1},reach:{lakes:undefined as {side:number;ids:Uint8Array}|undefined}};
  const bed=new RippleBed(8);
  bed.follow(plan,coast,0,0);
  expect(bed.wet).toBe(false);
  coast.reach.lakes={side:2,ids:Uint8Array.of(1,0,0,0)};
  bed.follow(plan,coast,0,0);
  expect(bed.at(-1,-1)).toBeDefined();
  expect(bed.at(1,1)).toBeUndefined();
});

it("does not turn a hand entry into repeated splashes during a low frame rate",()=>{
  const contacts=new RippleContacts(),hit=vi.fn();
  for(let frame=0;frame<5;frame++){
    contacts.sample("hand",frame*5,0,.29-frame*.16,0,.1,.15,1,()=>0);
    for(let t=frame*5-4;t<=frame*5;t++)contacts.tick(t,hit);
  }
  expect(hit).toHaveBeenCalledTimes(1);
});
