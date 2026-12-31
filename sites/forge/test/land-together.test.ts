import * as T from "three";
import { expect, it } from "vitest";
import { TerrainBatches, terrainMesh } from "../src/terrain-batches.js";

it("uses leftover space for neighbors without bringing a hidden patch or a changed cut along",()=>{
  const group=new T.Group(), material=new T.MeshLambertMaterial();
  const batch=new TerrainBatches(), chunks=new Map<string,T.Mesh>();
  for(let n=0;n<11;n++){
    const positions=new Float32Array(3*1100);
    for(let i=0;i<1100;i++)positions[3*i]=n;
    const m=terrainMesh(n+",0,0",{
      positions,normals:new Float32Array(3300),indices:Uint16Array.from({length:3600},(_,i)=>i%1100),
      fullCount:600,paint:new Uint8Array(8800),wear:new Uint8Array(1100),worn:false,bounds:[n,0,-15,n+1,1,-14],
    },{cellMm:250,chunkCells:32,fieldEncoding:"i16-mm-v1"},material);
    m.userData.cluster="same";
    m.geometry.setDrawRange(600,3000);
    group.add(m);chunks.set(String(n),m);
  }
  const eyes=new T.ArrayCamera([new T.PerspectiveCamera(),new T.PerspectiveCamera()]);
  const view=new T.Frustum();
  view.planes[0].setComponents(1,0,0,-1.5);
  batch.rebuild(chunks,true);
  batch.begin(group,view,eyes);
  const visible=()=>group.children.filter(m=>m.visible && m.name==="forge-terrain-batch") as T.Mesh[];
  expect(visible()).toHaveLength(1);
  const p=visible()[0].geometry;
  const xs=new Set(p.attributes.position.array.filter((_,i)=>!(i%3)));
  expect(xs.has(0)).toBe(false);
  expect(xs.size).toBeGreaterThan(1);
  expect(batch.stats.bytes).toBeLessThanOrEqual(512*1024);
  expect(p.drawRange.count).toBe(xs.size*3000);
  batch.end();
  expect([...chunks.values()].every(m=>m.visible)).toBe(true);
  for(const x of xs)chunks.get(String(x))!.geometry.setDrawRange(0,600);
  batch.begin(group,view,eyes);
  expect(visible().every(m=>m.geometry!==p)).toBe(true);
  for(const x of xs)expect(chunks.get(String(x))!.visible).toBe(true);
  batch.end();
  batch.rebuild(chunks,false);
  expect(batch.stats.bytes).toBe(0);
});
