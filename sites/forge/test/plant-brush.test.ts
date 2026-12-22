import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { flora } from "../src/flora.js";
import type { Seed } from "../src/planting.js";

function garden() {
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.tool="plant";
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
  const gap=1000*flora.pine.spacing;
  const separated=grove.every((p,i)=>grove.every((q,j)=>j>=i || (p.x-q.x)**2+(p.z-q.z)**2>=gap**2));
  expect(separated).toBe(true);
  const kept=dab(b,"erase",11000);
  expect(kept).toEqual(grove.filter(p=>p.x**2+p.z**2>11000**2));
  const restored=dab(b,"pine",31000);
  const keys=(plants:typeof grove)=>plants.map(p=>65536*p.x+p.z).sort((a,b)=>a-b);
  expect(keys(restored)).toEqual(keys(grove));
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
  const all=dab(b,"grass",250,-32,-32);
  expect(all.at(-1)).toEqual({kind:"grass",x:-32000,z:-32000});
  expect(dab(b,"erase",250,-32,-32)).toHaveLength(2);
  expect(dab(b,"pine",250,-32,-32)).toHaveLength(3);
});
