// sh scripts/heavy.sh node --import tsx sites/forge/bench-scaling.mjs
// Headless CPU experiments. Counts do not predict device frame rate.
import assert from "node:assert/strict";
import {gzipSync} from "node:zlib";
import * as T from "three";
import {forestIndex} from "./src/hierarchy.ts";
import {highlands} from "./src/highlands.ts";
import {terrainPlan, generatePatch, streamedPlan} from "./src/voxel/residency.ts";
import {BrushCache,chunkField,candidateChunks} from "./src/voxel/field.ts";
import {meshChunk} from "./src/voxel/mc.ts";
import {normalize} from "./src/voxel/recipe.ts";
import {checkBudget} from "./src/library.ts";

function measure(read) {
  const start=performance.now(), result=read();
  return {ms:+(performance.now()-start).toFixed(2),result};
}
function geometry(parts) {
  let chunks=0, triangles=0, bytes=0;
  for (const m of parts) {
    if (!m.indices.length) continue;
    chunks++;
    triangles+=m.indices.length/3;
    for(const buf of [m.positions,m.normals,m.indices,m.wear]) bytes+=buf.byteLength;
  }
  return {chunks,triangles,bytes};
}
function* full(r) {
  for(const c of candidateChunks(r)) yield meshChunk(chunkField(r,c),250);
}
function* adaptive(r) {
  for(const p of terrainPlan(r,[{x:0,z:0}])) yield* generatePatch(r,p);
}
for (const side of [64,128,160,320]) {
  const m=side*500;
  const r=normalize({seed:7,boundsMm:[-m,-8000,-m,m,24000,m]});
  const fixed=measure(()=>geometry(full(r)));
  const variable=measure(()=>geometry(adaptive(r)));
  assert(variable.result.triangles<=fixed.result.triangles);
  console.log(JSON.stringify({side,fixed,variable}));
}
// Same seed, edits, authored layers and placement of the camera. Time only
// terrain generation here. The browser trial measures the complete scene.
{
  const r=highlands();
  const fixed=measure(()=>geometry(full(r)));
  const variable=measure(()=>geometry(adaptive(r)));
  assert(variable.result.triangles < fixed.result.triangles);
  console.log(JSON.stringify({scene:"Bellwater Pass",fixed,variable}));
}
// A volume at every 32 m centre previously pinned all 1,600 columns.
{
  const edits=[];
  for(let x=-144;x<=144;x+=32)for(let z=-144;z<=144;z+=32)
    edits.push({id:edits.length+1,op:"add",radiusMm:2400,pointsMm:[[x*1000,4200,z*1000]]});
  const r=normalize({seed:7,boundsMm:[-160000,-8000,-160000,160000,24000,160000],edits});
  const focus={x:0,z:0}, plan=terrainPlan(r,[focus]);
  const load=streamedPlan(r,focus,undefined,[],true);
  const shift=streamedPlan(r,{x:8,z:0},load.tiles,[],false);
  const fixed=measure(()=>geometry(full(r)));
  const variable=measure(()=>geometry(adaptive(r)));
  assert(variable.result.triangles < fixed.result.triangles/3);
  console.log(JSON.stringify({scene:"100 dispersed volumes",columns:plan.length,
    exact:plan.filter(p=>p.span===8).length,initialJobs:load.keys.length,
    movedJobs:shift.keys.length,fixed,variable}));
}
for (const scatter of [false,true]) {
  const profile={curve:"round",core:10,height:400,noise:0,scale:2000};
  const edits=Array.from({length:1030},(_,j)=>{
    const z=scatter?Math.round(12000*Math.sin(j*2.4)):2000;
    const x=Math.round(5000*Math.cos(1.123*j));
    return {id:j+1,op:j%2?"dig":"add",radiusMm:4000,profile,
      pointsMm:Array.from({length:33},(_,i)=>[x-16000+i*1000,4000,z])};
  });
  const r=normalize({seed:7,edits});
  checkBudget(r,true);
  const key={cx:0,cy:0,cz:0};
  const cache=new BrushCache();
  const reference=measure(()=>chunkField(r,key));
  const cold=measure(()=>cache.prepare(r)(key));
  assert.deepEqual(cold.result.values,reference.result.values);
  const warm=Array.from({length:7},()=>{
    const sample=measure(()=>cache.prepare(r)(key));
    assert.deepEqual(sample.result.values,reference.result.values);
    return sample.ms;
  }).sort((a,b)=>a-b);
  console.log({scatter,strokes:edits.length,recipeBytes:JSON.stringify(r).length,
    gzipBytes:gzipSync(JSON.stringify(r)).length,referenceMs:reference.ms,coldMs:cold.ms,warmMedianMs:warm[3]});
}
const plants=Array.from({length:12000},(_,id)=>({
  id, model:id%6?"fern":"oak", material:"leaf",
  bounds:new T.Sphere(new T.Vector3((id%120-60)*2.6,2,(Math.floor(id/120)-50)*3.2),id%6?1:5)
}));
const select=forestIndex(plants);
for(const yaw of [0,Math.PI/4,Math.PI,Math.PI*1.5]) {
  const eye=new T.Sphere(new T.Vector3(0,1.7,0),.032);
  const eyes=[-.032,.032].map(x=>{
    const c=new T.PerspectiveCamera(90,1,.05,500);
    c.position.copy(eye.center); c.position.x=x; c.rotation.y=yaw; c.updateMatrixWorld();
    return c;
  });
  const view=new T.FrustumArray().setFromArrayCamera(new T.ArrayCamera(eyes));
  const {selected,cellTests,itemTests,groups}=select(view,eye);
  assert.deepEqual([...groups.values()].flat().sort((a,b)=>a-b),plants.filter(p=>view.intersectsSphere(p.bounds)).map(p=>p.id));
  console.log({yaw,total:plants.length,selected,cellTests,itemTests,batches:groups.size});
}
