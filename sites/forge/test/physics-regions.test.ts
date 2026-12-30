import { it, expect, vi } from "vitest";
import * as T from "three";
import { Dynamics, ready } from "../src/dynamics.js";
import { validPacket, PhysicsRoom } from "../src/mechanics.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import { site, sites, type Site } from "../src/fx-data.js";
import { onTallMaps } from "../src/heights.js";
import { studio, layout } from "../src/voxel/studio.js";
import type { WorldKit } from "../../shared/world.js";

function spawn(halfExtent:number, x:number, fracture=0, ground=4000, maxHeightM=24) {
  const list = sites([{...site("Crate"), x, z:-x, y:ground+400, fracture, channel:1}],halfExtent,undefined,onTallMaps)!;
  const target = new T.Object3D();
  target.position.set(x*.001,ground/1000+.4,-x*.001);
  target.scale.setScalar(.7);
  const fx = {list, fixtures:new Map([[0,target]]), hit:vi.fn(), heatAt:vi.fn(()=>false)};
  const sim = new Dynamics(fx as unknown as Workshop, {
    halfExtent, maxHeightM, fixedShapes(){}, soil:()=>ground,
  } as unknown as Blockout);
  return {sim,fx,target};
}
const off = () => false;
const step = (sim:Dynamics,count:number) => {
  for(let i=0;i<count;i++)sim.advance(1/60,off);
};
const packet = {root:"test", host:"a", seq:1, epoch:"b".repeat(24), push:[]};

it.each([[32000,30000],[160000,145000],[320000,291000]])("keeps crates, remote grips and loose planks at map extent %i", async (half,x)=>{
  await ready;
  const {sim} = spawn(half,x,5);
  try {
    step(sim,30);
    const frame=sim.capture();
    expect(frame[0][0]).toBeCloseTo(x,-1);
    const state={...packet,frames:[frame], grip:[0,x,4200,-x]};
    expect(validPacket(state,1,half)).toBe(true);
    if(half>32000)expect(validPacket(state,1)).toBe(false);
    expect(validPacket({...state,grip:[0,x,half>32000?420000:41000,-x]},1,half)).toBe(false);
    for(const [i,v] of [[0,half+4001],[2,-half-4001],[1,half>32000?415001:100001],[7,100001],[9,-100001]]) {
      const invalid=frame[0].slice();
      invalid[i]=v;
      expect(validPacket({...state,frames:[[invalid]]},1,half)).toBe(false);
    }
    sim.impulse(0,new T.Vector3(6,0,0));
    step(sim,2);
    const boards=sim.fragments.capture();
    expect(boards).toHaveLength(4);
    expect(boards.every(row=>Math.abs(row[2]-x)<1000 && Math.abs(row[4]+x)<1000)).toBe(true);
    const broken={...packet,frames:[sim.capture()],boards:[boards]};
    expect(validPacket(broken,1,half)).toBe(true);
    boards[0][2]=half+4001;
    expect(validPacket(broken,1,half)).toBe(false);
  }finally{sim.dispose();}
});

it.each([200000,-60000])("keeps a crate and its planks where the ground of a tall map is at %i mm",async ground=>{
  await ready;
  const {sim}=spawn(160000,30000,5,ground,384);
  try{
    step(sim,60);
    const frame=sim.capture();
    // It rests on the ground, whole.
    expect(frame[0][1]).toBeGreaterThan(ground+300);expect(frame[0][1]).toBeLessThan(ground+400);
    expect(validPacket({...packet,frames:[frame],grip:[0,30000,ground+1000,-30000]},1,160000)).toBe(true);
    sim.impulse(0,new T.Vector3(6,0,0));
    step(sim,20);
    const boards=sim.fragments.capture();
    expect(boards).toHaveLength(4);
    expect(boards.every(row=>Math.abs(row[3]-ground)<2000)).toBe(true);
    expect(validPacket({...packet,frames:[sim.capture()],boards:[boards]},1,160000)).toBe(true);
    // Another page puts them in the same place.
    sim.fragments.restore(boards,1);
    expect(sim.fragments.capture().map(row=>row[3])).toEqual(boards.map(row=>row[3]));
  }finally{sim.dispose();}
});

