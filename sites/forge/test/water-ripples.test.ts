import {expect,it} from "vitest";
import {RippleClock, rippleGrid, rippleOrigin, RippleBed} from "../src/ripples.js";
import {RippleContacts} from "../src/ripple-contacts.js";
import type {Landscape} from "../src/landscape.js";

import * as T from "three";
import {vi} from "vitest";
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";
import {Landscape as Plan} from "../src/landscape.js";
import {layout,studio} from "../src/voxel/studio.js";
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
it("wading throws a whole ring every step, which stands out from the wake",()=>{
  const rings=walk(72,-.4,1.3).filter(([,,,,p])=>p>30000).map(([,x])=>x/1e6);
  expect(rings.length).toBeGreaterThanOrEqual(3);
  rings.slice(1).forEach((x,i)=>{
    expect(x-rings[i]).toBeGreaterThan(.26);expect(x-rings[i]).toBeLessThan(.31);
  });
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
  const coast={side:2,data:new Uint8Array(16).fill(255),revision:1,closed:()=>false};
  const bed=new RippleBed(8);
  bed.follow(plan,coast,0,0);
  expect(bed.at(-.4,-.4)?.x).toBeGreaterThan(0);
  expect(bed.at(.4,.4)?.x).toBe(0);
  coast.data.fill(0); coast.revision++;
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
  const f={blockout:{water,plan,atmosphere:{rain:{uniforms:{rainPatch,rainMap}}}},fx:{splash:vi.fn()},group,localEye:eye,standing} as unknown as Forge;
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
  return {f,plan,scene,w,renderer,water,frame,standing,eye,rainPatch,rainMap,rendered,group};
}

it("wades in an actual rebuilt pond, shares one pass and restores the XR target",()=>{
  const {water,w,renderer,frame,standing,eye,rendered,group}=pond();
  frame();
  expect(w.status.draws).toBe(0);
  const before=water.surfaceLevel(-14000,13000);
  standing.x=eye.x=-13.91;
  frame(1/30);
  expect(rendered).toHaveLength(1);
  // Water heaped up ahead of the legs, and a hollow behind.
  expect(rendered[0][2]).toBe(2);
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
  // A brush elsewhere touches the shore map. The wave here goes on.
  water.coast.texture.needsUpdate=true;
  frame();
  expect(w.status.active).toBe(true);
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

it("does not turn a hand entry into repeated splashes during a low frame rate",()=>{
  const contacts=new RippleContacts(),hit=vi.fn();
  for(let frame=0;frame<5;frame++){
    contacts.sample("hand",frame*5,0,.29-frame*.16,0,.1,.15,1,()=>0);
    for(let t=frame*5-4;t<=frame*5;t++)contacts.tick(t,hit);
  }
  expect(hit).toHaveBeenCalledTimes(1);
});

type Bed={at(x:number,z:number):{x:number;z:number}|undefined;data:Uint8Array;area:T.Vector3;texture:T.DataTexture};
const patchOf=(w:unknown)=>(w as {patch?:{read:T.WebGLRenderTarget;write:T.WebGLRenderTarget;bed:Bed}}).patch!;
const flood=()=>2300;

it.each(["wall","floor"] as const)("a solid %s through the surface stops waves until it is taken away",type=>{
  const {f,plan,water,w,frame,scene}=pond();
  const built=layout({...scene,blocks:[{type,x:-14750,z:4000,y:type==="wall"?2300:3850,w:1500,d:18000,h:type==="wall"?2200:200,thickness:200,finish:"orange"}]});
  frame();
  expect(patchOf(w).bed.at(-14,13)).toBeDefined();
  f.blockout.state=built;
  frame();
  const {bed}=patchOf(w);
  expect(bed.at(-16,13)).toBeDefined();
  expect(bed.at(-12,13)).toBeDefined();
  expect(bed.at(-14,13)).toBeUndefined();
  // Undo.
  f.blockout.state=layout(scene);
  frame();
  expect(bed.at(-14,13)).toBeDefined();
  expect(water.surfaceLevel(-14000,13000)).toBe(3950);
  expect(plan.wet).toBe(true);
});
it("a thin turned wall has no gaps",()=>{
  const {f,w,frame,scene}=pond();
  f.blockout.state=layout({...scene,blocks:[{type:"wall",x:-14050,z:5000,y:2300,w:100,d:16000,h:2200,thickness:100,finish:"orange",frame:{angle:2700,x:-14000,z:13000}}]});
  frame();
  const {bed}=patchOf(w);
  // Follow the water from one side. It must not come out on the other.
  const seen=new Set<string>(),todo=[[-17.125,13.125]];
  while(todo.length){
    const [x,z]=todo.pop()!,key=x+","+z;
    if(seen.has(key)||!bed.at(x,z)||Math.hypot(x+14,z-13)>4)continue;
    seen.add(key);
    todo.push([x+.25,z],[x-.25,z],[x,z+.25],[x,z-.25]);
  }
  expect(seen.size).toBeGreaterThan(50);
  expect(bed.at(-10.875,13.125)).toBeDefined();
  expect(seen.has("-10.875,13.125")).toBe(false);
});
it("a doorway and the space below a high bridge stay open",()=>{
  const {f,w,frame,scene}=pond();
  f.blockout.state=layout({...scene,blocks:[
    {type:"room",x:-16000,z:11000,y:2300,w:4000,d:4000,h:2800,thickness:200,finish:"orange"},
    {type:"floor",x:-14750,z:4000,y:5300,w:1500,d:18000,h:200,thickness:200,finish:"orange"}]});
  frame();
  const {bed}=patchOf(w);
  expect(bed.at(-14,13)).toBeDefined();
  expect(bed.at(-14,14.875)).toBeDefined();
  expect(bed.at(-15.5,14.875)).toBeUndefined();
  expect(bed.at(-14,11.125)).toBeUndefined();
  expect(bed.at(-14,16)).toBeDefined();
});
it("a current ends at a step in the water, and runs on down a slope",()=>{
  const levels=new Int16Array(1024),flow=new Int8Array(2048).fill(70);
  const page={x:0,z:0,side:32,halo:0,levels,flow,grade:new Uint8Array(1024),rivers:[]};
  const plan={half:4000,side:32,channel:()=>page} as unknown as Landscape;
  const coast={side:2,data:new Uint8Array(16).fill(255),revision:1,closed:()=>false};
  const run=(level:(x:number)=>number)=>{
    for(let k=0;k<1024;k++)levels[k]=level(k%32);
    const bed=new RippleBed(8);
    bed.follow(plan,coast,0,0);
    return [-1.1,-.1,.1,1.1].map(x=>bed.at(x,.1)!.x>0);
  };
  expect(run(x=>x<16?3950:6510)).toEqual([true,false,false,true]);
  expect(run(x=>6000-190*x)).toEqual([true,true,true,true]);
});

it.each([[false,"sea"],[false,"lake"],[true,"sea"],[true,"lake"]] as const)("with surf %s, the %s at the sea's level knows whether it is closed in",(surf,place)=>{
  const {f,water,plan,frame,w,scene,eye}=pond();
  f.standing=null;
  plan.compile({...scene,sea:3950},[],()=>true);
  if(surf)water.configure({waterFX:{surf:55} as never});
  water.rebuild(plan,"Lagoon",undefined,3950);
  water.coast.update(plan,(x,z)=>(x>20000||Math.hypot(x+14000,z-13000)<6900)?2300:5800,water.shoreFX);
  water.settle();
  const x=place==="lake"?-14:26;
  expect(Math.abs(water.waterLevel(x*1000,13000)-3950)).toBe(0);
  eye.set(x,5,13);
  frame();
  w.stir(x,13);
  frame();
  expect(w.status.active).toBe(place==="lake");
});

it("a far pond edit leaves the wave here alone, another world does not",()=>{
  const {f,water,plan,scene,frame,w}=pond();
  f.gameSession=1;
  frame();
  w.stir(-14,13);
  frame();
  expect(w.status.active).toBe(true);
  const data=patchOf(w).bed.data.slice(),{tick}=w.status;
  plan.compile({...scene,marks:[...scene.marks,{...scene.marks[0],points:[[16000,-16000,3950]]}]},[],()=>true);
  water.rebuild(plan,"Lagoon");
  water.coast.update(plan,flood);
  frame();
  expect(Buffer.from(data).equals(patchOf(w).bed.data)).toBe(true);
  expect(w.status.active).toBe(true);
  expect(w.status.tick).toBe(tick+1);
  // Ground raised under half of it: that part dries, the rest goes on.
  water.coast.update(plan,x=>x<-14000?5000:2300);
  frame();
  expect(patchOf(w).bed.at(-16,13)).toBeUndefined();
  expect(patchOf(w).bed.at(-12,13)).toBeDefined();
  expect(w.status.active).toBe(true);
  f.gameSession++;
  frame();
  expect(w.status.active).toBe(false);
});

it("gives the painted rings the same roof as the simulated drops",()=>{
  for(const ok of [true,false]){
    const {w,water,rainPatch,rainMap,frame}=pond(ok);
    rainPatch.value.set(-14,12,8.25,2);
    frame();
    expect(w.uniforms.rippleCover.value.toArray()).toEqual([-14,12,0]);
    const roof=new T.Texture();
    (rainMap as {value:T.Texture|null}).value=roof;
    frame();
    expect(w.uniforms.rippleRoof.value).toBe(roof);
    expect(w.uniforms.rippleCover.value.toArray()).toEqual([-14,12,1]);
    expect((water as unknown as {base:T.ShaderMaterial}).base.uniforms.rippleRoof).toBe(w.uniforms.rippleRoof);
  }
});

it("swaying about a boundary reads nothing again, and a walk reads the same bed as an arrival",()=>{
  const {f,w,frame,eye,scene}=pond();
  f.standing=null;
  f.blockout.state=layout({...scene,blocks:[{type:"wall",x:-13100,z:4000,y:2300,w:200,d:18000,h:2200,thickness:200,finish:"orange"}]});
  eye.x=-13.5;
  frame();
  const {bed}=patchOf(w),{version}=bed.texture;
  for(let i=0;i<200;i++){eye.x=-13.5+(i%2?.001:-.001);frame();}
  for(let i=0;i<200;i++){eye.x=-13.5+(i%2?.2:-.2);frame();}
  expect(bed.texture.version).toBe(version);
  for(let i=0;i<40;i++){eye.x-=.1;eye.z+=.05;frame();}
  expect(bed.texture.version-version).toBeLessThan(9);
  const walked=bed.data.slice();
  w.invalidate();
  frame();
  expect(Buffer.from(walked).equals(bed.data)).toBe(true);
});

it("a hand held still in the water lets it go to sleep",()=>{
  for(const y of [3.9,3.95]){
    const {f,w,frame}=pond();
    f.standing=null;
    frame();
    for(let i=0;i<720;i++){
      const off=i%2?.0006:-.0006;
      w.body("hand",-14+off,y+off,13,.11,.15,1);
      frame();
    }
    expect(w.status.active).toBe(false);
    expect(w.status.pulses).toBeLessThan(2);
    // And answers as soon as it is moved.
    for(let i=1;i<=12;i++){w.body("hand",-14+i*.005,y,13,.11,.15,1);frame();}
    expect(w.status.active).toBe(true);
  }
});

it("no wave is higher than its water allows, and only a real touch splashes and buzzes",()=>{
  const highest=(ground:number)=>{
    const {f,scene,w,frame}=pond(),most=[0];void scene;
    Object.assign(f.blockout,{soil:()=>ground});f.standing=null;
    const step=(w as unknown as {scene:T.Scene}).scene.children[0] as T.Mesh,u=(step.material as T.ShaderMaterial).uniforms;
    const draw=vi.spyOn(w as never,"draw" as never).mockImplementation((()=>{for(let i=0;i<u.count.value;i++)most.push(Math.abs(u.hits.value[i].w));u.count.value=0;}) as never);
    frame();
    const pulse=vi.fn(),hand={gamepad:{hapticActuators:[{pulse}]}};
    const local=(w as unknown as {local:Set<unknown>}).local,clear=local.clear.bind(local);
    local.clear=()=>{clear();local.add(hand);};
    for(let i=0;i<=12;i++){w.body(hand,-14,3.99-.05*i,13,.11,.15,1);frame();}
    draw.mockRestore();
    return {most:Math.max(...most),pulse,splash:f.fx.splash as unknown as ReturnType<typeof vi.fn>};
  };
  const pool=highest(2350),puddle=highest(3930);
  expect(pool.most).toBeCloseTo(.11,2);
  expect(pool.pulse).toHaveBeenCalled();expect(pool.splash).toHaveBeenCalled();
  expect(puddle.most).toBeGreaterThan(0);expect(puddle.most).toBeLessThan(.0075);
  expect(pool.pulse.mock.calls[0][0]).toBeGreaterThan(puddle.pulse.mock.calls[0]?.[0]??0);
});

it("motion off keeps the pictures for a short pause and lets them go when the world changes",()=>{
  const {f,water,frame,w}=pond();
  frame();
  w.stir(-14,13);
  frame();
  const patch=patchOf(w),freed=vi.fn();
  for(const item of [patch.read,patch.write,patch.bed.texture])item.addEventListener("dispose",freed);
  frame(1/60,false);
  frame(1/60,false);
  expect(freed).not.toHaveBeenCalled();
  const next=new Plan(256);
  next.compile({...studio(),marks:[{kind:"pond",radius:5000,depth:500,points:[[9000,0,2000]]}]},[],()=>true);
  f.blockout.plan=next;
  water.rebuild(next,"Lagoon");
  water.coast.update(next,()=>0);
  frame(1/60,false);
  expect(freed).toHaveBeenCalledTimes(3);
  expect(patchOf(w)).toBeUndefined();
});
it("ten steps keep the wave, a quiet pond stops drawing and dry land frees the pictures",()=>{
  const {w,frame,water,standing,eye,f}=pond();
  frame();
  w.stir(-14,13);
  frame();
  for(let i=0;i<10;i++){
    eye.x=standing.x+=.0625;
    frame();
    expect(w.status.active).toBe(true);
  }
  for(let i=0;i<250;i++)frame();
  const {draws}=w.status;
  for(let i=0;i<90;i++)frame();
  expect([w.status.draws,w.status.active]).toEqual([draws,false]);
  const patch=patchOf(w),freed=vi.fn();
  for(const item of [patch.read,patch.write,patch.bed.texture])item.addEventListener("dispose",freed);
  water.rebuild(undefined,"Lagoon");
  f.blockout.plan=undefined;
  frame();
  expect(freed).toHaveBeenCalledTimes(3);
});
