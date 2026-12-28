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

it("uses the stereo centre to rank equally close trees and keeps both levels of every blend inside the triangle budget",()=>{
  const plants=Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12;
    return {kind:"treeA" as const,x:Math.round(9000*Math.cos(a)),z:Math.round(9000*Math.sin(a)),form:{fixed:1}};
  });
  const {key}=prepareRoots(plants,undefined,()=>true,original).designs[0];
  const sample=buildPlant({key,kind:"treeA",form:{model:3}});
  // At a controlled near cost a few of them have room.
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
    expect(near.count).toBeGreaterThan(0);
    const visible=[...p.batches.values()].filter(b=>b.visible&&b.userData.detail);
    expect(visible.reduce((n,b)=>n+b.count*b.geometry.index!.count/3,0)).toBeLessThanOrEqual(treeBudget);
    for(let i=0;i<near.count;i++)expect(near.instanceMatrix.array[i*16+14]*Math.cos(yaw)).toBeLessThan(-4);
  }
},20000);

it("keeps volume through the intermediate range and switches back to cards on request",()=>{
  const plants=[{kind:"treeA" as const,x:0,z:0,form:{fixed:1,model:37}}];
  const {key,form}=prepareRoots(plants,undefined,()=>true,original).designs[0];
  const sample=buildPlant({key,kind:"treeA",form});
  const p=new Planting(new Group(),new Wind());
  p.apply(plants,undefined,original,()=>true);
  p.generated.add(key,sample);
  const tier=(z:number)=>{
    p.viewer(0,z,false);
    const visible=[...p.batches.values()].filter(b=>b.visible).map(b=>b.userData.detail);
    return visible.length>1?visible.sort().join("+"):visible[0];
  };
  expect(tier(5)).toBe(2);
  expect(tier(40)).toBe(1);
  const mid=p.batches.get(key+"@middle")!;
  expect(mid.material).toBe(p.batches.get(key+"@shape")!.material);
  expect(mid.geometry.index!.count/3).toBeLessThanOrEqual(1750);
  expect(mid.geometry.index!.count/3).toBeGreaterThan(500);
  expect(tier(32)).toBe("1+2");
  expect(tier(40)).toBe(1);
  // The same going and coming back.
  expect(tier(65)).toBe("0+1");
  expect(tier(85)).toBe(0);
  expect(tier(65)).toBe("0+1");
  expect(tier(40)).toBe(1);
  p.middleLOD=false;
  expect(tier(40)).toBe(0);
  p.middleLOD=true;
  expect(tier(40)).toBe(1);
  expect(p.batches.get(key+"@middle")).toBe(mid);
  p.lowPoly=true;
  expect(tier(5)).toBe(0);
  expect(tier(40)).toBe(0);
  p.apply([],undefined,original,()=>true);
  expect(p.batches.size).toBe(0);
},15000);

it("retains full crowns, avoids open leaf patches, and draws inexpensive plants through the middle band",()=>{
  for(const [kind,model] of [["treeA",37],["plantA",392],["plantB",125]] as const){
    const result=buildPlant({key:kind,kind,form:{model}});
    const mid=result.middle;
    if(model===125){
      expect(result.shape.index.length/3).toBeLessThanOrEqual(480);
      expect(mid).toBeUndefined();
      continue;
    }
    expect(mid).toBeDefined();
    expect(mid!.index.length/3).toBeLessThanOrEqual(model===37?1750:480);
    const leaf=mid!.index.filter(i=>mid!.uv[i*2+1]<0);
    expect(leaf.length/3).toBeGreaterThan(model===37?800:300);
    expect(mid!.index.every(i=>i<mid!.position.length/3)).toBe(true);
    for(let i=0;i<mid!.index.length;i+=3){
      const blade=(j:number)=>mid!.uv[mid!.index[i+j]*2+1]<0;
      if(blade(0)!==blade(1)||blade(1)!==blade(2))throw Error("A triangle crosses the atlas seam");
    }
  }
},15000);
