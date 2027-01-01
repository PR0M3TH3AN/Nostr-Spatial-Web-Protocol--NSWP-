import { it, expect } from "vitest";
import * as T from "three";
import { terrainMesh, TerrainBatches } from "../src/terrain-batches.js";
import { TerrainMesh, Visibility } from "../src/visibility.js";
import { terrainLevels } from "../src/voxel/distant.js";
import { terrainDetail } from "../src/detail.js";
import { bands, EditorPreview, wireBand } from "../src/editor-preview.js";
import { trackedTerrainBytes } from "../src/stream-pressure.js";
import { hillGrid } from "../src/voxel/residency.js";
import { normalize } from "../src/voxel/recipe.js";

it("protects seams and paint in the outer tier, then restores source detail with hysteresis", async () => {
  const r=normalize({seed:7,terrain:{heightMm:0}});
  const source=hillGrid(r,{x:-16,z:-16,span:16,edges:[.5,1,.5,.5]});
  const paint=new Uint8Array(source.wear.length*8);
  paint[451*8+5]=255;
  source.wear[432]=255;
  const {indices,horizon}=await terrainLevels(source,paint,16);
  const full=source.indices.length;
  expect(indices.slice(0,full)).toEqual(source.indices);
  expect(horizon).toBeGreaterThan(full);
  expect(indices.length-horizon!).toBeLessThan((horizon!-full)*.6);
  for (const range of [indices.slice(full,horizon),indices.slice(horizon)]){
    const points=new Set(range);
    for(const i of [451,432])expect(points.has(i)).toBe(true);
    for(let i=0;i<33;i++)for(const v of [i,i+33*32,i*33,i*33+32])expect(points.has(v)).toBe(true);
  }
  const mesh=new TerrainMesh(), g=mesh.geometry;
  mesh.userData.patchTier=1;
  g.userData={fullCount:full,horizon};
  g.setIndex(new T.BufferAttribute(indices,1));
  g.boundingSphere=new T.Sphere(new T.Vector3(0,0,0),10);
  for (const [distance,start,band] of [[1,0,1],[60,full,2],[137,horizon!,3],[124,horizon!,3],[115,full,2],[2,0,1]]) {
    terrainDetail(g,new T.Vector3(0,distance,0));
    expect(g.drawRange.start).toBe(start);
    expect(wireBand(mesh)).toBe(band);
    expect(g.drawRange.start+g.drawRange.count).toBe([full,horizon,indices.length][band-1]);
  }
  // A middle range might not be possible on very rough patches.
  g.userData.horizon=full;
  terrainDetail(g,new T.Vector3(55,0,0));
  expect(g.drawRange).toEqual({start:0,count:full});
});

it("selects adaptive detail from the nearest patch edge and each cut's measured error", async () => {
  const recipe=normalize({seed:7,terrain:{heightMm:0}});
  const source=hillGrid(recipe,{x:0,z:0,span:32,edges:[1,1,1,1]});
  const paint=new Uint8Array(source.wear.length*8);
  const levels=await terrainLevels(source,paint,32);
  const full=source.indices.length, horizon=levels.horizon!;
  expect(levels.cutVertices).toEqual([new Set(levels.indices.slice(full,horizon)).size,new Set(levels.indices.slice(horizon)).size]);
  expect(levels.errors![0]).toBeLessThan(.01);
  expect(levels.errors![1]).toBeLessThan(.03);
  expect(horizon-full).toBeLessThan(full*.16);
  const g=terrainMesh("0,0,0/32",{
    ...source, ...levels, fullCount:full, paint, worn:false, bounds:[0,4,0,32,4,32],
  },recipe.grid,new T.MeshBasicMaterial()).geometry;
  // Look along an edge. The centre is much further away than the nearest
  // point, while the bounding sphere overestimates the patch's thickness.
  function start(distance:number) {
    terrainDetail(g,new T.Vector3(32,4+distance,32));
    return g.drawRange.start;
  }
  expect([1,12,14,12,10,38,34,30,1].map(start)).toEqual([0,0,full,full,0,horizon,horizon,full,0]);
  g.userData.errors=[.015,.09];
  expect([14,18,16,15,60,105,92,90,1].map(start)).toEqual([0,full,full,0,full,horizon,horizon,full,0]);
  g.userData.exactPaint=true;
  expect(start(180)).toBe(0);
  expect(g.index!.array.slice(0,full)).toEqual(source.indices);
});

