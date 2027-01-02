import {afterAll, beforeAll, expect, it, vi} from "vitest";
import * as T from "three";
import type {Decal} from "../src/decal-data.js";
import type {Blockout} from "../src/blockout.js";

beforeAll(()=>{
  vi.stubGlobal("__waterMirror",true);
  vi.stubGlobal("__x10Try",true);
  vi.stubGlobal("location",{pathname:"/x10/",search:"?quality=lean"});
});
afterAll(()=>{vi.unstubAllGlobals();vi.resetModules();});

it("reduces both eyes only after stable, small, rough coverage and restores at once",async()=>{
  const {MirrorDensity}=await import("../src/mirror-atlas.js");
  for(const mode of [0,1,2]){
    const d=new MirrorDensity(),bank={};
    const normal=[.38,.32,.27][mode],small=[.38,.29,.19][mode];
    for(let i=0;i<44;i++)expect(d.choose(bank,mode,.2,.5)).toBe(normal);
    expect(d.choose(bank,mode,.2,.5)).toBe(small);
    expect(d.choose(bank,mode,.5,.5)).toBe(small);
    expect(d.choose(bank,mode,.6,.5)).toBe(normal);
    for(let i=0;i<60;i++)expect(d.choose(bank,mode,.2,.15)).toBe(normal);
    for(let i=0;i<60;i++)d.choose(bank,mode,.25,.6);
    expect(d.choose({},mode,.25,.6)).toBe(normal);
  }
  const {waterMirrorPars}=await import("../src/mirror-light.js");
  expect(waterMirrorPars).toContain("if(broad)");
  expect(waterMirrorPars).toContain("if(span>.55)");
});

it("keeps the stereo seam, distinct projections and fresh moving reflections",async()=>{
  const {surroundInputs}=await import("../src/mirror-light.js");
  const {PlaneMirror}=await import("../src/mirror-plane.js");
  const u=surroundInputs(),mirror=new PlaneMirror(u),scene=new T.Scene(),model=new T.Group();
  scene.add(model);
  const bank={x:0,z:-5,y:.09,radius:20,surface:{x:0,z:-5,id:4,radius:20,river:false}};
  const view=new T.ArrayCamera([-.032,.032].map(x=>{
    const c=new T.PerspectiveCamera(90,1680/1760,.05,300);
    c.position.set(x,1.6,0);c.updateMatrixWorld();return c;
  }));
  const renderer={xr:{isPresenting:true,getCamera:()=>view},getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760)} as T.WebGLRenderer;
  const plane=vi.fn(()=>({calls:1,triangles:6}));
  for(let i=0;i<3;i++){
    mirror.clear();
    mirror.schedule(renderer,bank,{plane} as never,{} as Blockout,model,[]);
    scene.onBeforeRender(renderer,scene,view,null as never,null as never,null as never);
  }
  expect(plane).toHaveBeenCalledTimes(3);
  expect(mirror.status).toMatchObject({scale:.27,eyes:2,width:1024,fullHeight:536,resizes:1});
  expect(mirror.status.height).toBeLessThan(536);
  expect(u.bankPlaneVP.value[0].equals(u.bankPlaneVP.value[1])).toBe(false);
  mirror.dispose();
});

it("keeps dust seeds and nearby counts, thins at distance, restores full mode",async()=>{
  const {Beam,BeamLight}=await import("../src/beam.js");
  const beam=new Beam(new BeamLight({kind:"cone",from:new T.Vector3(0,3,0),along:new T.Vector3(0,-1,0),
    lens:.05,angle:.2,length:3},{air:1,color:0xffffff,dust:1,mask:"none",soft:.5},
    new T.Box3(new T.Vector3(-2,0,-2),new T.Vector3(2,3,2))));
  const g=beam.dust.geometry,seeds=g.attributes.seed.array.slice();
  beam.set("light");
  for(const x of [0,5,10,0]){
    beam.frame(new T.Vector3(x,1.6,0),1,0);
    if(x===5){expect(g.instanceCount).toBeGreaterThan(150);expect(g.instanceCount).toBeLessThan(300);}
    else expect(g.instanceCount).toBe(x?150:300);
  }
  expect(g.attributes.seed.array).toEqual(seeds);
  beam.set("full");
  beam.frame(new T.Vector3(10,1.6,0),1,0);
  expect(g.instanceCount).toBe(900);
  expect(beam.dust.material.uniforms.retained.value.x).toBe(300);
  beam.dispose();
});

