import { Group, Scene } from "three";
import { expect, it, vi } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Landscape } from "../src/landscape.js";
import { nearCrowns, StrokeProbes } from "../src/stroke-probes.js";
import { fieldReader } from "../src/voxel/field.js";
import { newRecipe, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";

const random = (seed: number) => (size: number) =>
  Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) * size);

it("selects the same probe values at signed seams without walking the map twice", () => {
  const pick = random(742), probes = new StrokeProbes(), stride = 1048576;
  for (let i = 0; i < 8000; i++) {
    const x = (pick(80)-40)*8000 + (i%3-1), z = pick(640001)-320000;
    probes.set(x*stride+z, i);
  }
  for (const x of [-320000, -8001, -8000, -1, 0, 7999, 8000, 320000]) {
    probes.set(x*stride, 1);
    probes.set(x*stride, 2);
    probes.delete(x*stride);
    probes.set(x*stride, 3);
  }
  const all = [...probes.keys()];
  const walk = vi.spyOn(probes, "keys");
  for (let n = 0; n < 256; n++) {
    const cx = pick(81)-40, cz = pick(81)-40;
    const keys = [cx+",0,"+cz, cx+",1,"+cz, (cx+1)+",0,"+cz];
    const touched = (x: number, z: number) => n%2 === 0 || x+z <= (cx+cz)*8000;
    const expected = all.filter(key => {
      const x = Math.round(key/stride), z = key-x*stride;
      const dx = Math.floor(x/8000)-cx, dz = Math.floor(z/8000)-cz;
      return dx >= -1 && dx <= 2 && Math.abs(dz) <= 1 && touched(x,z);
    });
    expect([...probes.near(keys,8000,touched)].sort()).toEqual(expected.sort());
  }
  expect(walk).not.toHaveBeenCalled();
  expect([...probes.near(["0,0,0"],4000)]).toContain(0);
  probes.clear();
  expect([...probes.near(["0,0,0"],8000)]).toEqual([]);
});

it("packs only changed channel pages and matches a full atlas over 200 recuts", () => {
  const pick = random(735), plan = new Landscape(1280);
  const state = (x: number, z: number, level: number): Studio => ({
    ...studio(), sea: 2000, ocean: true,
    marks: [{kind:"pond",radius:2400,depth:900,points:[[x,z,level]]}],
  });
  plan.compile(state(16000,16000,3500), [], ()=>true);
  const internal = plan as unknown as {pack(): void; touched(...args: unknown[]): number[]};
  const touched = vi.spyOn(internal,"touched");
  plan.refreshChannels(state(16000,16000,3900))!();
  expect(touched.mock.calls.length).toBeGreaterThan(0);
  expect(touched.mock.calls.length).toBeLessThan(10);
  touched.mockRestore();
  for (let i = 0; i < 200; i++) {
    const x = i%4 ? (pick(11)-5)*32000 + (i%3-1) : pick(310001)-155000;
    const z = i%5 ? pick(310001)-155000 : 0;
    const pack = plan.refreshChannels(state(x,z,2500+pick(4500)))!;
    if (i%2) pack();
    else plan.mulch([],[],pack.dirty);
    const result = Buffer.from(plan.atlas);
    internal.pack();
    expect(result.equals(plan.atlas), "atlas at "+i).toBe(true);
  }
}, 30000);

it("leaves a long Raise preview in place until installation and checks water only where it changed", () => {
  const state = (level: number): Studio => ({
    ...studio(), marks: [{kind:"pond",radius:3000,depth:600,points:[[0,0,level]]}],
    plants: [{kind:"pine",x:0,z:0}, ...Array.from({length:80},(_,i)=>({
      kind:"grass" as const, x:60000+500*i, z:-55000,
    }))],
  });
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.halfExtent = 160000;
  b.terrain = ()=>4000;
  b.apply(state(3000));
  b.refreshPlants(true);
  const old = b.planting.batches;
  const snapshot = () => [...old.values()].map(m=>[m.count,...m.instanceMatrix.array.slice(0,16*m.count)]);
  const before = snapshot(), install = vi.fn();
  const level = vi.spyOn(b.plan!,"level");
  b.resolvedLand(state(4600),true);
  const clock = vi.spyOn(performance,"now");
  let t = 0;
  clock.mockImplementation(()=>t+=12);
  try {
    let step = b.refreshStroke(["0,0,0"],8000,undefined,undefined,true,install);
    expect(install).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
    expect(level.mock.calls.length).toBeLessThan(10);
    expect(step).toBeTypeOf("function");
    while (step) step = step() || undefined;
    expect(install).toHaveBeenCalledTimes(1);
    expect(b.planting.clear(0,4,0,1.65)).toBe(true);
    b.resolvedLand(state(3000),true);
    expect(b.refreshStroke(["0,0,0"],8000,undefined,undefined,false,install)).toBeUndefined();
    expect(install).toHaveBeenCalledTimes(2);
    expect(b.planting.clear(0,4,0,1.65)).toBe(false);
  } finally { clock.mockRestore(); level.mockRestore(); }
});

