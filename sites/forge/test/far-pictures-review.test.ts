import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { WebGLTextures } from "three/src/renderers/webgl/WebGLTextures.js";
import { WebGLProperties } from "three/src/renderers/webgl/WebGLProperties.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { PlacedModels } from "../src/studio-instances.js";
import { assetId, readAssets } from "../src/studio-assets.js";
import { ChrCompany } from "../src/character-company.js";
import { ChrCast } from "../src/character-cast.js";
import { capture } from "../src/far-capture.js";
import { bearingWeight, layerPixel, layout, type Capture, type Picture } from "../src/far-layout.js";

// Same catalogue substitution as the app built with --characters.
vi.mock("../src/character-source.js", () =>
  import("../src/figure-index.js"));

// Real CPU capture. Deliver messages on demand and acknowledge texture uploads by hand.
class Camera {
  static active: Camera;
  source!: Capture;
  onmessage!: (v: {data: Picture}) => void;
  constructor() { Camera.active = this; }
  postMessage(v: Capture) { this.source = structuredClone(v); }
  terminate() {}
  static deliver() {
    const worker = Camera.active;
    const gen = capture(worker.source);
    let result = gen.next();
    while (!result.done) result = gen.next();
    worker.onmessage({data: result.value});
    return result.value;
  }
}
beforeEach(() => {
  vi.stubGlobal("__forgeFar", true);
  vi.stubGlobal("Worker", Camera);
});
afterEach(() => vi.unstubAllGlobals());

it("keeps a front-facing Studio sign visible when the nearest capture is edge-on", () => {
  const model = {version: 1 as const, next: 2, parts: [{id: 1, name: "Sign", shape: "Plane" as const,
    finish: "Porcelain" as const, x: 0, y: 300, z: 0, width: 600, height: 600, depth: 1, yaw: 0}]};
  const assets = readAssets([{model, hash: assetId(model), poses: [{x:0,y:0,z:0,scale:300,yaw:0}]}]);
  const group = new T.Group(), placed = new PlacedModels(group);
  const eye = new T.Vector3(30,1.6,5.5);
  const meshes = () => group.children.filter(o => o.visible && o.name.startsWith("forge-object-"));
  try {
    placed.setPictures(true);
    placed.apply(assets, () => 0);
    placed.viewer(eye);
    group.updateMatrixWorld();
    const ray = new T.Raycaster(eye, new T.Vector3(0,.9,0).sub(eye).normalize());
    expect(ray.intersectObjects(meshes()).length).toBeGreaterThan(0);
    const {frame, pixels} = Camera.deliver();
    const pool = placed.pictures!;
    for (let i=0; i<10; i++) {
      placed.viewer(eye);
      pool.surface.texture.clearLayerUpdates();
    }
    // For the currently shipped nearest-bearing shader, count texels on the selected side.
    const side = Math.round(Math.atan2(eye.x, eye.z) * 16 / (2*Math.PI));
    expect(side).toBe(4);
    const start = layerPixel(frame,side,0);
    let ink = 0;
    for (let y=0;y<frame.height;y++) for (let x=0;x<frame.width;x++)
      if (pixels[4*(start+x+y*layout(false).width)+3]) ink++;
    const sprites = pool.surface.mesh.geometry.instanceCount;
    expect(meshes().length > 0 || (sprites > 0 && ink > 0), JSON.stringify({meshes:meshes().length,sprites,ink})).toBe(true);
  } finally { placed.apply([], () => 0); }
});