function fixture() {
  const group=new T.Group(), material=new T.MeshStandardMaterial();
  const meshes=new Map<string,TerrainMesh>();
  for(let i=0;i<4;i++){
    const x=i*8,g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute([x,0,0,x,1,0,x+1,0,0,x+1,1,0],3));
    g.setAttribute("normal",new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1],3));
    g.setAttribute("exposureMask",new T.Uint8BufferAttribute([10+i,20+i,30+i,40+i],1,true));
    const weights=new T.InterleavedBuffer(Uint8Array.from({length:32},(_,v)=>v+32*i),8);
    g.setAttribute("landWeights",new T.InterleavedBufferAttribute(weights,4,0,true));
    g.setAttribute("landLayers",new T.InterleavedBufferAttribute(weights,4,4,true));
    g.setIndex([0,1,2,2,1,3,2,1,3]);
    g.setDrawRange(6,3);
    g.computeBoundingBox();
    const mesh=new TerrainMesh(g,material);
    meshes.set(i+",0,0",mesh);
    group.add(mesh);
  }
  group.position.set(1,0,-4);
  group.updateMatrixWorld();
  const eye=(x:number)=>{
    const c=new T.PerspectiveCamera(40,1,.1,20);
    c.position.set(x+1,0,0);
    c.updateMatrixWorld();
    return c;
  };
  const stereo=(x:number,y:number)=>new T.ArrayCamera([eye(x),eye(y)]);
  return {group,meshes,stereo,batch:new TerrainBatches(),vis:new Visibility()};
}

it("packs only patches in either eye, preserving packed material data and exact selected triangles",()=>{
  const {group,meshes,stereo,batch,vis}=fixture();
  const camera=stereo(0,16);
  batch.rebuild(meshes,true);
  batch.begin(group,vis.begin(group,camera));
  const merged=group.getObjectByName("forge-terrain-batch") as T.Mesh;
  const g=merged.geometry;
  expect(merged.visible).toBe(true);
  expect(merged.matrixWorld.equals(group.matrixWorld)).toBe(true);
  expect(g.drawRange.count).toBe(6);
  expect(g.getAttribute("position").count).toBe(12);
  // One index array, the packed attributes and a four-vertex remap.
  expect(batch.stats.bytes).toBe(12*2+12*33+4*2);
  const active=()=>Array.from(g.index!.array.slice(0,g.drawRange.count));
  const positions=()=>active().map(i=>g.getAttribute("position").getX(i));
  const members=merged.userData.members;
  const ids=()=>merged.userData.members.map((m:TerrainMesh)=>[...meshes.values()].indexOf(m));
  expect(positions()).toEqual([1,0,1,17,16,17]);
  expect(ids()).toEqual([0,2]);
  expect(active().map(i=>g.getAttribute("exposureMask").array[i])).toEqual([30,20,40,32,22,42]);
  expect(active().map(i=>g.getAttribute("landLayers").array[8*i+7])).toEqual([23,15,31,87,79,95]);
  expect([...meshes.values()].map(m=>m.visible)).toEqual([false,true,false,true]);
  const version=g.index!.version;
  batch.end();vis.end(group);
  expect([...meshes.values()].every(m=>m.visible)).toBe(true);
  expect(merged.visible).toBe(false);
  batch.begin(group,vis.begin(group,camera));
  expect(g.index!.version).toBe(version);
  batch.end();vis.end(group);
  batch.begin(group,vis.begin(group,stereo(8,24)));
  expect(positions()).toEqual([9,8,9,25,24,25]);
  expect(merged.userData.members).toBe(members);
  expect(ids()).toEqual([1,3]);
  expect(g.index!.version).toBe(version+1);
  batch.end();vis.end(group);
  const all=new T.Frustum();
  batch.begin(group,all);
  expect(positions()).toEqual([1,0,1,9,8,9,17,16,17,25,24,25]);
  expect(ids()).toEqual([0,1,2,3]);
  batch.end();
  batch.begin(group,vis.begin(group,camera));
  expect(positions()).toEqual([1,0,1,17,16,17]);
  expect(ids()).toEqual([0,2]);
  batch.end();vis.end(group);
});

