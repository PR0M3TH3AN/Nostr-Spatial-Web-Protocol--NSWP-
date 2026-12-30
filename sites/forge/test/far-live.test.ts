import { afterEach, beforeAll, expect, it, vi } from "vitest";
import * as T from "three";
import { PlacedModels } from "../src/studio-instances.js";
import { assetId } from "../src/studio-assets.js";
import { chair, table, stove, locker, bookshelf, radio, lamp, crate } from "../src/furniture-models.js";
import { ChrCast } from "../src/character-cast.js";
import { farActor } from "../src/far-bake.js";
import { layerPixel, layout, type Capture, type Picture } from "../src/far-layout.js";
import { farIds, farThreshold } from "../src/far-sheet.js";
import { type FarPool } from "../src/far-pool.js";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";

// Exercise the worker entry and both structured clones, including transfer
// of the pose palette. Only delivery order and the renderer are simulated.
let reply:Picture | undefined;
const thread={
  onmessage(_event:{data:Capture}) {},
  postMessage(data:Picture & {error?:string}, options?: StructuredSerializeOptions) {
    if (data.error) throw Error(data.error);
    reply=structuredClone(data,options);
    expect(data.pixels.byteLength).toBe(0);
    if (data.frame.walk) expect(data.frame.walk.byteLength).toBe(0);
  },
};
beforeAll(async()=>{
  vi.stubGlobal("self",thread);
  try { await import("../src/far-live-worker.js"); }
  finally { vi.unstubAllGlobals(); }
});
function take(source:Capture): Picture {
  reply=undefined;
  thread.onmessage({data:structuredClone(source)});
  if (!reply) throw Error("Missing picture");
  return reply;
}
class Camera {
  static open=0;
  static latest:Camera;
  onmessage?: (msg:{data:Picture})=>void;
  onerror?: ()=>void;
  source!:Capture;
  constructor() {
    Camera.latest=this;
    expect(++Camera.open).toBe(1);
  }
  postMessage(source:Capture) { this.source=source; }
  terminate(){ Camera.open--; }
  static deliver(){
    const worker=Camera.latest;
    const photo=take(worker.source);
    worker.onmessage!({data:photo});
    return photo;
  }
}
function switched() {
  vi.stubGlobal("self",thread);
  vi.stubGlobal("__forgeFar", true);
  vi.stubGlobal("Worker",Camera);
}
afterEach(()=>{
  vi.unstubAllGlobals();
  expect(Camera.open).toBe(0);
});
function uploaded(pool:FarPool){
  expect(pool.surface.texture.layerUpdates.size).toBeLessThanOrEqual(1);
  pool.surface.texture.clearLayerUpdates();
}
const pose={x:0,y:0,z:0,scale:100,yaw:0,solid:1};
const eye=new T.Vector3(0,1.6,40);
const ground=()=>0;
const stock=[chair,table,stove,locker,bookshelf,radio,lamp,crate];
function asset(model=chair(),x=0){
  return {hash:assetId(model),model,poses:[{...pose,x}]};
}
function countViews({frame:f,pixels}:Picture) {
  const stride=layout(!!f.stride).width;
  const hashes=new Set<number>();
  for (let side=0;side<(f.stride?8:16);side++) {
    for (let step=0;step<(f.stride?8:1);step++) {
      const base=layerPixel(f,side,step);
      let hash=0, count=0;
      for(let v=0;v<f.height;v++) for(let u=0;u<f.width;u++) {
        const j=4*(base+v*stride+u);
        if (!pixels[j+3]) continue;
        hash=(Math.imul(hash,31)+u+v*f.width+pixels[j+2])|0;
        count++;
      }
      expect(count).toBeGreaterThan(10);
      hashes.add(hash);
    }
  }
  return hashes.size;
}
it("takes each Studio version once, retains poses and contacts, and uploads one layer per render",()=>{
  switched();
  const group=new T.Group(), placed=new PlacedModels(group);
  placed.setPictures(true);
  const assets=stock.map((make,i)=>({...asset(make()),poses:Array.from({length:i<4?8:7},(_,j)=>({...pose,x:1000*(j-3),yaw:i*45}))}));
  const bytes=JSON.stringify(assets);
  const meshes=()=>group.children.filter(o=>o.name.startsWith("forge-object-"));
  try {
    placed.apply(assets,ground);
    const pool=placed.pictures!;
    const original=placed.placement(assets[0].hash,0);
    placed.viewer(eye);
    const draws=meshes().length;
    expect(draws).toBeGreaterThan(8);
    for (const make of stock) {
      const photo=Camera.deliver();
      expect(countViews(photo),make.name).toBeGreaterThanOrEqual(4);
      for (let i=0;i<8;i++) {
        placed.viewer(eye);
        expect(pool.surface.texture.layerUpdates.size).toBe(1);
        placed.viewer(eye);
        uploaded(pool);
      }
    }
    expect(pool.ready).toBe(8);
    expect(placed.placement(assets[0].hash,0)).toBe(original);
    expect(placed.paintTarget({hash:assets[0].hash,copy:0,part:assets[0].model.parts[0].id})!.visible).toBe(true);
    expect(group.getObjectByName("studio-contact")?.visible).toBe(false);
    expect(meshes().length).toBe(0);
    expect(pool.surface.mesh.geometry.instanceCount).toBe(60);
    expect(JSON.stringify(assets)).toBe(bytes);
    console.log("60 copies", {draws, pictures:1, longestPageCopyMs:pool.longest, bytes:pool.surface.bytes.length});
    const shader={...T.ShaderLib.phong,uniforms:{}};
    pool.surface.mesh.material.onBeforeCompile(shader as never,{} as never);
    expect(shader.fragmentShader).toContain(farThreshold);
    expect(shader.vertexShader).not.toContain("Placeholder");
    const sample=(z:number)=>{
      placed.viewer(new T.Vector3(0,1.65,z));
      const g=pool.surface.mesh.geometry;
      return Array.from({length:g.instanceCount},(_,i)=>g.attributes.farMotion.getY(i));
    };
    const ds=[10,23,24,25,27,29,30,40];
    const out=ds.map(sample);
    expect(ds.reverse().map(sample).reverse()).toEqual(out);
    expect(out[0]).toHaveLength(0);
    expect(group.getObjectByName("studio-contact")?.visible).toBe(true);
    expect(out[4].some(m=>m>0 && m<1)).toBe(true);
    placed.apply(assets.slice().reverse(),ground);
    expect(pool.requested).toBe(8);
    placed.apply([asset(assets[0].model,1000)],ground);
    expect(pool.requested).toBe(8);
    placed.viewer(eye);
    expect(pool.surface.mesh.geometry.instanceCount).toBe(1);
    const edited=chair();
    edited.parts[0].finish="Iron";
    placed.apply([asset(edited)],ground);
    expect(pool.requested).toBe(9);
    placed.viewer(eye);
    expect(pool.surface.mesh.geometry.instanceCount).toBe(0);
    expect(meshes().length).toBeGreaterThan(0);
    const late=Camera.latest.onmessage!;
    placed.apply([],ground);
    late({data:take({model:edited})});
    expect(pool.entries.size).toBe(0);
    expect(pool.surface.mesh.parent).toBeNull();
  } finally { placed.apply([],ground); }
},30000);