const people = [{session:"local",head:new T.Vector3(0,1.6,31)}];
function villager(far: boolean) {
  vi.stubGlobal("__forgeFar",far);
  const company = new ChrCompany();
  const put = company.run([{do:"put",name:"villager",at:{x:0,y:0,z:0,yaw:0}}],"local",people);
  if (!put.ok) throw Error(put.error);
  const cast = new ChrCast(1,company.actors,far);
  function step() {
    company.advance(people);
    cast.frame(people[0].head);
    cast.pictures?.surface.texture.clearLayerUpdates();
  }
  if (far) Camera.deliver();
  for (let i=0;i<180;i++) step();
  return {cast,company,step,play(){
    expect(company.run([{do:"play",id:put.created[0]}],"local",people,false).ok).toBe(true);
  }};
}
it("Wave now reaches the display after the villager has stopped across the yard", () => {
  const idle = villager(false), wave = villager(false), v = villager(true);
  try {
    const g = v.cast.pictures!.surface.mesh.geometry;
    expect(v.company.members[0].distance).toBe(0);
    const frame = g.attributes.farMotion.getX(0);
    expect(g.instanceCount).toBe(1);
    v.play();
    wave.play();
    let changed = 0, controlChanged = false;
    for (let i=0;i<108;i++) {
      idle.step();
      wave.step();
      v.step();
      controlChanged ||= wave.cast.batch.skins[0].data.some((n,j)=>Math.abs(n-idle.cast.batch.skins[0].data[j])>.01);
      if (!g.instanceCount || g.attributes.farMotion.getY(0)<1 || g.attributes.farMotion.getX(0)!==frame) changed++;
    }
    expect(controlChanged).toBe(true);
    expect(changed).toBe(108);
  } finally { v.cast.dispose(); wave.cast.dispose(); idle.cast.dispose(); }
});

it("an automatic greeting suppresses walk alignment at the start of the blend and eases back",()=>{
  const v=villager(true), control=villager(false);
  const g=v.cast.pictures!.surface.mesh.geometry;
  const change=(actor:ReturnType<typeof villager>)=>{
    const m=actor.company.members[0];
    m.draft.when="often";
    m.age=8-1/144;
  };
  try {
    people[0].head.z=24;
    change(v);change(control);
    for(let i=0;i<108;i++){ v.step();control.step(); }
    const a=v.cast.batch.skins[0].data,b=control.cast.batch.skins[0].data;
    expect(Math.max(...a.map((n,i)=>Math.abs(n-b[i])))).toBeLessThan(.0001);
    people[0].head.z=31;
    let partial=false;
    for(let i=0;i<150;i++){
      v.step();
      partial ||= !!g.instanceCount && g.attributes.farMotion.getY(0)<1;
    }
    expect(partial).toBe(true);
    expect(g.instanceCount).toBe(1);
    expect(g.attributes.farMotion.getY(0)).toBe(1);
  } finally {people[0].head.z=31; v.cast.dispose();control.cast.dispose();}
});

it("Models comparison uses the same pose palette as the original model renderer", () => {
  const baseline = villager(false), v = villager(true);
  try {
    v.cast.pictures!.enabled = false;
    for (let i=0;i<14;i++) { baseline.step(); v.step(); }
    expect(v.cast.pictures!.surface.mesh.geometry.instanceCount).toBe(0);
    const a = baseline.cast.batch.skins[0].data, b = v.cast.batch.skins[0].data;
    expect(Math.max(...a.map((n,i)=>Math.abs(n-b[i])))).toBeLessThan(.0001);
    // A press between two distant samples must not advance only one clock.
    baseline.play(); v.play();
    const original = vi.spyOn(baseline.cast.actors[0].pose,"step");
    const reference = vi.spyOn(v.cast.actors[0].pose,"step");
    for (let i=0;i<8;i++) {
      baseline.step(); v.step();
      expect(reference.mock.calls.length).toBe(original.mock.calls.length);
    }
  } finally { v.cast.dispose(); baseline.cast.dispose(); }
});