it("copies a soft puff into shared scratch at either eye offset and falls back for MSAA and scissor",async()=>{
  const {ParticleContacts}=await import("../src/particle-contacts.js");
  const {styleOf}=await import("../src/effect-style.js");
  const steam=styleOf({},"Steam").layers[0];
  for(const [samples,scissor] of [[0,false],[4,false],[0,true]] as const){
    const c=new ParticleContacts(),camera=new T.PerspectiveCamera(90,1,.01,100),scene=new T.Scene();
    const m=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial());
    const viewport=new T.Vector4(0,0,1024,1024);
    const gl={canvas:new EventTarget(),SAMPLES:1,DEPTH_BITS:2,
      getParameter:(k:number)=>k===1?samples:k===2?24:null,
      bindFramebuffer:vi.fn(),createFramebuffer:()=>({}),deleteFramebuffer:vi.fn(),
      framebufferTexture2D:vi.fn(),drawBuffers:vi.fn(),checkFramebufferStatus:()=>1,FRAMEBUFFER_COMPLETE:1,
      blitFramebuffer:vi.fn()};
    const r={capabilities:{},getContext:()=>gl,getRenderTarget:()=>null,getScissorTest:()=>scissor,
      initTexture:vi.fn(),properties:{get:()=>({__webglTexture:{}})},
      getDrawingBufferSize:(v:T.Vector2)=>v.set(2048,1024),getCurrentViewport:(v:T.Vector4)=>v.copy(viewport)} as unknown as T.WebGLRenderer;
    c.attach(m);c.add(new T.Vector3(0,0,-2),.2,{...steam,wide:100,tall:100});c.finish();
    for(const x of [0,1024]){
      viewport.x=x;
      m.onBeforeRender(r,scene,camera,m.geometry,m.material,null as never);
      const call=gl.blitFramebuffer.mock.calls.at(-1)!;
      const shift=!samples&&!scissor;
      expect(call[0]).toBeGreaterThan(x);
      expect(call[4]).toBe(shift?0:call[0]);
      expect(call[6]-call[4]).toBe(call[2]-call[0]);
      expect(c.uniforms().fgDepthOrigin.value.x).toBe(shift?call[0]:0);
      expect(c.stats.bytes).toBe(shift?128*128*4:2048*1024*4);
    }
    expect(r.initTexture).toHaveBeenCalledTimes(1);
    expect(c.stats.copies).toBe(2);
    c.reset();
    for(const x of [-1.4,1.4])c.add(new T.Vector3(x,0,-2),.55,{...steam,wide:100,tall:150});
    c.finish();
    m.onBeforeRender(r,scene,camera,m.geometry,m.material,null as never);
    expect(c.stats.copies).toBe(2);
    // 0.24 radian diameter cap × 1.5 aspect, rounded out with a one-pixel guard.
    expect(c.stats.pixels).toBe(2*187*188);
    c.dispose();expect(c.stats.bytes).toBe(0);
  }
});

it("reprojects dirty soil, appends only changed spans and preserves ring order",async()=>{
  const {Stickers}=await import("../src/decals.js");
  const group=new T.Group(),s=new Stickers(group),soil=vi.fn(()=>100);
  const first:Decal={kind:"Impact",x:0,y:0,z:0,normal:[0,1000,0],angle:0,size:2700,soil:true};
  const b={state:{decals:[first]},soil} as unknown as Blockout;
  const ctx=new Proxy({},{get:()=>()=>({addColorStop:()=>{}})});
  vi.stubGlobal("document",{createElement:()=>({getContext:()=>ctx})});
  try{
    s.apply(b,true);
    const mesh=group.children[0] as T.Mesh,g=mesh.geometry,a=g.attributes.position as T.BufferAttribute;
    expect(soil).toHaveBeenCalledTimes(442);
    a.clearUpdateRanges();
    const mark=(x:number)=>({...first,x:x*1000,size:100,soil:undefined});
    s.transient(b,mark(1));
    expect(mesh.geometry).toBe(g);
    expect(a.updateRanges).toEqual([{start:441*3,count:12}]);
    for(let i=2;i<=28;i++)s.transient(b,mark(i));
    expect(soil).toHaveBeenCalledTimes(442);
    expect(mesh.geometry.attributes.position.getX(441)).toBeCloseTo(4.95);
    expect(mesh.geometry.drawRange.count).toBe(2400+24*6);
    s.deposit(b,[mark(-2)]);
    expect(mesh.geometry.attributes.position.getX(441)).toBeCloseTo(-2.05);
    soil.mockReturnValue(300);
    s.apply(b,true);
    expect(mesh.geometry.attributes.position.getY(0)).toBeCloseTo(.303);
    expect(soil).toHaveBeenCalledTimes(884);
    s.tick(b,20);expect(mesh.geometry.drawRange.count).toBe(2406);
  }finally{vi.stubGlobal("document",undefined);}
});