it("receives distant motion, then resumes from the last authority pose after a host leaves", async ()=>{
  await ready;
  const {sim}=spawn(320000,280000);
  const room={me:()=>"b",members:()=>[{pubkey:"a"},{pubkey:"b"}]};
  const kit={jukeboxChannel:()=>room,say:()=>true} as unknown as WorldKit;
  const peer=new PhysicsRoom(kit,"test",1,sim);
  const tick=()=>peer.tick(1/60,new T.Vector3(),off,true);
  try {
    tick();
    peer.receive("a",{...packet,frames:[[[278000,5100,-278000,0,0,0,1000,1000,0,0]]]});
    tick();
    expect(peer.following).toBe(true);
    peer.receive("a",null);
    tick();
    expect(peer.following).toBe(false);
    const row=sim.capture()[0];
    expect(row[0]).toBeGreaterThan(278000);
    expect(row[0]).toBeLessThan(278100);
    expect(row[2]).toBe(-278000);
  }finally{peer.dispose();}
});

it("lets a settled world rest, checks for ignition and immediately wakes on signals and hits",async()=>{
  await ready;
  const {sim,fx}=spawn(32000,0);
  try{
    step(sim,360);
    expect(sim.sleeping).toBe(true);
    const checks=fx.heatAt.mock.calls.length;
    step(sim,60);
    expect(fx.heatAt.mock.calls.length).toBeGreaterThan(checks);
    sim.advance(1/60,()=>true);
    expect(sim.sleeping).toBe(false);
    expect(sim.capture()[0][9]).toBeLessThan(0);
    step(sim,480);
    expect(sim.sleeping).toBe(true);
    sim.impulse(0,new T.Vector3(1,0,0));
    step(sim,1);
    expect(sim.sleeping).toBe(false);
    expect(sim.capture()[0][7]).toBeGreaterThan(0);
  }finally{sim.dispose();}
});

function workshop(effects:Site[]){
  const g=new T.Group(), b=new Blockout(new T.Scene(),g,groundMaterial());
  const fx=new Workshop(g,b,new Stickers(g),{context:{state:"suspended"}} as unknown as WorldKit["audio"]);
  b.apply(layout({...studio(),effects}));
  fx.apply(true);
  return {fx,b};
}
it("never replays a consumed burst on entering range and keeps moving tracks live",()=>{
  const lift=site("Lift");
  const {fx,b}=workshop([{...site("Emitter"),mode:"Triggered",channel:1,burst:"Sparks"},lift]);
  const tick=(x:number,on:boolean)=>fx.tick(1/60,null,new T.Vector3(x,2,0),false,true,()=>on);
  for(let i=0;i<40;i++)tick(100,true);
  expect(fx.batch.live).toBe(0);
  const time=fx.machinePose().times[0], fixture=fx.fixtures.get(1);
  expect(time).toBeGreaterThan(0);
  b.apply(structuredClone(b.state),true);
  fx.apply(false,true);
  expect(fx.fixtures.get(1)).toBe(fixture);
  expect(fx.machinePose().times[0]).toBe(time);
  tick(1,true);
  expect(fx.batch.live).toBe(0);
  tick(1,false);
  tick(1,true);
  expect(fx.batch.live).toBeGreaterThan(0);
});

it("keeps offscreen heat active without spawning particles and resumes emission without a backlog",()=>{
  const {fx}=workshop([{...site("Emitter"),y:4000}]);
  for(let i=0;i<120;i++)fx.tick(1/60,null,new T.Vector3(100,4,0),false,true,off);
  expect(fx.batch.live).toBe(0);
  expect(fx.heatAt(new T.Vector3(0,4.1,0),.2)).toBe(true);
  fx.tick(1/60,null,new T.Vector3(1,4,0),false,true,off);
  expect(fx.batch.live).toBeGreaterThan(0);
  expect(fx.batch.live).toBeLessThan(20);
});