function box(n: number) {
  const model = {version:1 as const,next:2,parts:[{id:1,name:"Box "+n,shape:"Box" as const,
    finish:"Brass" as const,x:0,y:300,z:0,width:600,height:600,depth:600,yaw:0}]};
  return {model,hash:assetId(model),poses:[{x:n*1500,y:0,z:0,yaw:0,scale:100}]};
}
it("leaves a reopened world on the same models until a person chooses pictures", () => {
  const saved = JSON.stringify(normalize({seed:1,terrain:{baseMm:0,heightMm:0},studio:{...studio(),models:[box(0)]}}));
  const world = normalize(JSON.parse(saved));
  const group = new T.Group(), placed = new PlacedModels(group);
  try {
    placed.apply(world.studio!.models,()=>0);
    if (placed.pictures?.requested) Camera.deliver();
    for (let i=0;i<10;i++) {
      placed.viewer(new T.Vector3(0,1.6,31));
      placed.pictures?.surface.texture.clearLayerUpdates();
    }
    expect(placed.pictures).toBeUndefined();
    expect(group.getObjectByName("forge-object-"+box(0).hash)).toBeDefined();
    placed.apply(world.studio!.models,()=>0,undefined,true);
    expect(placed.pictures).toBeUndefined();
    placed.setPictures(true);
    Camera.deliver();
    for(let i=0;i<8;i++) {
      placed.viewer(new T.Vector3(0,1.6,31));
      placed.pictures!.surface.texture.clearLayerUpdates();
    }
    expect(placed.pictures!.surface.mesh.geometry.instanceCount).toBe(1);
    placed.setPictures(false);
    expect(group.getObjectByName("forge-object-"+box(0).hash)?.visible).toBe(true);
    expect(group.getObjectByName("far-models")).toBeUndefined();
    expect(JSON.stringify(world)).toBe(saved);
    expect(placed.pictures?.surface.mesh.geometry.instanceCount ?? 0).toBe(0);
  } finally { placed.apply([],()=>0); }
});

// Three recreates WebGLProperties and WebGLTextures in initGLContext on restoration.
// Keep the actual array upload path. Only the GL calls are replaced by a layer recorder.
function context() {
  const uploaded = new Set<number>();
  const noop = () => {};
  const gl = {createTexture:()=>({}),deleteTexture:noop,texParameteri:noop,
    TEXTURE_2D_ARRAY:35866, TEXTURE0:33984, RGBA:6408, UNSIGNED_BYTE:5121, RGBA8:32856};
  const state = {bindTexture:noop, activeTexture:noop,pixelStorei:noop,texStorage3D:noop,
    texSubImage3D(_t:number,_l:number,_x:number,_y:number,z:number,_w:number,_h:number,d:number) {
      for (let j=0;j<d;j++) uploaded.add(z+j);
    }};
  const textures = new WebGLTextures(gl,{has:()=>false},state,WebGLProperties(),
    {maxTextureSize:4096},{convert:(n:number)=>n===T.RGBAFormat?gl.RGBA:gl.UNSIGNED_BYTE},{memory:{textures:0}});
  return {textures,uploaded};
}
it("reuploads earlier bearings on context restoration halfway through a capture", () => {
  const group = new T.Group(), placed = new PlacedModels(group);
  try {
    placed.setPictures(true);
    placed.apply(readAssets([box(0)]),()=>0);
    const pool = placed.pictures!;
    Camera.deliver();
    const eye = new T.Vector3(0,1.6,31);
    const first = context(), restored = context();
    const canvas = new EventTarget();
    const mesh=pool.surface.mesh;
    const render=()=>mesh.onBeforeRender({domElement:canvas} as unknown as T.WebGLRenderer,
      new T.Scene(),new T.Camera(),mesh.geometry,mesh.material,new T.Group());

    for (const ctx of [first,restored]) {
      if (ctx === restored) canvas.dispatchEvent(new Event("webglcontextrestored"));
      for (let i=0;i<4;i++) {
        placed.viewer(eye);
        render();
        ctx.textures.setTexture2DArray(pool.surface.texture,0);
      }
    }
    expect(first.uploaded.has(0)).toBe(true);
    if (pool.surface.mesh.geometry.instanceCount === 0) {
      expect(group.getObjectByName("forge-object-"+box(0).hash)?.visible).toBe(true);
      for(let i=0;i<9;i++){
        placed.viewer(eye); render(); restored.textures.setTexture2DArray(pool.surface.texture,0);
      }
      expect(pool.surface.mesh.geometry.instanceCount).toBe(1);
    }
    expect(Array.from(restored.uploaded).filter(i=>i<8).sort()).toEqual([0,1,2,3,4,5,6,7]);
    const again=context();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(pool.ready).toBe(0);
    // Rendering before the next update must not trigger a full atlas upload.
    expect(mesh.visible).toBe(false);
    for(let i=0;i<8;i++){
      placed.viewer(eye); render(); again.textures.setTexture2DArray(pool.surface.texture,0);
      expect(again.uploaded.size).toBe(i+1);
    }
    expect(pool.ready).toBe(1);
    expect(pool.requested).toBe(1);
    placed.apply([],()=>0);
    expect(pool.surface.mesh.parent).toBeNull();
  } finally { placed.apply([],()=>0); }
});