it("prioritizes cheap draws, reclaims unseen packets and trims retained memory on rebuild",()=>{
  const {group,meshes,batch}=fixture();
  const all=new T.Frustum();
  const chunks=new Map<string,TerrainMesh>();
  const dense=(id:number)=>{
    const patches=[...fixture().meshes.values()];
    for(const [i,m] of patches.entries()){
      const indices=new Uint16Array(60000);
      for(let j=0;j<indices.length;j++)indices[j]=j%3;
      m.geometry.setIndex(new T.BufferAttribute(indices,1));
      m.geometry.setDrawRange(0,indices.length);
      m.userData.cluster=id;
      group.add(m);
      chunks.set((id*4+i)+",0,0",m);
    }
    return patches;
  };
  const left=dense(1),right=dense(2);
  // Insert the cheap patches last. Only one dense group fits alongside them.
  for(const [key,m] of meshes)chunks.set(key,m);
  const draw=()=>{
    batch.begin(group,all);
    const hidden=[...meshes.values()].every(m=>!m.visible);
    const selected=[!left[0].visible,!right[0].visible];
    batch.end();
    expect(hidden).toBe(true);
    return selected;
  };
  batch.rebuild(chunks,true);
  draw(); // A slow first upload may defer the next packet by one frame.
  expect(draw()).toEqual([true,false]);
  expect(batch.stats.savedCalls).toBe(6);
  expect(batch.stats.bytes).toBeLessThanOrEqual(512*1024);
  for(const m of left)m.visible=false;
  draw();
  draw();
  expect(batch.stats.savedCalls).toBe(6);
  expect(batch.stats.bytes).toBeLessThanOrEqual(512*1024);
  for(const m of left)m.visible=true;
  expect(draw()).toEqual([false,true]);

  // Extra resident geometry lets both packets fit. Eviction must restore
  // the smaller budget even when both packets are still valid and visible.
  const source=fixture().meshes.get("0,0,0")!;
  source.geometry.setIndex(new T.BufferAttribute(new Uint16Array(3300000),1));
  source.geometry.setDrawRange(0,3300000);
  chunks.set("extra",source);
  batch.rebuild(chunks,true);
  expect(draw()).toEqual([true,true]);
  expect(batch.stats.bytes).toBeGreaterThan(512*1024);
  chunks.delete("extra");
  batch.rebuild(chunks,true);
  expect(batch.stats.bytes).toBeLessThanOrEqual(512*1024);
  expect(draw()).toEqual([true,false]);
});

it("excludes previewed and repainted chunks, evicts stale batches and accounts for temporary memory",()=>{
  const {group,meshes,stereo,batch,vis}=fixture();
  const camera=stereo(0,16);
  batch.rebuild(meshes,true);
  batch.begin(group,vis.begin(group,camera));
  const merged=group.getObjectByName("forge-terrain-batch") as T.Mesh;
  let disposed=false;
  merged.geometry.addEventListener("dispose",()=>disposed=true);
  expect(batch.stats.savedCalls).toBe(1);
  expect(trackedTerrainBytes({bytes:13,terrainBatches:batch.stats})).toBe(13+batch.stats.bytes);
  batch.end();vis.end(group);
  const m=meshes.get("0,0,0")!;
  m.visible=false;
  batch.begin(group,vis.begin(group,camera));
  expect(batch.stats.savedCalls).toBe(0);
  expect(merged.visible).toBe(false);
  batch.end();vis.end(group);
  expect(m.visible).toBe(false);
  m.visible=true;
  m.geometry.userData.exactPaint=true;
  batch.rebuild(meshes,true);
  expect(disposed).toBe(true);
  expect(merged.parent).toBe(null);
  batch.begin(group,vis.begin(group,camera));
  expect(m.visible).toBe(true);
  batch.end();vis.end(group);
  batch.rebuild(meshes,false);
  expect(batch.stats.bytes).toBe(0);
});

