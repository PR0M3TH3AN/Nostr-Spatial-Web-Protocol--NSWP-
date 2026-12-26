import { expect, it } from "vitest";
import { highlands,highlandGroves } from '../src/highlands.js';
import { generatePatch, terrainPlan, tilePlan, nextFocus } from "../src/voxel/residency.js";
import { normalize } from "../src/voxel/recipe.js";
import { hillsHeight, chunkField, fieldReader } from "../src/voxel/field.js";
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
    if(side===320) expect(checked(r)).toEqual(r);
    else expect(()=>checked(r)).toThrow(/grid/);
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

it("keeps head jitter inside the same focus on either axis",()=>{
  const origin=nextFocus(0,0);
  expect(nextFocus(5.9,-5.9,origin)).toBe(origin);
  const moved=nextFocus(6,-5,origin);
  expect(moved).toEqual({x:8,z:0});
  expect(nextFocus(3,5,moved)).toBe(moved);
  expect(nextFocus(-159,159,moved)).toEqual({x:-160,z:160});
});

it("keeps village water and cave layers across visits and admits the 320 m grid",()=>{
  const r=highlands(), initial=tilePlan(r,[nextFocus(0,0)]), edge=tilePlan(r,[nextFocus(149,-143)]);
  expect(checked(r)).toEqual(r);
  expect(()=>checked(landscape(336))).toThrow(/grid/);
  for(const plan of [initial,edge]) {
    for(const key of ["-1,0,-1","-1,-1,-1","-1,1,-3","12,0,8","12,1,8","12,2,8"]) {
      expect(plan.get(key)?.span,key).toBe(8);
    }
    expect(plan.size).toBeLessThan(800);
  }
  const there=(plan:typeof edge)=>[...plan.values()].filter(t=>t.x===144 && t.z===-144).map(t=>t.span);
  expect(there(edge)).toEqual([8]);
  expect(there(initial)).not.toContain(8);
  const extra=[...edge.keys()].filter(k=>!initial.has(k));
  expect(extra.length).toBeGreaterThan(0);
  expect(extra.length).toBeLessThan(150);
  expect([...initial]).toEqual([...tilePlan(highlands(),[nextFocus(0,0)])]);
  const groves=highlandGroves();
  expect(groves.flat().length).toBeGreaterThan(900);
  expect(groves.every(g=>g.length<=96 && g.every(p=>Math.abs(p.x)<160000 && Math.abs(p.z)<160000))).toBe(true);
});

it("keeps a continuous walkable passage through the southeast ridge",()=>{
  const field=fieldReader(highlands());
  let prior=3750;
  for(let z=56000;z<=84000;z+=250) {
    const x=101000+Math.round(Math.max(0,z-58000)/9);
    let y=7800;
    while(y>0&&field(x,y,z)>0)y-=50;
    expect(y).toBeGreaterThan(0);
    expect(Math.abs(y-prior)).toBeLessThan(600);
    expect(field(x,y+1700,z)).toBeGreaterThan(250);
    if(z===70000)expect(field(x,11000,z)).toBeLessThan(0);
    prior=y;
  }
});

it("keeps the waterfall channel submerged through the transition to the lake",()=>{
  const field=fieldReader(highlands());
  const river=highlands().studio!.marks!.find(m=>m.kind==="river")!;
  for(let j=1;j<river.points.length;j++) {
    const [x,z,h]=river.points[j-1], [u,v,w]=river.points[j];
    for(let step=0;step<=24;step++){
      const t=step/24;
      expect(field.top(Math.round(x+t*(u-x)),Math.round(z+t*(v-z)))).toBeLessThan(h+t*(w-h)-200);
    }
  }
});