it("control — no worker or fade attributes with the build switch off", () => {
  vi.stubGlobal("__forgeFar",false);
  const group = new T.Group(), placed = new PlacedModels(group);
  const send = vi.spyOn(Camera.prototype,"postMessage");
  try {
    placed.apply(readAssets([box(0)]),()=>0);
    placed.viewer(new T.Vector3(0,1.6,31));
    const mesh = group.getObjectByName("forge-object-"+box(0).hash) as T.InstancedMesh;
    expect(mesh.count).toBe(1);
    expect(mesh.geometry.attributes.forgeFade).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  } finally { send.mockRestore(); placed.apply([],()=>0); }
});

it("control — 256 distant copies retain slots across reorder, removal and a late reply", () => {
  const assets = readAssets(Array.from({length:8},(_,n)=>({...box(n),poses:Array.from({length:32},(_,i)=>({
    ...box(n).poses[0], x:-260000+128000*(n%4)+1000*i,z:-240000+128000*Math.floor(n/4),
  }))})),320000);
  const group = new T.Group(), placed = new PlacedModels(group);
  const eye = new T.Vector3(0,1.6,0);
  try {
    placed.setPictures(true);
    placed.apply(assets,()=>0);
    const pool = placed.pictures!;
    const key = assets[3].hash;
    const original = placed.placement(key,12);
    for (let k=0;k<8;k++) {
      Camera.deliver();
      for (let i=0;i<8;i++) {
        placed.viewer(eye);
        pool.surface.texture.clearLayerUpdates();
      }
    }
    expect(placed.placement(key,12)).toBe(original);
    placed.apply([...assets].reverse(),()=>0);
    placed.viewer(eye);
    expect(pool.requested).toBe(8);
    expect(pool.surface.mesh.geometry.instanceCount).toBe(256);
    expect(placed.placement(key,12)?.equals(original!)).toBe(true);
    placed.apply([box(99)],()=>0);
    const reply = Camera.active.onmessage;
    placed.apply([],()=>0);
    reply({data:{error:"late"} as unknown as Picture});
    expect(pool.entries.size).toBe(0);
    expect(pool.surface.mesh.parent).toBeNull();
  } finally { placed.apply([],()=>0); }
});

