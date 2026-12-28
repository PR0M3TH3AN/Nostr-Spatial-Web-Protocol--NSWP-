import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { flora, realScale } from "../src/flora.js";
import type { Seed } from "../src/planting.js";

// Saplings, a fifth of a real one, so a brush holds hundreds.
function garden(size=20) {
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.tool="plant";
  b.plantScale=size;
  b.terrain=()=>4000;
  return b;
}
function dab(b:Blockout,seed:Seed,radius:number,x=0,z=0){
  b.seed=seed;
  b.plantRadius=radius;
  b.begin(new Vector3(x,4,z));
  b.apply(b.finishDrag());
  return b.state.plants ?? [];
}

it("paints hundreds of evenly separated pines and replaces only those erased",()=>{
  const b=garden();
  const grove=dab(b,"pine",31000);
  expect(grove.length).toBeGreaterThan(400);
  const gap=10*flora.pine.spacing*realScale("pine",20);
  const separated=grove.every((p,i)=>grove.every((q,j)=>j>=i || (p.x-q.x)**2+(p.z-q.z)**2>=gap**2));
  expect(separated).toBe(true);
  const kept=dab(b,"erase",11000);
  expect(kept).toEqual(grove.filter(p=>p.x**2+p.z**2>11000**2));
  const restored=dab(b,"pine",31000);
  const keys=(plants:typeof grove)=>plants.map(p=>65536*p.x+p.z).sort((a,b)=>a-b);
  expect(keys(restored)).toEqual(keys(grove));
});

it("stands full-sized pines as far apart as they are taller",()=>{
  const grove=dab(garden(100),"pine",31000), gap=10*flora.pine.spacing*flora.pine.real;
  expect(grove.length).toBeGreaterThan(15);
  expect(grove.every((p,i)=>p.scale===flora.pine.real && grove.every((q,j)=>j>=i || Math.hypot(p.x-q.x,p.z-q.z)>=gap))).toBe(true);
});

it("checks adjacent cells across drags and treats grass as a separate layer",()=>{
  const b=garden();
  b.seed="pine";
  b.plantRadius=250;
  b.begin(new Vector3(-32,4,-32));
  for(const x of [-30.21,-30.2,-29,-28.4,32]) b.move(new Vector3(x,4,-32));
  const planted=b.finishDrag();
  b.apply(planted);
  expect(planted.plants!.map(p=>p.x)).toEqual([-32000,-29000,32000]);
  b.plantScale=100;
  const all=dab(b,"grass",250,-32,-32);
  expect(all.at(-1)).toEqual({kind:"grass",x:-32000,z:-32000,scale:realScale("grass")});
  b.plantScale=20;
  expect(dab(b,"erase",250,-32,-32)).toHaveLength(2);
  expect(dab(b,"pine",250,-32,-32)).toHaveLength(3);
});

it("places one editable Tree Gen specimen even with a very wide brush",()=>{
  const b=garden(100);
  b.singlePlant=true;
  const plants=dab(b,"treeZ",31000,2,3);
  expect(plants).toHaveLength(1);
  expect(b.selectedPlant).toMatchObject({x:2000,z:3000,kind:"treeZ",form:{fixed:1}});
  expect(b.singlePlant).toBe(false);
});

it("keeps the original default spacing and makes a denser brush on demand",()=>{
  const normal=garden(100), dense=garden(100);
  dense.plantDensity=180;
  expect(dab(dense,"pine",26000).length).toBeGreaterThan(dab(normal,"pine",26000).length);
});

it("can place an older pine individually and duplicate its shape",()=>{
  const b=garden(100);
  b.singlePlant=true;
  b.copyPlant={lean:20};
  expect(dab(b,"pine",5000)).toMatchObject([{kind:"pine",form:{lean:20}}]);
  expect(b.copyPlant).toBeUndefined();
});
