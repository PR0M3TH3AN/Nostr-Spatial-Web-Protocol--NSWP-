// sh scripts/heavy.sh node --import tsx sites/forge/bench-terrain.mjs
// CPU-side submission counts with the complete Bellwater recipe. No browser,
// GPU, network, shadow redraw or device FPS estimates in this comparison.
import assert from "node:assert/strict";
import * as T from "three";
import {stressWorld640} from "./src/stress640.ts";
import {tilePlan} from "./src/voxel/residency.ts";
import {terrainDetail} from "./src/detail.ts";
import {Visibility} from "./src/visibility.ts";
import {terrainMesh,TerrainBatches} from "./src/terrain-batches.ts";

const recipe=stressWorld640();
const patches=Object.fromEntries(tilePlan(recipe,[{x:0,z:0}]));
const meshes=new Map(), material=new T.MeshBasicMaterial(), group=new T.Group();
let extraIndexBytes=0;
globalThis.self={
  postMessage({key,mesh,error}){
    if(error)throw Error(error);
    if(!mesh)return;
    const chunk=terrainMesh(key,mesh,recipe.grid,material);
    group.add(chunk);
    meshes.set(key,chunk);
    if(mesh.horizon)extraIndexBytes+=(mesh.indices.length-mesh.horizon)*mesh.indices.BYTES_PER_ELEMENT;
  },
};
await import("./src/voxel/worker.ts");
await self.onmessage({data:{job:1,recipe,keys:Object.keys(patches),patches}});
delete globalThis.self;
group.updateMatrixWorld();
assert.ok(meshes.size>300);

for(const overview of [true,false]){
  const camera=new T.PerspectiveCamera(95,1,.05,2000);
  camera.position.set(0,overview?860:5.6,0);
  camera.lookAt(0,4,-10);
  camera.updateMatrixWorld();

  const visibility=new Visibility(), batches=new TerrainBatches();
  const view=visibility.begin(group,camera,overview?Infinity:130);
  let previousCalls=0, previousTriangles=0, triangles=0;
  for(const mesh of meshes.values()){
    const g=mesh.geometry;
    const {fullCount,horizon}=g.userData;
    // Start both runs at the same position with cold distance hysteresis.
    g.setDrawRange(0,fullCount);
    terrainDetail(g,camera.position);
    if(!mesh.visible||!mesh.intersectsFrustum(view))continue;
    previousCalls++;
    triangles+=g.drawRange.count/3;
    const mid=(horizon??g.index.count)-fullCount;
    previousTriangles+=(mid && g.drawRange.start ? mid : fullCount)/3;
  }
  batches.rebuild(meshes,true);
  let calls;
  for(let i=0;i<120;i++){
    batches.begin(group,view);
    let drawn=0;
    calls=0;
    for(const m of group.children)if(m.visible&&(!m.frustumCulled||m.intersectsFrustum(view))){
      calls++;
      drawn+=m.geometry.drawRange.count/3;
    }
    assert.equal(drawn,triangles);
    assert.equal(previousCalls-calls,batches.stats.savedCalls);
    batches.end();
  }
  assert.ok(calls<previousCalls*.5);
  assert.ok(triangles<previousTriangles);
  assert.ok(batches.stats.bytes<=12*1024*1024);
  console.log(JSON.stringify({view:overview?"overview":"on-foot",previousCalls,calls,previousTriangles,
    triangles,extraIndexBytes,batchBytes:batches.stats.bytes}));
  batches.rebuild(meshes,false);
  visibility.end(group);
}
