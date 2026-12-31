import * as T from "three";
import { expect, it } from "vitest";
import { TerrainBatches, terrainMesh } from "../src/terrain-batches.js";
import { TerrainMesh, Visibility } from "../src/visibility.js";
import { triangleBands } from "../src/triangle-bands.js";

function setup() {
  // A back, a front and a grazing face. The untouched first range is for tools and shadows.
  const cut = Array.from({length:100},()=>[0,2,1, 0,1,2, 0,2,3]).flat();
  const material = new T.MeshLambertMaterial();
  const m = terrainMesh("0,0,-7", {
    positions:new Float32Array([0,0,-50,1,0,-50,0,1,-50,0,0,-51]),
    indices:new Uint16Array([0,1,2,...cut]),fullCount:3,paint:new Uint8Array(32),
    normals:new Float32Array(12),wear:new Uint8Array(4),worn:false,bounds:[0,0,-51,1,1,-50],
  },{cellMm:250,chunkCells:32,fieldEncoding:"i16-mm-v1"},material);
  const source=m.geometry,group=new T.Group(),batch=new TerrainBatches(),vis=new Visibility();
  group.add(m); group.position.y=1;group.updateMatrixWorld(true);
  source.setDrawRange(3,cut.length);
  const chunks=new Map([[m.name,m]]);
  batch.rebuild(chunks,true);
  const camera=new T.ArrayCamera([new T.PerspectiveCamera(90),new T.PerspectiveCamera(90)]);
  const show=(z=0,x=0)=>{
    for(const [i,eye] of camera.cameras.entries()){
      eye.position.set(x+(i-.5)*.064,1,z);eye.updateMatrixWorld();
    }
    batch.begin(group,vis.begin(group,camera),camera);
    const g=m.geometry;
    batch.end();vis.end(group);
    expect(m.geometry).toBe(source);
    return g;
  };
  return {m,show,source,material,chunks,batch};
}

it("drops only proven backs across both eyes and keeps grazing silhouettes and the source cut",()=>{
  const {show,source,batch,chunks}=setup();
  const g=show();
  expect(g.drawRange.count).toBe(600);
  expect(g.index!.array).toEqual(new Uint16Array(Array.from({length:100},()=>[0,1,2,0,2,3]).flat()));
  expect(g.attributes.position).toBe(source.attributes.position);
  expect(show(-2)).toBe(g);
  expect(show(-11)).toBe(source);
  expect(source.drawRange).toEqual({start:3,count:900});
  expect(source.index!.count).toBe(903);
  batch.rebuild(chunks,false);
  expect(batch.stats.bytes).toBe(0);
});

it("uses original indices immediately for edits, two-sided material, or a different cut",()=>{
  const {show,source,material}=setup();
  expect(show()).not.toBe(source);
  source.userData.exactPaint=true;
  expect(show()).toBe(source);
  source.userData.exactPaint=false;
  material.side=T.DoubleSide;
  expect(show()).toBe(source);
  material.side=T.FrontSide;
  source.setDrawRange(0,3);
  expect(show()).toBe(source);
});

it("lets a newly visible packet reclaim the far cache and spends only the remainder on backs",()=>{
  const {m,batch,source,show,chunks}=setup();
  const group=m.parent!;
  const add=(id:number,count:number,cluster:number)=>{
    const mesh=new TerrainMesh(source.clone(),m.material);
    mesh.userData.cluster=cluster;
    mesh.geometry.setIndex(new T.BufferAttribute(Uint16Array.from({length:count+3},(_,i)=>source.index!.getX(i%9+3)),1));
    mesh.geometry.setDrawRange(3,count);
    group.add(mesh);
    chunks.set(id+",0,-7",mesh);
    return mesh;
  };
  const distant=[1,2,3].map(i=>add(i,18000,i));
  const packet=[4,5,6,7].map(i=>add(i,60000,4));
  for(const tile of packet)tile.visible=false;
  group.updateMatrixWorld(true);
  batch.rebuild(chunks,true);
  for(let i=0;i<5;i++)show();
  expect(batch.far.bytes).toBeGreaterThan(50000);
  for(const tile of packet)tile.visible=true;
  show();
  expect(batch.stats.savedCalls).toBe(3);
  expect(batch.stats.bytes).toBeLessThanOrEqual(512*1024);
  expect(batch.far.bytes).toBeGreaterThan(0);
  expect(batch.far.bytes).toBeLessThan(44000);
  expect(distant.every(tile=>tile.geometry.drawRange.count===18000)).toBe(true);
});

