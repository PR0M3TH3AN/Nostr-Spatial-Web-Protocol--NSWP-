import { expect,it } from "vitest";
import { Group, PerspectiveCamera } from "three";
import { original } from "../src/catalog.js";
import { Planting,treeBudget } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { prepareRoots } from "../src/prepared-roots.js";
import { buildPlant } from "../src/tree-worker.js";
import { takePictures } from "../src/plant-card.js";

it("uses the near plant's repeated bark and negative leaf coordinates without crushing dark paint",()=>{
  // One upright sheet seen from the east. Each corner has the same UV.
  const data=Uint8Array.from([
    255,0,0,255,   0,255,0,255,
    0,0,255,255,   255,0,255,255,
    5,12,23,255,   255,255,0,255,
    0,255,255,255, 121,42,75,255
  ]);
  function centre(u:number,v:number){
    const card=takePictures({
      position:[0,-1,-1,0,1,-1,0,1,1,0,-1,1],
      index:[0,1,2,0,2,3],
      color:new Float32Array(12).fill(1),uv:[u,v,u,v,u,v,u,v]
    },{data,width:2,height:4,cut:.4,treeAtlas:true},32,{under:1,fall:1});
    const [x,y,w,h]=card.rows[0];
    const k=4*(Math.floor((x+w*.5)*card.width)+card.width*Math.floor((y+h*.5)*card.height));
    return [...card.data.slice(k,k+4)];
  }
  // Vertical wood carries a 0.9 light factor. Autumn paint uses the leaf
  // lighting curve regardless of how much red its vertex tint contains.
  expect(centre(3.75,73.75)).toEqual([243,0,243,255]);
  expect(centre(.25,-.251)).toEqual([5,12,23,255]);
  expect(centre(.75,-.751)).toEqual([121,42,75,255]);
});

it("uses the stereo centre to rank equally close trees and keeps replacement fades inside the triangle budget",()=>{
  const plants=Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12;
    return {kind:"treeA" as const,x:Math.round(9000*Math.cos(a)),z:Math.round(9000*Math.sin(a)),form:{fixed:1}};
  });
  const {key}=prepareRoots(plants,undefined,()=>true,original).designs[0];
  const sample=buildPlant({key,kind:"treeA",form:{model:3}});
  // A controlled near cost leaves room for exactly six trees.
  sample.shape.index=new Uint16Array(8000*3);
  const p=new Planting(new Group(),new Wind());
  p.apply(plants,undefined,original,()=>true);
  p.generated.add(key,sample);
  const camera=new PerspectiveCamera();
  for(const yaw of [0,Math.PI]){
    camera.rotation.y=yaw;
    camera.updateMatrixWorld();
    p.viewer(0,0,false,1.6,undefined,.01,camera);
    const near=p.batches.get(key+"@shape")!;
    expect(near.count).toBe(Math.floor(treeBudget/8000));
    for(let i=0;i<near.count;i++)expect(near.instanceMatrix.array[i*16+14]*Math.cos(yaw)).toBeLessThan(-4);
  }
},20000);