it("drops a sleeping stack when a remote hit removes its support without fragments",async()=>{
  await ready;
  const list=sites([0,1].map(i=>({...site("Crate"),x:145000,y:4500+i*710,boards:0,fracture:i?0:5})))!;
  const fixtures=new Map(list.map((s,i)=>{
    const m=new T.Object3D();
    m.position.set(s.x/1000,s.y/1000,0);
    m.scale.setScalar(.7);
    return [i,m] as const;
  }));
  const sim=new Dynamics({list,fixtures,hit:vi.fn()} as unknown as Workshop,
    {halfExtent:160000,fixedShapes(){},soil:()=>4000} as unknown as Blockout);
  try{
    step(sim,360);
    expect(sim.sleeping).toBe(true);
    expect(sim.capture()[1][1]).toBeGreaterThan(4950);
    sim.impulse(0,new T.Vector3(6,0,0));
    step(sim,90);
    expect(sim.fragments.count).toBe(0);
    expect(sim.capture()[1][1]).toBeLessThan(4500);
  }finally{sim.dispose();}
});

it("goes on where somebody else changed the ground: what stands there comes along, stacked too, and nothing else is touched", async () => {
  await ready;
  let hill = 0;
  // A hill with a flat top, ten metres wide, and a slope of two metres round it.
  const soil = (x: number, z: number) => 4000 + hill * Math.max(0, Math.min(1, (7000 - Math.hypot(x, z)) / 2000));
  // The last one is in a cellar.
  const places = [[0, 0, 4350], [0, 0, 5050], [1500, 0, 4350], [20000, 0, 4350], [0, 1500, 1350]];
  const list = sites(places.map(([x, z, y]) => ({ ...site("Crate"), x, z, y, fracture: 0 })), 32000)!;
  const crates = places.map(([x, z, y]) => { const o = new T.Object3D(); o.position.set(x, y, z).multiplyScalar(0.001); o.scale.setScalar(0.7); return o; });
  const read = vi.fn(soil), fx = { list, fixtures: new Map(crates.map((c, i) => [i, c])), hit: vi.fn(), heatAt: vi.fn(() => false) };
  const sim = new Dynamics(fx as unknown as Workshop, { halfExtent: 32000, fixedShapes: (add: (p: T.Vector3, s: T.Vector3, q: T.Quaternion) => void) => add(new T.Vector3(0, 0.5, 1.5), new T.Vector3(2, 1, 2), new T.Quaternion()), soil: read } as unknown as Blockout), y = () => crates.map((c) => Math.round(c.position.y * 20) / 20), area = [[-8000, -8000, 8000, 8000]];
  try {
    step(sim, 400);
    const far = crates[3].position.clone();
    expect([y(), sim.sleeping]).toEqual([[4.35, 5.05, 4.35, 4.35, 1.35], true]);
    hill = 1200; read.mockClear();
    sim.ground(area);
    // At once, and only what changed was read.
    expect([y(), read.mock.calls.length]).toEqual([[5.55, 6.25, 5.55, 4.35, 1.35], 81]);
    step(sim, 240);
    expect([y(), crates[3].position.distanceTo(far) < 0.005]).toEqual([[5.55, 6.25, 5.55, 4.35, 1.35], true]);
    expect(crates.slice(0, 3).every((c) => Math.hypot(c.position.x - (c === crates[2] ? 1.5 : 0), c.position.z) < 0.1)).toBe(true);
    hill = -1200;
    sim.ground(area);
    expect(y()).toEqual([5.55, 6.25, 5.55, 4.35, 1.35]);
    step(sim, 240);
    // All of them down on it. The upper one may have come off in the fall.
    const [lower, upper, beside, untouched, cellar] = y();
    expect([lower, beside, untouched, cellar, [3.15, 3.85].includes(upper)]).toEqual([3.15, 3.15, 4.35, 1.35, true]);
  } finally { sim.dispose(); }
});
