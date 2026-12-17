import { expect, it } from "vitest";
import { generatePatch, terrainPlan } from "../src/voxel/residency.js";
import { normalize } from "../src/voxel/recipe.js";
import { hillsHeight, chunkField } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { checked } from "../src/library.js";

const landscape = (side:number) => {
  const m=side*500;
  return normalize({seed:7,boundsMm:[-m,-8000,-m,m,24000,m]});
};
for (const side of [64,128,160,320]) it("covers "+side+" m once and pins remote edits and the brush",()=>{
  const r=landscape(side);
  const x=side/2-4;
  const plan=terrainPlan(r,[{x:-x,z:-x},{x,z:0,radius:4}]);
  const cells=new Map<string,number>();
  for (const p of plan) for (let i=0;i<p.span;i+=8) for (let j=0;j<p.span;j+=8) {
    const key=[p.x+i,p.z+j].join();
    if (cells.has(key)) throw Error("overlap");
    cells.set(key,p.span);
  }
  expect(cells.size).toBe((side/8)**2);
  for (let x=-side/2;x<side/2;x+=8) for (let z=-side/2;z<side/2;z+=8) {
    const span=cells.get([x,z].join())!;
    if (!span || [cells.get([x-8,z].join()),cells.get([x,z-8].join())].some(v=>v && (span>2*v || v>2*span)))
      throw Error("unbalanced");
  }
  expect(cells.get([-side/2,-side/2].join())).toBe(8);
  expect(cells.get([side/2-8,0].join())).toBe(8);
  if (side>64) {
    expect(()=>checked(r)).toThrow(/grid/);
    expect(plan.length).toBeLessThan(cells.size);
  }
});

it("keeps a remote cave identical to the original mesher",()=>{
  const r=normalize({...landscape(320),edits:[{id:1,op:"dig",radiusMm:1000,pointsMm:[[124000,1600,-114000]]}]});
  const p=terrainPlan(r,[{x:-132,z:128}]).find(p=>p.x===120 && p.z===-120)!;
  expect(p.span).toBe(8);
  const m=generatePatch(r,p)[0];
  const full=meshChunk(chunkField(r,{cx:15,cy:0,cz:-15}),250);
  expect(m.positions).toEqual(full.positions);
  expect(m.normals).toEqual(full.normals);
  expect(m.indices).toEqual(full.indices);
});

it("places both sides of a mixed edge on a common profile, including negative coordinates",()=>{
  const r=landscape(320);
  const plan=terrainPlan(r,[{x:-117,z:-128}]);
  let samples=0;
  for (const p of plan) {
    const index=p.edges.findIndex(e=>e>p.span/32);
    if (index<0) continue;
    const step=p.edges[index], a=generatePatch(r,p)[0].positions;
    for (let i=0;i<a.length;i+=3) {
      const x=a[i],z=a[i+2];
      if (![x===p.x,x===p.x+p.span,z===p.z,z===p.z+p.span][index]) continue;
      const u=index<2?z:x,start=Math.floor(u/step)*step;
      const h=(v:number)=>hillsHeight(r,(index<2?x:v)*1000,(index<2?v:z)*1000)/1000;
      const expected=h(start)+(h(start+step)-h(start))*(u-start)/step;
      if (Math.abs(a[i+1]-expected)>.00001) throw Error("edge mismatch");
      samples++;
    }
  }
  expect(samples).toBeGreaterThan(128);
});