it("reuses the walking atlas and actor clock through a company rebuild",()=>{
  const v=villager(true);
  let cast=v.cast;
  try {
    const pool=cast.pictures!;
    const actor=v.company.actors[0];
    actor.root.x+=.17;
    cast.frame(people[0].head);
    const phase=pool.surface.mesh.geometry.attributes.farMotion.getX(0);
    expect(phase).toBeGreaterThan(0);
    expect(v.company.run([{do:"put",name:"villager",at:{x:3,y:0,z:0,yaw:0}}],"local",people).ok).toBe(true);
    const rebuild=()=>{
      cast=cast.rebuild(v.company.actors);
      cast.frame(people[0].head);
      expect(cast.pictures===pool).toBe(true);
      expect(pool.requested).toBe(1);
      expect(pool.surface.mesh.parent===cast.batch.group).toBe(true);
      expect(pool.surface.mesh.geometry.attributes.farMotion.getX(0)).toBe(phase);
      expect(pool.surface.mesh.geometry.instanceCount).toBe(v.company.actors.length);
    };
    rebuild();
    expect(v.company.run([{do:"remove",id:v.company.members[1].id}],"local",people).ok).toBe(true);
    rebuild();
  } finally {cast.dispose();}
});

it("the browser trial rejects slow updates even with fast uploads during playback or XR",async()=>{
  const {farBudget}=await import("../../../trials/forge-far-budget.mjs");
  for(const name of ["out","back","walk","head"]){
    const sample={name,longestCopyMs:0.2,longestUpdateMs:10,bytes:7000000};
    expect(farBudget(sample)).toMatch(/update/i);
    expect(farBudget({...sample,slowestStep:{work:"walk and place"}})).toContain("walk and place");
    expect(farBudget({...sample,upload:{work:"walker upload",ms:11}})).toContain("walker upload");
    expect(farBudget({...sample,longestUpdateMs:1,upload:{work:"walker upload",ms:9}})).toContain("walker upload");
    expect(farBudget({...sample,longestUpdateMs:8})).toBeUndefined();
  }
});

it("keeps a sign's panel at grazing angles even when its support has ink",()=>{
  const model={version:1 as const,next:3,parts:[
    {id:1,name:"Panel",shape:"Plane" as const,finish:"Porcelain" as const,x:0,y:500,z:0,width:600,height:600,depth:1,yaw:0},
    {id:2,name:"Post",shape:"Box" as const,finish:"Brass" as const,x:0,y:100,z:0,width:50,height:200,depth:40,yaw:0}
  ]};
  const group=new T.Group(),placed=new PlacedModels(group);
  const eye=new T.Vector3(30,1.6,5.5), target=new T.Vector3(0,1.25,0);
  const hits=()=>{
    group.updateMatrixWorld(true);
    const ray=new T.Raycaster(eye,target.clone().sub(eye).normalize());
    return ray.intersectObjects(group.children.filter(c=>c.visible && c.name.startsWith("forge-object-"))).length;
  };
  try{
    placed.setPictures(true);
    placed.apply(readAssets([{model,hash:assetId(model),poses:[{x:0,y:0,z:0,yaw:0,scale:250}]}]),()=>0);
    expect(hits()).toBeGreaterThan(0);
    const pool=placed.pictures!,{frame:f,pixels}=Camera.deliver();
    function ink(side:number,row:number){
      const start=layerPixel(f,side,0);
      let n=0;
      for(let y=row;y<f.height;y++)for(let x=0;x<f.width;x++)
        if(pixels[4*(start+y*layout(false).width+x)+3])n++;
      return n;
    }
    const top=Math.ceil(f.height/3);
    expect(ink(4,0)).toBeGreaterThan(0);
    expect(ink(3,top)).toBeGreaterThan(0);
    for(let i=0;i<8;i++){placed.viewer(eye);pool.surface.texture.clearLayerUpdates();}
    expect(hits()>0||ink(4,top)>0,JSON.stringify([hits(),ink(4,0),ink(4,top),ink(3,top)])).toBe(true);
    placed.viewer(new T.Vector3(0,1.6,32));
    expect(pool.surface.mesh.geometry.instanceCount).toBe(1);
  }finally{placed.apply([],()=>0);}
});