it("batches a settled plate's facets without merging the transparency order of other shards",async()=>{
  const {facingPlate,plateGeometry,plateMaterials}=await import("../src/plate-geometry.js");
  const {PlateDebris}=await import("../src/plate-debris.js");
  const root=new T.Group(),glass=new PlateDebris(root),zero=new T.Vector3();
  const mats=plateMaterials(new T.MeshBasicMaterial(),{uniforms:{}} as never,new T.Color());
  const fragments=[1,-1].map(sign=>{
    const g=plateGeometry([[{x:-1,y:-1},{x:1,y:-1},{x:1,y:1},{x:-1,y:1}]],[[{x:-.5,y:0},{x:.5,y:.5}]],2,2,.006);
    const m=new T.Mesh(g,mats);m.name="forge-plate-fragment";m.rotation.x=sign*Math.PI/2;
    facingPlate(m);glass.drop(m,zero,zero,false,true);
    return m;
  });
  const release=vi.fn();
  glass.attach(()=>({sync:()=>true,free:release}));
  expect(fragments[0].geometry.groups).toHaveLength(3);
  glass.stepped(1/60);
  expect(release).toHaveBeenCalledTimes(2);
  expect(root.children).toHaveLength(2);
  for(const m of fragments){
    m.updateMatrixWorld();const g=m.geometry,span=g.groups[1];
    expect(g.groups).toHaveLength(2);
    expect(span.start+span.count).toBe(g.index!.count);
    const camera=new T.PerspectiveCamera();camera.position.y=1;camera.updateMatrixWorld();
    const args=[{} as T.WebGLRenderer,new T.Scene(),camera,g,mats[1],span as unknown as T.Group] as const;
    m.onBeforeRender(...args);
    expect(g.drawRange.count).toBeLessThan(span.count);
    m.onAfterRender(...args);
    expect(g.drawRange.count).toBe(Infinity);
  }
  glass.clear();expect(root.children).toHaveLength(0);
});

it("keeps smoke from two sources under pressure, including a late sparse source",async()=>{
  const {Particles}=await import("../src/particles.js");
  const {styleOf}=await import("../src/effect-style.js");
  const batch=new Particles(),camera=new T.PerspectiveCamera(60,1,.05,100);
  batch.configureView(camera);
  const smoke={...styleOf({},"Steam").layers[0],look:"Soft" as const,edge:1,glow:0,trail:0,area:0,
    wide:100,tall:100,varySize:0,start:500,end:500};
  batch.add(smoke,new T.Vector3(0,0,-2),undefined,180);
  batch.add(smoke,new T.Vector3(.5,0,-2));
  batch.pressure=1;batch.tick(0,0,0);
  expect(batch.live).toBe(181);
  expect(batch.count).toBeGreaterThan(1);
  expect(batch.submittedFill).toBeLessThan(.6);
  expect(batch.mesh.geometry.attributes.centerFX.getX(batch.count-1)).toBeCloseTo(.5);
  batch.dispose();
});

it("hides an entire beam behind an opaque room wall, then restores it for a window",async()=>{
  const {RoomView}=await import("../src/room-view.js");
  const {Blockout,groundMaterial}=await import("../src/blockout.js");
  const {footprint,layout,studio}=await import("../src/voxel/studio.js");
  const {roomBeams}=await import("../src/beam.js");
  const scene=new T.Scene(),model=new T.Group(),b=new Blockout(scene,model,groundMaterial());
  scene.add(model);
  const view=new RoomView(),eye=new T.PerspectiveCamera(85,1,.05,100);
  eye.position.set(3,1.5,2.5);eye.lookAt(-3,1.5,2.5);eye.updateMatrixWorld();
  const renderer={shadowMap:{render(){}}} as unknown as T.WebGLRenderer;
  const beam={bounds:new T.Box3(new T.Vector3(-3,1,2),new T.Vector3(-2,2,3)),group:new T.Group()};
  roomBeams.set(model,[beam as never]);
  for(const open of [false,true]){
    b.apply(layout({...studio(),blocks:[{...footprint("room",[0,0,0],[6,0,5],500,3000,200,"gray"),
      roof:true,openings:open?[{wall:"-X",offset:0,width:1500,sill:900,height:1000}]:undefined}]}));
    scene.updateMatrixWorld();
    view.begin(renderer,scene,model,eye,b);
    expect(beam.group.visible).toBe(open);
    view.end();
    expect(beam.group.visible).toBe(true);
  }
});