it("packs the animated catalog, separates duplicate walks, pauses with the feet, and returns to the rig",()=>{
  switched();
  const actors=farIds.map((_,i)=>farActor(i));
  actors.push(farActor(0));
  actors.forEach(a=>a.ground=chrFlat);
  const cast=new ChrCast(actors.length,actors,true);
  try {
    const pool=cast.pictures!;
    const frame=()=>{cast.frame(eye); uploaded(pool);};
    expect(pool.requested).toBe(9);
    for (const name of farIds) {
      const photo=Camera.deliver();
      expect(countViews(photo),name).toBe(64);
      for(let k=0;k<8;k++) frame();
    }
    expect(pool.ready).toBe(9);
    expect(cast.batch.draws).toBe(1);
    const g=pool.surface.mesh.geometry;
    expect(g.instanceCount).toBe(10);
    const phase=(i:number)=>g.attributes.farMotion.getX(i);
    expect(phase(0)).not.toBe(phase(9));
    const start=phase(0);
    frame();
    expect(phase(0)).toBe(start);
    actors[0].root.x+=pool.entries.values().next().value!.frame!.stride/8;
    frame();
    expect(phase(0)).toBeCloseTo((start+1)%8);
    cast.frame(new T.Vector3(0,1.6,10));
    expect(g.instanceCount).toBe(0);
    expect(cast.batch.draws).toBeGreaterThan(1);
    const cost=[8,16,32].map(n=>({n,studio:layout(false).bytes*n,cast:pool.surface.bytes.length,total:layout(false).bytes*n+pool.surface.bytes.length}));
    console.log("atlas bytes",cost,"longest page copy ms",pool.longest);
    expect(cost[2].total).toBeLessThan(16e6);
    expect(2*cost[0].total).toBeLessThan(16e6);
  } finally {cast.dispose();}
},50000);