it("protects both grazing views of a rotated thin solid and eases the adjacent views",()=>{
  const task=capture({model:{version:1,next:3,parts:[
    {id:1,name:"Panel",shape:"Box",finish:"Porcelain",x:0,y:500,z:0,width:600,height:600,depth:1,yaw:45},
    {id:2,name:"Post",shape:"Box",finish:"Brass",x:0,y:100,z:0,width:50,height:200,depth:40,yaw:0}
  ]}});
  let result=task.next();
  while(!result.done)result=task.next();
  const {frame}=result.value;
  const weight=(side:number)=>bearingWeight(frame,Math.sin(side*Math.PI/8),Math.cos(side*Math.PI/8),0);
  for(const side of [-2,6]){
    expect(weight(side)).toBe(0);
    expect(weight(side-.75)).toBeCloseTo(.5,2);
    expect(weight(side+1)).toBe(1);
  }
});

function restoreAt(mesh:T.Mesh){
  const canvas=new EventTarget();
  mesh.onBeforeRender({domElement:canvas} as unknown as T.WebGLRenderer,
    new T.Scene(),new T.Camera(),mesh.geometry,mesh.material as T.Material,new T.Group());
  canvas.dispatchEvent(new Event("webglcontextrestored"));
}

it("shows the current Quest pose on the first 90 Hz frame after a graphics reset",async()=>{
  const {figure}=await import("../src/figure-index.js");
  const {chrMovementQuest}=await import("../src/character-quest.js");
  const worker={postMessage(id:string){this.onmessage({data:{result:figure(id)}});},onmessage:(_:unknown)=>{},terminate(){}};
  const scene=await chrMovementQuest(()=>worker as unknown as Worker);
  try{
    scene.enter({head:new T.Vector3(15,1.6,30)},{group:new T.Group(),farPictures:true});
    const pool=scene.cast.pictures!;
    for(let k=0;k<6;k++){
      Camera.deliver();
      for(let i=0;i<8;i++){scene.frame(1/72);pool.surface.texture.clearLayerUpdates();}
    }
    expect(pool.surface.mesh.geometry.instanceCount).toBe(6);
    const roots=scene.cast.actors.map(a=>({...a.root}));
    const pose=vi.spyOn(scene.cast.actors[0].pose,"step");
    restoreAt(pool.surface.mesh);
    scene.frame(1/90);
    expect(pose).not.toHaveBeenCalled();
    expect(scene.cast.actors.map(a=>a.root)).toEqual(roots);
    expect(pool.surface.mesh.geometry.instanceCount).toBe(0);
    const count=scene.cast.batch.skins.reduce((n,s)=>n+s.meshes.reduce((m,v)=>m+v.geometry.instanceCount,0),0);
    expect(count).toBe(6);
  }finally{scene.dispose();}
},30000);

async function yard(){
  const {createControls}=await import("../../../packages/sdk/src/ui/model.js");
  const {chrPanel}=await import("../src/character-panel.js");
  const node=():unknown=>({dataset:{},setAttribute(){},attachShadow:node,append(){},replaceChildren(){},remove(){}});
  vi.stubGlobal("document",{body:node(),createElement:node});
  let close!:(e:object)=>void;
  vi.stubGlobal("addEventListener",(name:string,fn:typeof close)=>{if(name==="pagehide")close=fn;});
  const kit={controls:createControls({title:"Cast"}),scene:new T.Scene(),head:new T.Vector3(0,1.6,35)};
  const host={group:new T.Group(),farPictures:false,blockout:{state:{},bodyClear:()=>true},view:{active:false},
    reviewWorld:()=>"yard",recipe:()=>({}),footing:()=>0};
  const panel=chrPanel(kit as never,host as never);
  panel.update(0);
  const result=panel.company.run([{do:"put",name:"villager",at:{x:0,y:0,z:0,yaw:0}},
    {do:"mode",id:1,mode:"follow"}],"local",panel.people);
  expect(result.ok,JSON.stringify(result)).toBe(true);
  panel.update(1/72);
  return {host,panel,head:kit.head,member:panel.company.members[0],dispose:()=>close({})};
}

