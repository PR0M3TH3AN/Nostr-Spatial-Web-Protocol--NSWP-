// What the walkers ask of the ground: never the whole depth of a shaft, never everything at once, and nothing again that is as it was.
import {appendFileSync} from "node:fs";
import * as T from "three";
import {expect,it,vi} from "vitest";
import {forge} from "./particle-fixture.js";
import {figure} from "../src/figure-index.js";
import {chrExample} from "../src/character-examples.js";
import {ChrLevelRender} from "../src/character-level-render.js";
import {chrLand} from "../src/character-level-route.js";
import type {ChrAnchor,ChrPerson} from "../src/character-level-data.js";
import {checked} from "../src/library.js";
import {studio} from "../src/voxel/studio.js";
import type {Recipe} from "../src/voxel/recipe.js";

vi.setConfig({testTimeout:120000});
const log=(line:string)=>{if(process.env.CAST_TIMES)appendFileSync(process.env.CAST_TIMES,line+"\n");};
const draft=(who:ChrPerson)=>chrExample(who==="wolf"?"dog":who==="mara"||who==="tobin"?"villager":who,figure(who));
const some:ChrPerson[]=["villager","dog","robot"],drafts=new Map(some.map(w=>[w,draft(w)]));
const one=(id:number,x:number,y:number,z:number,mode:ChrAnchor["mode"],ring=3000):ChrAnchor=>({id,who:some[id%3],x,y,z,size:100,turn:0,mode,ring});
async function level(recipe:object){
  const {f}=await forge(checked(recipe)),page=f as any;
  Object.defineProperty(f.view,"active",{value:false,writable:true,configurable:true});
  const view=new ChrLevelRender(f,()=>{},()=>{}),inside=view as any;
  for(const [w,d] of drafts)inside.drafts.set(w,d);
  const eye=new T.Vector3(0,1.6,0),follow=new Set<number>();
  const tick=(n=1)=>{for(let i=0;i<n;i++)view.update(1/72,eye,follow,undefined);};
  /** Another version of the level, as an edit leaves it: nothing in it is the same object. */
  const edit=(change:(r:Recipe)=>void)=>{const r=structuredClone(f.recipe());change(r);page.displayed={...page.displayed,recipe:checked(r)};
    page.blockout.state=page.displayed.recipe.studio;};
  const planned=()=>{for(let i=0;i<60000&&inside.members.some((m:any)=>m.journey);i++)tick();expect(inside.members.some((m:any)=>m.journey)).toBe(false);};
  return {f,view,inside,eye,follow,tick,edit,planned};
}
/** A hill of 90 m with shafts down to the bottom of the map all around. */
const shafts=(n:number,cast:ChrAnchor[])=>({seed:3,boundsMm:[-160000,-128000,-160000,160000,384000,160000],terrain:{baseMm:90000,heightMm:0},
  studio:{...studio(),cast},edits:[{id:1,op:"add",radiusMm:32000,pointsMm:[[0,90000,0]],profile:{curve:"round",core:80,height:300,noise:0,scale:8000,pitchMm:1000}},
    ...Array.from({length:n},(_,i)=>{const a=i*2.4,d=2500+9000*Math.sqrt(i/n),x=Math.round(d*Math.sin(a)),z=Math.round(d*Math.cos(a));
      return {id:i+2,op:"dig",radiusMm:700,pointsMm:[[x,92000,z],[x,-120000,z]]};})]});