it("plants once more when something else planted between two steps", () => {
  const grass = Array.from({length:81},(_,i)=>({kind:"grass" as const,x:-20000+500*i,z:-55000}));
  const state = (plants: Studio["plants"]): Studio => ({
    ...studio(), marks: [{kind:"pond",radius:3000,depth:600,points:[[0,0,3000]]}], plants,
  });
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.halfExtent = 160000;
  let top = 4000;
  b.terrain = ()=>top;
  b.apply(state([{kind:"pine",x:0,z:0},...grass]));
  b.refreshPlants(true);
  const rows = () => [...b.planting.batches.values()].flatMap(m=>
    Array.from({length:m.count},(_,i)=>[...m.instanceMatrix.array.slice(16*i+12,16*i+15)].map(v=>Math.round(v*1000)).join())).sort();
  const clock = vi.spyOn(performance,"now");
  let t = 0;
  clock.mockImplementation(()=>t+=12);
  try {
    // The hill sinks under the water: the pine can't stand there any more.
    top = 2500;
    const install = vi.fn();
    let step = b.refreshStroke(["0,0,0"],8000,undefined,undefined,true,install);
    expect(step).toBeTypeOf("function");
    const inner = b as unknown as {draftPlants?: Studio["plants"]};
    inner.draftPlants = [{kind:"pine",x:0,z:0},...grass,{kind:"grass",x:30000,z:-55000}];
    b.refreshPlants();
    while (step) step = step() || undefined;
    expect(install).toHaveBeenCalledTimes(1);
    const now = rows();
    b.forgetPlants();
    b.refreshPlants(true);
    expect(now).toEqual(rows());
    expect(now.some(r=>r.startsWith("30000,")), "the plant painted meanwhile").toBe(true);
  } finally { clock.mockRestore(); }
});

it("keeps canonical stroke bytes and exact ground at 256 seeded raised columns", () => {
  const pick = random(998), b = new Blockout(new Scene(),new Group(),groundMaterial());
  const base = newRecipe(19,320);
  b.halfExtent = 160000;
  const positions = Array.from({length:256},()=>[pick(300001)-150000,pick(300001)-150000] as const);
  const r: Recipe = {...base,studio:{...studio(),sea:-4000,plants:positions.map(([x,z])=>({kind:"grass",x,z}))},
    edits:positions.map(([x,z],i)=>({id:i+1,op:"add",radiusMm:1500,pointsMm:[[x,5000,z]],
      profile:{curve:"round",core:35,height:300+pick(1701),noise:30,scale:4000}}))};
  b.terrain = fieldReader(base).top;
  b.apply(r.studio!);
  b.refreshPlants(true);
  const bytes=recipeText(r), top=fieldReader(r).top;
  const keys=positions.map(([x,z])=>Math.floor(x/8000)+",0,"+Math.floor(z/8000));
  const places=b.plantPlaces(keys,8000), read=new Map<number,number>();
  for(let i=0;i<places.length;i+=2)read.set(places[i]*1048576+places[i+1],top(places[i],places[i+1]));
  b.terrain=()=>{throw Error("Repeated a worker read");};
  let step=b.refreshStroke(keys,8000,read,undefined,true,()=>b.planting.restore());
  while(step)step=step() || undefined;
  const heights=(b as unknown as {plantHeights:Map<number,number>}).plantHeights;
  for(const [x,z] of positions)expect(heights.get(x*1048576+z)).toBe(top(x,z));
  expect(recipeText(r)).toBe(bytes);
});

it("keeps every tree within canopy reach in order over 256 signed boundaries", () => {
  const pick = random(77);
  for (let i=0;i<256;i++) {
    const x = (pick(29)-14)*20000 + (i%3-1), z = pick(600001)-300000;
    const changed = [{x,z}, {x:x-40000,z:z+3000}];
    const trees = [-20001,-20000,-19999,0,19999,20000,20001].map(d=>({x:x+d,z}));
    for(let k=0;k<160;k++) trees.push({x:pick(640001)-320000,z:pick(640001)-320000});
    const exact = (t:typeof trees[number]) => changed.some(c=>Math.abs(t.x-c.x)<20000 && Math.abs(t.z-c.z)<20000);
    const near = nearCrowns(trees,changed);
    expect(near.filter(exact)).toEqual(trees.filter(exact));
    expect(near.length).toBeLessThan(trees.length/2);
  }
});

it("installs the same draw rows as uninterrupted work for 200 seeded lines and reversals", () => {
  const pick = random(991), points = Array.from({length:100},(_,i)=>({
    kind:"grass" as const,x: (i%10-5)*1200,z:(Math.floor(i/10)-5)*1200,
  }));
  const state:Studio = {...studio(),plants:points,marks:[
    {kind:"pond",radius:2000,depth:600,points:[[0,0,4000]]},
  ]};
  let heights=new Map<number,number>();
  const build=()=>{
    const b=new Blockout(new Scene(),new Group(),groundMaterial());
    b.halfExtent=160000;
    b.terrain=(x,z)=>heights.get(x*1048576+z)??4300;
    b.apply(state);
    b.refreshPlants(true);
    return b;
  };
  const one=build(), split=build(), clock=vi.spyOn(performance,"now");
  const rows=(b:Blockout)=>[...b.planting.batches].filter(([,m])=>m.count).map(([id,m])=>
    [id,m.count,Buffer.from(m.instanceMatrix.array.buffer,m.instanceMatrix.array.byteOffset,m.count*64).toString("base64")]);
  let t=0, pauses=0;
  clock.mockImplementation(()=>t+=12);
  try {
    for(let i=0;i<200;i++){
      const previous=rows(split);
      heights=new Map(points.map(p=>[p.x*1048576+p.z, i%7===0 ? 4300 : 3500+pick(1001)]));
      one.refreshStroke(["0,0,0"],8000,heights);
      let step=split.refreshStroke(["0,0,0"],8000,heights,undefined,true,()=>split.planting.restore());
      if(step){
        pauses++;
        expect(rows(split)).toEqual(previous);
      }
      while(step)step=step() || undefined;
      expect(rows(split),"line "+i).toEqual(rows(one));
    }
    expect(pauses).toBeGreaterThan(190);
  } finally {clock.mockRestore();}
},30000);