it("switching pictures leaves the company clock and travel unchanged",async()=>{
  const a=await yard(),b=await yard();
  try{
    const normal=vi.spyOn(a.panel.company.actors[0].pose,"step");
    const switched=vi.spyOn(b.panel.company.actors[0].pose,"step");
    for(const [on,dt] of [[true,1/72],[false,1/144],[true,1/144],[false,0]] as const){
      b.host.farPictures=on;
      a.panel.update(dt);b.panel.update(dt);
      expect([b.member.age,b.member.at.z]).toEqual([a.member.age,a.member.at.z]);
      expect(switched.mock.calls.map(c=>c[1])).toEqual(normal.mock.calls.map(c=>c[1]));
    }
  }finally{a.dispose();b.dispose();}
});

it("disables mid-dissolve without a residual fade or a second shader hook",()=>{
  const {cast}=villager(true);
  const eye=new T.Vector3(0,1.6,27);
  try{
    const mesh=cast.batch.skins[0].meshes[2];
    const hook=mesh.material.onBeforeCompile;
    cast.frame(eye,true);
    expect(mesh.geometry.attributes.forgeFade.getX(0)).toBeGreaterThan(0);
    cast.setPictures(false);
    cast.frame(eye,true);
    expect(mesh.visible).toBe(true);
    expect(mesh.geometry.attributes.forgeFade.getX(0)).toBe(0);
    cast.setPictures(true);
    expect(mesh.material.onBeforeCompile).toBe(hook);
  }finally{cast.dispose();}
});

it("a display-only refresh preserves the normal pose sampling when the viewer changes distance",async()=>{
  const a=await yard(),b=await yard();
  try{
    const normal=vi.spyOn(a.panel.company.actors[0].pose,"step");
    const switched=vi.spyOn(b.panel.company.actors[0].pose,"step");
    a.head.z=b.head.z=10;
    b.host.farPictures=true;
    for(const dt of [1/144,1/144,1/72,1/72]){
      a.panel.update(dt);b.panel.update(dt);
      expect(switched.mock.calls.map(c=>c[1])).toEqual(normal.mock.calls.map(c=>c[1]));
    }
  }finally{a.dispose();b.dispose();}
});

it("refreshes the yard between movement ticks without advancing a member",async()=>{
  const y=await yard();
  try{
    y.host.farPictures=true;
    y.panel.update(1/72);
    Camera.deliver();
    const mesh=y.host.group.getObjectByName("far-walks") as T.Mesh<T.InstancedBufferGeometry>;
    const texture=(shader: {uniforms:any})=>shader.uniforms.farPages.value as T.DataArrayTexture;
    const shader={...T.ShaderLib.phong,uniforms:{}};
    (mesh.material as T.Material).onBeforeCompile(shader as never,{} as never);
    for(let i=0;i<8;i++){y.panel.update(1/72);texture(shader).clearLayerUpdates();}
    expect(mesh.geometry.instanceCount).toBe(1);
    const age=y.member.age;
    restoreAt(mesh);
    y.panel.update(1/90);
    expect(y.member.age).toBe(age);
    let skins=0;
    y.host.group.traverse(o=>{
      if(o instanceof T.Mesh&&o.visible&&o.geometry.hasAttribute("chrRow"))skins+=o.geometry.instanceCount;
    });
    expect(skins).toBe(1);
  }finally{y.dispose();}
});

it("rejects an earlier peak even after all uploads have drained",async()=>{
  const {farBudget}=await import("../../../trials/forge-far-budget.mjs");
  const stats={name:"walk",longestUpdateMs:2,longestCopyMs:.1,bytes:7577600};
  expect(farBudget({...stats,peakPixelBytes:16482304})).toMatch(/16 MB/);
  expect(farBudget({...stats,peakPixelBytes:15818752})).toBeUndefined();
});