it("thins rough distant ground with no alternate LOD and keeps per-eye edge trimming",()=>{
  const {batch,material}=setup();
  const p=new Float32Array([-120,0,-50,-119,0,-50,-120,1,-50, 0,0,-50,1,0,-50,0,1,-50]);
  const indices=Uint16Array.from(Array.from({length:256},(_,i)=>{
    const n=i<64?0:3;
    return i%2?[n,n+1,n+2]:[n,n+2,n+1];
  }).flat());
  const m=terrainMesh("0,0,-7",{
    positions:p,indices,fullCount:indices.length,bands:triangleBands(p,indices),
    normals:new Float32Array(p.length),paint:new Uint8Array(48),wear:new Uint8Array(6),worn:false,
    bounds:[-120,0,-50,1,1,-50],
  },{cellMm:250,chunkCells:32,fieldEncoding:"i16-mm-v1"},material);
  const group=new T.Group(),source=m.geometry,vis=new Visibility();
  const camera=new T.ArrayCamera([new T.PerspectiveCamera(90),new T.PerspectiveCamera(90)]);
  group.add(m);
  batch.rebuild(new Map([["0,0,-7",m]]),true);
  batch.begin(group,vis.begin(group,camera),camera);
  const g=m.geometry,scene=new T.Scene(),eye=camera.cameras[0];
  expect(g.drawRange).toEqual({start:0,count:384});
  m.onBeforeRender({} as T.WebGLRenderer,scene,eye,g,material,null as never);
  expect(g.drawRange).toEqual({start:96,count:288});
  expect(g.index!.array.slice(96)).toEqual(new Uint16Array(Array.from({length:96},()=>[3,4,5]).flat()));
  m.onAfterRender({} as T.WebGLRenderer,scene,eye,g,material,null as never);
  expect(g.drawRange).toEqual({start:0,count:384});
  batch.end();vis.end(group);
  expect(m.geometry).toBe(source);
  expect(source.drawRange).toEqual({start:0,count:768});
  batch.rebuild(new Map(),false);
  expect(batch.stats.bytes).toBe(0);
});

it("reuses a distant batch cut only when all its members are drawn, including after a turn",()=>{
  const {batch,m,source,chunks}=setup();
  const extras=[1,2].map(i=>{
    const mesh=new TerrainMesh(source.clone(),m.material);
    mesh.userData.cluster=m.userData.cluster;
    m.parent!.add(mesh);
    chunks.set(i+",0,-7",mesh);
    return mesh;
  });
  batch.rebuild(chunks,true);
  const group=m.parent!,vis=new Visibility(),camera=new T.ArrayCamera([new T.PerspectiveCamera(90),new T.PerspectiveCamera(90)]);
  function draw(){
    batch.begin(group as T.Group,vis.begin(group as T.Group,camera),camera);
    const g=(group.getObjectByName("forge-terrain-batch") as T.Mesh).geometry;
    const count=g.drawRange.count;
    batch.end();vis.end(group as T.Group);
    return {g,count};
  }
  const all=draw();
  expect(all.count).toBe(1800);
  expect(draw().g).toBe(all.g);
  extras[0].visible=false;
  const part=draw();
  expect(part.count).toBe(1800);
  expect(part.g).not.toBe(all.g);
  extras[0].visible=true;
  expect(draw().g).toBe(all.g);
  batch.rebuild(chunks,false);
  expect(batch.stats.bytes).toBe(0);
});