it("keeps the original single-tier grouping when tier mixing is disabled",()=>{
  const {group,meshes,batch}=fixture();
  batch.mixTiers=false;
  const [a,b,c,d]=[...meshes.values()];
  b.userData.patchTier=1;
  b.geometry.setDrawRange(0,6);
  c.userData.patchTier=1;
  d.material=new T.MeshBasicMaterial();
  batch.rebuild(meshes,true);
  batch.begin(group,new T.Frustum());
  expect([a.visible,b.visible,c.visible,d.visible]).toEqual([false,false,true,true]);
  expect(wireBand(group.getObjectByName("forge-terrain-batch") as T.Mesh)).toBe(1);
  batch.end();
  b.geometry.userData.exactPaint=true;
  batch.rebuild(meshes,true);
  batch.begin(group,new T.Frustum());
  expect(batch.stats.savedCalls).toBe(0);
  batch.end();
});

it("mixes opaque terrain tiers in one draw and preserves wire colours across partial masks",()=>{
  const {group,meshes,batch}=fixture();
  batch.mixTiers=true;
  const [a,b,c,d]=[...meshes.values()];
  b.userData.patchTier=1;
  b.geometry.setDrawRange(0,6);
  c.userData.patchTier=2;
  d.material=new T.MeshBasicMaterial();
  const preview=new EditorPreview(), scene=new T.Scene();
  const water={sky:new T.Color(),ambient:new T.Color(),sunlight:new T.Vector4()};
  scene.add(group);
  batch.rebuild(meshes,true);
  preview.mode="wire";
  for(const middle of [true,false,true]){
    b.visible=middle;
    batch.begin(group,new T.Frustum());
    expect(batch.stats.savedCalls).toBe(middle?2:1);
    expect([a.visible,b.visible,c.visible,d.visible]).toEqual([false,false,false,true]);
    const packet=group.getObjectByName("forge-terrain-batch") as T.Mesh;
    const g=packet.geometry;
    expect(g.hasAttribute("color")).toBe(false);
    expect(g.drawRange.count).toBe(middle?12:6);
    preview.begin(scene,group,water,[]);
    const tint=g.getAttribute("color");
    const indices=g.index!.array;
    let i=0;
    for(const member of middle?[a,b,c]:[a,c]){
      const color=new T.Color(bands[wireBand(member)][1]);
      for(let j=0;j<member.geometry.drawRange.count;j++){
        const v=indices[i++];
        expect(tint.getX(v)).toBe(Math.fround(color.r));
        expect(tint.getY(v)).toBe(Math.fround(color.g));
        expect(tint.getZ(v)).toBe(Math.fround(color.b));
      }
    }
    preview.end(scene,water);
    expect(g.hasAttribute("color")).toBe(false);
    expect(packet.material).toBe(a.material);
    batch.end();
  }
  b.geometry.userData.exactPaint=true;
  batch.rebuild(meshes,true);
  batch.begin(group,new T.Frustum());
  expect(batch.stats.savedCalls).toBe(1);
  expect(b.visible).toBe(true);
  batch.end();
});