it("walks through the actual town comparison and admits one replacement on edit and undo",async()=>{
  switched();
  const {FarSquare}=await import("../src/far-square.js");
  const bodies=farIds.map((_,i)=>({figure:farActor(i).figureData!}));
  const square=new FarSquare(bodies);
  try {
    const camera=new T.Vector3(0,1.6,0);
    while(!square.prepare(camera,40)) { /* advance one animation frame */ }
    const visit=(d:number,enable=true,dt=0)=>{
      square.update(camera,d,dt,enable);
      square.group.traverse(o=>{
        if (o instanceof T.Mesh && o.visible && o.name.startsWith("far-")) {
          const shader={...T.ShaderLib.phong,uniforms:{} as any};
          o.material.onBeforeCompile(shader,{});
          const pages=shader.uniforms.farPages.value;
          expect(pages.layerUpdates.size).toBeLessThanOrEqual(1);
          pages.clearLayerUpdates();
        }
      });
      return square.stats();
    };
    const deliver=()=>{
      Camera.deliver();
      for(let k=0;k<8;k++) visit(40);
    };
    for(let i=0;i<8;i++) deliver();
    Camera.deliver();
    for(let i=0;i<3;i++) visit(40);
    Camera.deliver();
    const during=visit(40);
    const pools=[square["models"].pictures!,square["cast"].pictures!];
    const cpu=new Set(pools.map(p=>p.surface.bytes.buffer));
    for(const pool of pools)for(const entry of pool.entries.values())
      if(entry.result)cpu.add(entry.result.pixels.buffer);
    const total=during.bytes+Array.from(cpu).reduce((n,b)=>n+b.byteLength,0);
    expect(total).toBeLessThanOrEqual(16e6);
    expect(total).toBe(15155200);
    expect(during.peakPixelBytes).toBe(total+layout(true).bytes);
    for(let i=0;i<12;i++) visit(40);
    for(let i=10;i<17;i++) deliver();
    const value=visit(40);
    expect(value.peakPixelBytes).toBe(during.peakPixelBytes);
    expect(value).toMatchObject({ready:17,requested:17,draws:2,triangles:120,furniture:32,people:28,failed:0});
    const ds=[6,15,22,24,25,27,29,30,40];
    const samples=ds.map(d=>visit(d).coverage);
    expect(samples[0]).toHaveLength(0);
    expect(ds.reverse().map(d=>visit(d).coverage).reverse()).toEqual(samples);
    const baseline=visit(40,false);
    const {draws,triangles}=baseline;
    expect(draws).toBeGreaterThan(2);
    expect(baseline.coverage.length).toBe(0);
    for(let n=18;n<=19;n++){
      square.change();
      expect(visit(40).requested).toBe(n);
      deliver();
      expect(visit(40).ready).toBe(17);
    }
    for(let k=0;k<24;k++) visit(27,true,1/72);
    const {longestUpdateMs,longestCopyMs,longestPropUpdateMs,slowestAt}=visit(40);
    console.log("32 furniture and 28 walkers",{draws,triangles,longestCopyMs,longestUpdateMs,longestPropUpdateMs,slowestAt});
  } finally {square.dispose();}
},40000);

it("keeps a mesh on timeout, ignores late errors and drops the queue when leaving",()=>{
  switched();
  vi.useFakeTimers();
  const group=new T.Group(), placed=new PlacedModels(group);
  placed.setPictures(true);
  try {
    const assets=stock.slice(0,3).map(make=>asset(make()));
    placed.apply(assets,ground);
    const pool=placed.pictures!;
    const stale=Camera.latest.onerror!;
    vi.advanceTimersByTime(20001);
    expect(pool.failed).toBe(1);
    expect(Camera.open).toBe(1);
    const active=Camera.latest;
    stale();
    expect(Camera.latest).toBe(active);
    Camera.deliver();
    for (let i=0;i<8;i++) { placed.viewer(eye); uploaded(pool); }
    expect(pool.surface.mesh.geometry.instanceCount).toBe(1);
    expect(group.getObjectByName("forge-object-"+assets[0].hash)?.visible).toBe(true);
    placed.apply([],ground);
    expect(vi.getTimerCount()).toBe(0);
    expect(Camera.open).toBe(0);
  } finally {
    placed.apply([],ground);
    vi.useRealTimers();
  }
});