it("a question about the ground ends just below a step, also over a shaft to the bottom of the map",async()=>{
  const {f}=await level(shafts(60,[one(1,0,90300,0,"stay")])),page=f as any,r=f.recipe();
  let looks=0;
  const reader=page.reader(r);
  page.readers.set(r,Object.assign((x:number,y:number,z:number)=>{looks++;return reader(x,y,z);},reader,
    {column:(x:number,z:number)=>{const at=reader.column(x,z);return (y:number)=>{looks++;return at(y);};},top:(x:number,z:number)=>{looks+=100;return reader.top(x,z);}}));
  const [x,z]=(r.edits[1].pointsMm as number[][])[0].filter((_,i)=>i!==1).map(v=>v/1000);
  // A visitor falls: they need to know how deep it is.
  expect(f.footing(r,x,z,90.6,90.6)).toBeLessThan(-100);
  const land=chrLand(f,r.studio!.cast![0]);
  for(const ask of [land.clear,land.solid]){
    looks=0;
    expect(ask(x,z,90.3)).toBeNull();
    expect(looks).toBeLessThan(20);
  }
  expect(land.solid(0,0,90.3)).toBeCloseTo(90.3,1);
});
it("planning rests after every question, so no picture waits for it",async()=>{
  const n=Number(process.env.CAST_SHAFTS??80),ring=Array.from({length:12},(_,i)=>one(i+1,Math.round(1700*Math.cos(i*Math.PI/6)),90300,Math.round(1700*Math.sin(i*Math.PI/6)),"roam",10000));
  const {f,inside,tick,edit}=await level(shafts(n,ring));
  let asked=0;
  const footing=f.footing.bind(f);
  f.footing=(...a)=>{asked++;return footing(...a);};
  tick();
  const times:number[]=[];let most=0,steps=0;
  while(steps<900000){
    const v=inside.members.find((m:any)=>m.journey);
    if(!v)break;
    asked=0;
    const t=performance.now();v.plan();times.push(performance.now()-t);
    most=Math.max(most,asked);steps++;
  }
  expect(steps).toBeGreaterThan(100);
  expect(most).toBeLessThanOrEqual(2);
  times.sort((a,b)=>a-b);
  const first=(run:()=>void)=>{const t=performance.now();run();return (performance.now()-t).toFixed(1);};
  edit(r=>{r.edits.pop();});f.footing(f.recipe(),0,0,91);
  log(`shafts ${n}: the picture after an edit ${first(tick)} ms, the next ${first(tick)} ms`);
  log(`shafts ${n}: ${steps} slices, median ${times[steps>>1].toFixed(3)}, 99 % ${times[Math.floor(steps*.99)].toFixed(3)}, longest ${times[steps-1].toFixed(2)} ms`);
});
it("no foot goes down a cliff",async()=>{
  // Two that look over the edge of a pit, their toes on it.
  const {f,inside,tick}=await level({seed:3,boundsMm:[-160000,-128000,-160000,160000,384000,160000],terrain:{baseMm:0,heightMm:0},
    studio:{...studio(),cast:[{...one(1,8900,300,0,"stay"),turn:90},{...one(3,8950,300,3000,"stay"),turn:90}]},edits:[
      {id:1,op:"add",radiusMm:32000,pointsMm:[[0,0,0]],profile:{curve:"round",core:80,height:300,noise:0,scale:8000,pitchMm:1000}},
      ...[300,-4000,-9000,-14000].map((y,i)=>({id:i+2,op:"dig",radiusMm:4000,pointsMm:[[13000,y,-6000],[13000,y,8000]]}))]});
  tick(200);
  const r=f.recipe(),land=chrLand(f,r.studio!.cast![0]);
  expect(f.footing(r,10,0,.6,.6)).toBeLessThan(-6);
  expect(land.solid(10,0,.3)).toBeNull();
  let over=0;
  for(const v of inside.members){
    expect(v.hidden).toBe(false);
    for(const foot of v.actor.pose.walk.feet){
      if(foot.at.x*v.scale>9.02)over++;
      expect(foot.at.y*v.scale).toBeGreaterThan(v.pos.y-.66);
    }
  }
  expect(over).toBeGreaterThan(0);
});
const flat=(cast:ChrAnchor[],edits:object[]=[])=>({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),cast},edits});
const dig=(id:number,x:number,z:number,y=-300)=>({id,op:"dig",radiusMm:900,pointsMm:[[x,y,z],[x+300,y,z]]});
it("an edit elsewhere leaves everybody as they are",async()=>{
  const {view,inside,tick,edit,planned}=await level(flat([one(1,-9000,0,0,"roam"),one(2,-9000,0,9000,"stay")],[dig(1,20000,20000)]));
  tick();planned();tick();
  const {batch,members}=inside,ways=members.map((m:any)=>m.route),at=view.stats().members;
  edit(r=>{(r.edits as object[]).push(dig(2,22000,20000));});
  tick();
  expect(inside.batch).toBe(batch);
  expect(inside.members.map((m:any)=>m.journey)).toEqual([undefined,undefined]);
  expect(inside.members.map((m:any)=>m.route)).toEqual(ways);
  expect(view.stats().members.every(m=>!m.planning&&!m.hidden)).toBe(true);
  // A picture later, by the clock they all share.
  view.stats().members.forEach((m,i)=>expect(Math.hypot(m.x-at[i].x,m.z-at[i].z)).toBeLessThan(.2));
});
it("a walker stays in sight while it looks for its new way",async()=>{
  const {view,inside,tick,edit,planned}=await level(flat([one(1,-9000,0,0,"roam")]));
  tick();planned();tick();
  const {batch}=inside,way=inside.members[0].route,{x,z}=way.points[way.points.length>>2];
  edit(r=>{(r.edits as object[]).push({...dig(1,Math.round(1000*x),Math.round(1000*z)),radiusMm:1200});});
  tick();
  expect(inside.members[0].journey).toBeTruthy();
  expect(view.stats().members).toMatchObject([{planning:false,hidden:false}]);
  expect(view.at(1)).toBeTruthy();
  expect(view.stats().draws).toBeGreaterThan(0);
  planned();
  expect(inside.batch).toBe(batch);
  expect(inside.members[0].route).not.toBe(way);
  expect(inside.members[0].route.points).not.toEqual(way.points);
});
it("a new wall counts, and one that stands no longer there doesn't",async()=>{
  const {inside,tick,edit}=await level(flat([one(1,-9000,0,0,"stay")]));
  tick();
  edit(r=>{(r.studio as any).blocks=[{type:"room",x:-11000,y:0,z:-2000,w:4000,d:4000,h:3000,thickness:400,finish:"gray",roof:true}];});
  inside.f.blockout.bodyClear=()=>false;
  tick();
  expect(inside.members[0].hidden).toBe(true);
  edit(r=>{r.studio!.blocks=[];});
  inside.f.blockout.bodyClear=()=>true;
  tick();
  expect(inside.members[0].hidden).toBe(false);
});
it("one that follows stays with them through an edit, also where it is made under its feet",async()=>{
  const {inside,eye,follow,tick,edit}=await level(flat([one(1,9000,0,9000,"follow")]));
  eye.set(2,1.6,2);follow.add(1);
  tick(2500);
  const pos=()=>inside.members[0].pos,was={...pos()},p=was;
  expect(Math.hypot(p.x-eye.x,p.z-eye.z)).toBeLessThan(2.5);
  edit(()=>{});
  tick();
  expect(Math.hypot(pos().x-was.x,pos().z-was.z)).toBeLessThan(.05);
  edit(r=>{(r.edits as object[]).push({id:1,op:"dig",radiusMm:2500,pointsMm:[[Math.round(1000*p.x),1900,Math.round(1000*p.z)],[Math.round(1000*p.x),1901,Math.round(1000*p.z)]]});});
  tick();
  expect(Math.hypot(pos().x-was.x,pos().z-was.z)).toBeLessThan(.05);
  expect(pos().y).toBeLessThan(-.35);
});

it("a follower passes through the opening without standing in either wall or blocking the visitor",async()=>{
  const r=flat([one(1,0,0,-3500,"follow")]);
  r.studio.blocks=[-6000,1000].map(x=>({type:"wall" as const,x,y:0,z:-150,w:5000,d:300,h:3000,thickness:200,finish:"gray" as const}));
  const {f,inside,eye,follow,tick}=await level(r);
  eye.set(0,1.6,3.5);
  follow.add(1);
  expect(f.blockout.bodyClear(2,0,0,1.6)).toBe(false);
  let crossed=false;
  for(let i=0;i<1500;i++){
    tick();
    const p=inside.members[0].pos;
    if(Math.abs(p.z)<.15){
      crossed=true;
      expect(f.blockout.bodyClear(p.x,p.y,p.z,1)).toBe(true);
      expect(f.canStand(0,0)).toBe(true);
    }
  }
  expect(crossed).toBe(true);
  expect(inside.members[0].pos.z).toBeGreaterThan(1);
});
