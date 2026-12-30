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
  feed(340,14);
  expect(b.level).toBe(2);
  feed(60,14);
  expect(b.level).toBe(1);
  feed(400,14);
  expect([b.level,b.pressure]).toEqual([0,0]);
});

/** Seconds of a headset that shows so many of its 72 pictures a second, the late ones spread by chance. */
function shows(b:FrameBudget,fps:(pressure:number)=>number,seconds:number,seed=7) {
  let now=1000,steps=0,was=b.level;
  const levels:number[]=[];
  for(const end=now+seconds*1000;now<end;){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    b.frame(now+=(seed/2**32<72/fps(b.pressure)-1 ? 2 : 1)*1000/72);
    if(b.level!==was){steps++;was=b.level;}
    levels.push(was);
  }
  return {steps,levels};
}

it("gives all of it back at a steady 65 of 72 and keeps it, and at 60 stays where it is",()=>{
  for(const [fps,from,to] of [[60,0,2],[60,2,2],[65,0,0],[65,2,0],[70,2,0],[72,2,0]] as const)for(let seed=1;seed<9;seed++){
    const b=new FrameBudget();
    b.level=from;
    b.pressure=from/2;
    const {steps}=shows(b,()=>fps,60,seed);
    expect([fps,from,b.level,b.pressure]).toEqual([fps,from,to,to/2]);
    expect(steps).toBe(Math.abs(from-to));
  }
});

it("goes back less and less often where only the step made it faster",()=>{
  let first=0,tenth=0;
  for(let seed=1;seed<17;seed++){
    const b=new FrameBudget();
    first+=shows(b,p=>60+5*p,120,seed).steps;
    shows(b,p=>60+5*p,360,seed+50);
    tenth+=shows(b,p=>60+5*p,120,seed+90).steps;
  }
  expect(tenth).toBeLessThan(first/2);
  expect(tenth/16).toBeLessThan(3);
});

it("takes nothing for what is late while a world is loading, being made ready or just reached",()=>{
  const {b,feed}=run();
  // Loading, however long: somebody says so at each picture.
  for(let i=0;i<400;i++){b.arrive();feed(1,40);}
  // The first seconds after it, and what is only being read while somebody walks.
  feed(74,40);
  expect([b.level,b.pressure]).toEqual([0,0]);
  let now=1e6;
  const walk=new FrameBudget();
  for(let i=0;i<400;i++)walk.frame(now+=40,72,i%40>35);
  expect([walk.level,walk.pressure]).toEqual([0,0]);
  // From then on a world that is really too much for the headset gives way.
  feed(80,40);
  expect(b.level).toBeGreaterThan(0);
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