it("draws only the last town tick, keeps every walk step and reports the slowest work",async()=>{
  switched();
  const {FarSquare}=await import("../src/far-square.js");
  const square=new FarSquare(farIds.map((_,i)=>({figure:farActor(i).figureData!})));
  const cast=square["cast"];
  try {
    const start=performance.now();
    let frames=0;
    while(!square.prepare(eye,40)) frames++;
    expect(frames).toBeGreaterThanOrEqual(2);
    square.update(eye,40,0,true);
    const cold=performance.now()-start;
    const finish=vi.spyOn(cast.batch,"finish");
    const tick=cast["tick"];
    square.update(eye,6,.05,true);
    const stats=square.stats();
    console.log("town cold",cold,"peak",stats.longestUpdateMs,"props",stats.longestPropUpdateMs,stats.slowestStep);
    expect(cast["tick"]-tick).toBe(3);
    expect(stats.longestUpdateMs).toBeLessThanOrEqual(8);
    expect.soft(finish).toHaveBeenCalledTimes(1);
    expect(stats.slowestStep).toMatchObject({ms:stats.longestUpdateMs,work:expect.any(String),ticks:expect.any(Number)});
  } finally {square.dispose();}
});

it("keeps light and an alpha-cut shadow on the walking picture and fades the mesh shadow",()=>{
  switched();
  const cast=new ChrCast(1,[farActor(0)],true);
  try {
    const mesh=cast.pictures!.surface.mesh;
    expect.soft(mesh.receiveShadow).toBe(true);
    expect.soft(mesh.castShadow).toBe(true);
    const shader={...T.ShaderLib.depth,uniforms:{} as any};
    mesh.customDepthMaterial?.onBeforeCompile(shader as any,{} as any);
    expect.soft(shader.fragmentShader).toContain("farSample(");
    const depth=cast.batch.skins[0].meshes[0].customDepthMaterial!;
    const rig={...T.ShaderLib.depth,uniforms:{} as any};
    depth.onBeforeCompile(rig as any,{} as any);
    expect(rig.fragmentShader).toContain("farAmount");
  } finally {cast.dispose();}
});

it("keeps the Studio picture fade out of the reflected tree shader",async()=>{
  const {BankCamera}=await import("../src/mirror-capture.js");
  const {fadeGeometry}=await import("../src/far-surface.js");
  const camera=new BankCamera();
  const prop=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshPhongMaterial(),1);
  const model=new T.Group();
  try {
    for(const width of [1,3]){
      if(width===1) fadeGeometry(prop.geometry,1);
      else prop.geometry.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array(3),3));
      camera["include"](prop,"solid",model);
      const shader=camera["copies"].get(prop)!.material as T.ShaderMaterial;
      expect(!!shader.defines.PLANT).toBe(width===3);
    }
  } finally {
    prop.geometry.dispose();
    prop.material.dispose();
    prop.dispose();
    camera.dispose();
  }
});

it("times only pending layer submissions after cold preparation",async()=>{
  switched();
  const {FarSquare}=await import("../src/far-square.js");
  const square=new FarSquare(farIds.map((_,i)=>({figure:farActor(i).figureData!})));
  const camera=new T.Vector3(0,1.6,0);
  const submitted:T.DataArrayTexture[]=[];
  const renderer={initTexture(texture:T.DataArrayTexture){
    expect(texture.layerUpdates.size).toBe(1);
    submitted.push(texture);
    texture.clearLayerUpdates();
  }} as T.WebGLRenderer;
  try {
    let frames=0;
    while(!square.prepare(camera,40)) frames++;
    square.update(camera,40,0,true);
    square.submit(renderer);
    expect(submitted).toHaveLength(0);
    Camera.deliver();
    for(let i=0;i<9;i++){
      square.update(camera,40,0,true);
      square.submit(renderer);
    }
    const stats=square.stats();
    console.log("cold preparation frames",frames,stats.slowestStep);
    expect(stats.longestUpdateMs).toBeLessThanOrEqual(8);
    expect(submitted).toHaveLength(8);
    expect(stats.upload).toMatchObject({layers:1,work:"furniture upload"});
  } finally {square.dispose();}
});
