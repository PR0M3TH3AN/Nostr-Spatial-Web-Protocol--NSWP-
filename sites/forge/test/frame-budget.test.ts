import { expect, it } from "vitest";
import * as T from "three";
import { FrameBudget } from "../src/frame-budget.js";
import { terrainDetail } from "../src/detail.js";

function run() {
  const b=new FrameBudget();
  let now=100;
  b.frame(now);
  return {b,feed(n:number,gap:number,hz?:number){
    for(let i=0;i<n;i++)b.frame(now+=gap,hz);
  }};
}

it("keeps full quality for isolated upload spikes, pauses and lower refresh rates",()=>{
  const {b,feed}=run();
  for(let i=0;i<8;i++){feed(30,14);feed(1,102);}
  feed(100,19,60);
  feed(20,300);
  expect(b.level).toBe(0);
  expect(b.pressure).toBe(0);
});

it("requires sustained misses, eases effects and takes longer to restore detail",()=>{
  const {b,feed}=run();
  feed(18,28);
  expect(b.level).toBe(0);
  feed(18,28);
  expect(b.level).toBe(1);
  expect(b.pressure).toBe(0);
  feed(1,28);
  expect(b.pressure).toBeCloseTo(.035);
  feed(65,28);
  expect(b.level).toBe(2);
  expect(b.pressure).toBe(1);
  feed(160,14);
  expect(b.level).toBe(2);
  feed(100,14);
  expect(b.level).toBe(1);
  feed(300,14);
  expect([b.level,b.pressure]).toEqual([0,0]);
});

it("excludes probe frames and resets on editor or session changes",()=>{
  const {b,feed}=run();
  feed(40,28);
  b.freeze(true);
  const p=b.pressure;
  feed(200,28);
  expect([b.level,b.pressure]).toEqual([1,p]);
  b.freeze(false);
  feed(10,28);
  expect(b.pressure).toBeGreaterThan(p);
  b.reset();
  expect([b.level,b.pressure]).toEqual([0,0]);
});

it("retains nearby triangles while shortening only measured distant cut distances",()=>{
  const g=new T.BufferGeometry();
  g.setIndex([0,1,2,2,1,0,0,1,2]);
  g.userData={fullCount:3,horizon:6,errors:[.015,.09]};
  g.boundingBox=new T.Box3(new T.Vector3(),new T.Vector3(5,0,5));
  function sample(distance:number,load:number) {
    terrainDetail(g,new T.Vector3(0,distance,0),load);
    return g.drawRange.start;
  }
  expect([sample(80,0),sample(80,2),sample(31,2),sample(10,2)]).toEqual([3,6,3,0]);
});
