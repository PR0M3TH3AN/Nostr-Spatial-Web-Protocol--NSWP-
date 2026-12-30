import {Group,PerspectiveCamera} from "three";
import {expect,it} from "vitest";
import {original} from "../src/catalog.js";
import {blendFragmentPars,blendFragment} from "../src/level-blend.js";
import {Planting,treeBudget,treeCount} from "../src/planting.js";
import {prepareRoots} from "../src/prepared-roots.js";
import {buildPlant} from "../src/tree-worker.js";
import {Wind} from "../src/wind.js";
import type {Plant} from "../src/voxel/studio.js";

it("adds no sampler to either plant material",()=>{
  expect(blendFragmentPars+blendFragment).not.toMatch(/sampler|texelFetch/);
});

it("counts both sides of a change, including cheap middle shapes and closer look",()=>{
  const plants:Plant[]=Array.from({length:81},(_,i)=>({kind:"treeA",form:{model:3,fixed:1},x:(i%9-4)*20,z:-Math.floor(i/9)*20}));
  const p=new Planting(new Group(),new Wind()),camera=new PerspectiveCamera();
  p.apply(plants,()=>0,original,()=>true);
  const [{key,form}]=prepareRoots(plants,()=>0,()=>true,original).designs;
  const sample=buildPlant({key,kind:"treeA",form});
  // Even inexpensive designs take a slot. Keep the real vertices and a subset of the faces.
  sample.shape.index=sample.shape.index.slice(0,3000);
  sample.middle!.index=sample.middle!.index.slice(0,900);
  p.generated.add(key,sample);
  let peak=0,triangles=0,calls=0;
  for(const zoom of [1,4,1])for(const z of [120,76,63,42,32,12,1,12,32,42,63,76,120]){
    camera.position.set(0,1.6,z);camera.updateMatrixWorld();
    p.closer=zoom;
    p.viewer(0,z,false,1.6,undefined,1/72,camera);
    let slots=0,cost=0,batches=0;
    for(const m of p.batches.values())if(m.visible&&m.count&&m.geometry.drawRange.count){
      batches++;
      if(m.userData.detail){slots+=m.count;cost+=m.count*m.geometry.index!.count/3;}
    }
    peak=Math.max(peak,slots);triangles=Math.max(triangles,cost);calls=Math.max(calls,batches);
  }
  console.log({peak,triangles,calls});
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThanOrEqual(treeCount);
  expect(triangles).toBeLessThanOrEqual(treeBudget);
  expect(calls).toBeLessThanOrEqual(3);
});