it("retains tier boundaries for blending and depth-independent terrain",()=>{
  for(const flags of [{transparent:true},{blending:T.AdditiveBlending},{depthTest:false},{depthWrite:false}]){
    const {group,meshes,batch}=fixture();
    batch.mixTiers=true;
    let tier=0;
    for(const mesh of meshes.values())mesh.userData.patchTier=tier++;
    Object.assign([...meshes.values()][0].material,flags);
    batch.rebuild(meshes,true);
    batch.begin(group,new T.Frustum());
    expect(batch.stats.savedCalls).toBe(0);
    batch.end();
  }
});

it("keeps small patches together when large neighbors arrive between them",()=>{
  const {group,meshes,batch}=fixture();
  // Three small patches separated by several packets' worth of heavy ones.
  const [a,b,c]=meshes.values();
  const chunks=new Map([["0,0,0",a]]);
  for(let i=0;i<12;i++){
    const m=new TerrainMesh(b.geometry.clone(),a.material);
    m.geometry.setIndex(new T.BufferAttribute(new Uint16Array(60003),1));
    m.geometry.setDrawRange(3,60000);
    if(i===5)chunks.set("2,0,0",b);
    group.add(m);
    chunks.set("dense"+i,m);
  }
  chunks.set("1,0,0",c);
  for(const m of chunks.values())m.userData.cluster=0;
  batch.rebuild(chunks,true);
  for(let i=0;i<3;i++){
    batch.begin(group,new T.Frustum());
    batch.end();
  }
  expect(batch.stats.savedCalls).toBe(5);
  expect(batch.stats.bytes).toBeLessThanOrEqual(512*1024);
});

it("uses a smaller distant mesh in the reduced-eye trial while keeping the full surface, seams and marks",async()=>{
  const r=normalize({seed:7,terrain:{heightMm:0}});
  const source=hillGrid(r,{x:0,z:0,span:16,edges:[.5,.5,.5,.5]});
  for(let i=0;i<source.wear.length;i++){
    const x=source.positions[3*i],z=source.positions[3*i+2];
    source.positions[3*i+1]=3+.28*Math.sin(x)*Math.cos(z);
  }
  const paint=new Uint8Array(source.wear.length*8);
  paint[451*8+5]=255;paint[452*8+6]=96;source.wear[432]=255;
  const full=source.indices.length;
  const base=await terrainLevels(source,paint,16);
  const trial=await terrainLevels(source,paint,16,true,true);
  expect(base.reducedTerrain).toBeUndefined();
  expect(trial.reducedTerrain).toBe(true);
  expect(trial.errors![0]).toBeLessThanOrEqual(.055);
  expect(trial.errors![1]).toBeLessThanOrEqual(.16);
  expect(await terrainLevels(source,paint,16,false,true)).toEqual(await terrainLevels(source,paint,16,false));
  expect(trial.indices.length).toBeLessThan(base.indices.length);
  expect(trial.indices.slice(0,full)).toEqual(source.indices);
  for(const cut of [trial.indices.slice(full,trial.horizon),trial.indices.slice(trial.horizon)]){
    const points=new Set(cut);
    for(const v of [432,451,452])expect(points.has(v)).toBe(true);
    for(let i=0;i<33;i++)for(const v of [i,i+33*32,i*33,i*33+32])expect(points.has(v)).toBe(true);
  }
  const g=terrainMesh("0,0,0/16",{...source,...trial,fullCount:full,paint,worn:false,
    bounds:[0,2,0,16,4,16]},r.grid,new T.MeshLambertMaterial()).geometry;
  expect(trial.horizon).toBeGreaterThan(full);
  const at=(distance:number)=>{
    terrainDetail(g,new T.Vector3(-distance,3,5),2,true);
    return g.drawRange.start;
  };
  expect(at(10)).toBe(0);
  expect(at(14)).toBe(0);
  expect(at(24)).toBe(full);
  expect(at(14)).toBe(full);
  expect(at(12)).toBe(0);
  expect(at(47)).toBe(trial.horizon);
  expect(at(9)).toBe(0);
  g.userData.exactPaint=true;
  expect(at(100)).toBe(0);
});
