import { expect, it, vi } from "vitest";
import { MeshJobs } from "../src/jobs.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { BufferAttribute, BufferGeometry, Mesh } from "three";
import { activeFocus, generatePatch, nextFocus, streamedPlan, terrainPlan, tilePlan } from "../src/voxel/residency.js";
import { normalize, newRecipe, type Stroke } from "../src/voxel/recipe.js";
import { chunksTouched,keyOf,fieldReader } from "../src/voxel/field.js";
import { shoreGround } from "../src/voxel/shore-ground.js";
import { soil } from "../src/support.js";
import { changedSurfaces, surfaceWeights } from "../src/voxel/surface.js";
import { studio } from "../src/voxel/studio.js";

const stamp:Stroke = {id:1,op:"add",pointsMm:[[128000,4000,-96000]],radiusMm:8000,
  profile:{curve:"round",core:50,height:1700,noise:0,scale:2000}};
const empty = normalize({...newRecipe(9,320),terrain:{heightMm:0}});
const raised = normalize({...empty,edits:[stamp]});
const focus = {x:0,z:0};

it("streams ordinary sculpting at a distance without pinning the entire edit history",()=>{
  const marks:Stroke[]=[];
  for(let x=-148;x<=148;x+=16)for(let z=-148;z<=148;z+=16)
    marks.push({...stamp,id:marks.length+1,pointsMm:[[1000*x,4000,1000*z]],radiusMm:1400});
  const r=normalize({...empty,edits:marks});
  const initial=streamedPlan(r,focus,undefined,[],true);
  expect(initial.tiles.size).toBeLessThan(180);
  expect(initial.keys.length).toBe(initial.tiles.size);
  const still=streamedPlan(r,focus,initial.tiles,[],false);
  expect(still.keys).toEqual([]);
  expect(still.removed).toEqual([]);
  const brush=activeFocus(focus,{x:148,z:-148,radius:1000});
  expect(activeFocus(focus,{x:147,z:-147,radius:900},brush)).toBe(brush);
  const moved=streamedPlan(r,brush,initial.tiles,[],false);
  expect(moved.tiles.has("18,0,-19")).toBe(true);
  expect(moved.tiles.size).toBeLessThan(240);
  expect(moved.removed.length).toBeGreaterThan(0);
  expect(moved.keys.length).toBeLessThan(moved.tiles.size);
  expect(activeFocus(focus,undefined,brush)).toEqual(focus);
  expect(nextFocus(0,0)).toEqual(focus);
});

it("rebuilds every touched coarse tile and its neighbours on apply and undo",()=>{
  const original=tilePlan(empty,[focus]);
  const dirty=chunksTouched(raised,stamp).map(keyOf);
  const edit=streamedPlan(raised,focus,original,dirty,false);
  expect(edit.keys.length).toBeGreaterThan(1);
  expect(edit.keys.length).toBeLessThan(20);
  const replay=streamedPlan(empty,focus,edit.tiles,dirty,false);
  expect(replay.keys).toEqual(edit.keys);
  expect(edit.removed.length).toBe(0);
  const meshes=new Map<string,Mesh>();
  for (const k of edit.keys){
    const patch=edit.tiles.get(k)!;
    expect(patch.span).toBeGreaterThan(8);
    const [m]=generatePatch(raised,patch);
    const g=new BufferGeometry();
    g.setAttribute("position",new BufferAttribute(m.positions,3));
    g.setIndex(new BufferAttribute(m.indices,1));
    meshes.set(k,new Mesh(g));
  }
  const terrain=fieldReader(raised);
  for (const x of [126000,128000,130000]) {
    const h=soil(meshes,new Map(),x,-96000,Infinity,edit.tiles);
    expect(h).toBeGreaterThan(5500);
    expect(Math.abs(h-terrain.top(x,-96000))).toBeLessThan(2);
    expect(soil(meshes,new Map(),x,-96000,4500,edit.tiles)).toBeNaN();
  }
  expect(soil(meshes,new Map(),160001,0,Infinity,edit.tiles)).toBeNaN();
});

it("stitches a sculpted mixed-resolution edge at the same heights on both sides",()=>{
  const a=terrainPlan(empty,[focus]).find(p=>p.edges[1]>p.span/32 && p.span===8)!;
  const z=a.z+4, x=a.x+8;
  const r=normalize({...empty,edits:[{...stamp,pointsMm:[[x*1000,4000,z*1000]]}]});
  const b=terrainPlan(r,[focus]).find(p=>p.x===x && p.z<=z && p.z+p.span>z)!;
  const samples=(p:typeof a)=>{
    const heights=new Map<number,number>();
    for(const m of generatePatch(r,p))for(let i=0;i<m.positions.length;i+=3)
      if(m.positions[i]===x)heights.set(m.positions[i+2],m.positions[i+1]);
    return heights;
  };
  const fine=samples(a),coarse=samples(b);
  expect(fine.get(z)).toBeGreaterThan(5.5);
  for(const [u,h] of fine) {
    const start=Math.floor(u*2)/2, t=2*(u-start);
    expect(h).toBeCloseTo(t ? coarse.get(start)!*(1-t)+t*coarse.get(start+.5)! : coarse.get(start)!,5);
  }
});

it("includes distant paint in dirty tracking and the worker's coarse material pass",()=>{
  const mark = {kind:"mineral" as const,points:[[132000,-143000,4000]] as [number,number,number][],radius:1000,softness:50,facing:[2]};
  const after=normalize({...empty,studio:{...studio(),marks:[mark]}});
  const dirty=changedSurfaces(empty,after);
  expect(dirty.has("16,0,-18")).toBe(true);
  const weights=surfaceWeights([mark],{cx:2,cy:0,cz:-3},new Float32Array([132,4,-143]),new Float32Array([0,1,0]),64);
  expect(weights[5]).toBe(255);
});

it("streams broad lakes without pinning the whole basin and honours the water bed",()=>{
  const r=normalize({...empty,studio:{...studio(),marks:[{kind:"pond",points:[[96000,-96000,4000]],radius:45000,depth:1500,natural:true}]}});
  const tiles=tilePlan(r,[focus]);
  expect(tiles.size).toBeLessThan(250);
  const p=[...tiles.values()].find(p=>p.x===96&&p.z===-96)!;
  expect(p.span).toBe(32);
  const [m]=generatePatch(r,p);
  expect(m.positions[1]).toBeCloseTo(2.5);
  const close=tilePlan(r,[{x:96,z:-96}]);
  expect(close.get("12,0,-12")?.span).toBe(8);
  const old=streamedPlan(empty,focus,tiles,[],false);
  expect(old.removed.length).toBeGreaterThan(0);
});

it("releases a partially started pool and allows only one smaller recovery pool", async () => {
  const started: URL[] = [];
  const terminate = vi.fn();
  class Fake {
    terminate = terminate;
    constructor(url: URL) {
      started.push(url);
      if (started.length === 2 || started.length === 3) throw Error("no worker slots");
    }
  }
  vi.stubGlobal("Worker", Fake);
  vi.stubGlobal("document", {baseURI:"https://forge.test/"});
  try {
    const jobs = new MeshJobs(3);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(jobs.failed).toBe(true);
    await expect(jobs.run(empty, ["0,0,0"])).rejects.toThrow("stopped");
    expect(jobs.retryStartup()).toBe(false);
    expect(jobs.count).toBe(1);
    expect(jobs.retryStartup()).toBe(false);
    expect(started).toHaveLength(3);
    expect(started[2].searchParams.get("retry")).toBe("1");
  } finally { vi.unstubAllGlobals(); }
});

it("reuses one worker revision per immutable recipe and reloads it after a preview",async()=>{
  const sent:MeshJob[]=[];
  class Fake {
    onmessage!: (e:{data:MeshAnswer})=>void;
    postMessage(message:MeshJob) {
      sent.push(message);
      for(const key of message.keys)this.onmessage({data:{job:message.job,key,mesh:null,fieldMs:0,meshMs:0,digest:null}});
    }
  }
  vi.stubGlobal("Worker",Fake);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  try {
    const jobs=new MeshJobs(1);
    const tiles=tilePlan(raised,[focus]);
    const run=()=>jobs.run(raised,["0,0,0"],false,undefined,undefined,false,tiles);
    await run();
    await run();
    expect(sent[0].recipe?.edits).toEqual(raised.edits);
    expect(sent[1].recipe).toBeUndefined();
    expect(sent[1].revision).toBe(sent[0].revision);
    await jobs.run(empty,["0,0,0"],false,undefined,undefined,true);
    await run();
    expect(sent[3].recipe?.edits).toEqual(raised.edits);
    expect(sent[3].revision).not.toBe(sent[0].revision);
  } finally {vi.unstubAllGlobals();}
});

it("reads single places in the workers, in small parts, to the same height as the page",async()=>{
  const dug=normalize({...raised,edits:[...raised.edits,{id:raised.edits.at(-1)!.id+1,op:"dig",radiusMm:6000,pointsMm:[[0,-6000,0],[0,20000,0]]}]});
  const sent:MeshJob[]=[], self={onmessage:undefined as unknown as (e:{data:MeshJob})=>Promise<void>,postMessage(a:MeshAnswer){back(a);}};
  let back:(a:MeshAnswer)=>void=()=>{};
  vi.resetModules();
  vi.stubGlobal("self",self);
  await import("../src/voxel/worker.js");
  class Real {
    onmessage!: (e:{data:MeshAnswer})=>void;
    postMessage(message:MeshJob){sent.push(message);back=data=>this.onmessage({data});void self.onmessage({data:message});}
  }
  vi.stubGlobal("Worker",Real);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  try {
    const places=Array.from({length:600},(_,i)=>[(i%30)*517-7000,Math.floor(i/30)*733-7000]).flat(), {top}=fieldReader(dug);
    const got=await new MeshJobs(1).heights(dug,places);
    expect(sent.flatMap(m=>Object.values(m.places!)).map(p=>p.length)).toEqual([256,256,256,256,176]);
    expect(got.size).toBe(600);
    for(let i=0;i<places.length;i+=2)expect(got.get(places[i]!*1048576+places[i+1]!)).toBe(top(places[i]!,places[i+1]!));
    expect(new Set(got.values()).size).toBeGreaterThan(5);
    expect(await new MeshJobs(1).heights(dug,[])).toEqual(new Map());
  } finally {vi.unstubAllGlobals();vi.resetModules();}
});

it("shares the shore near a stroke between all workers, height for height what one of them reads",async()=>{
  const dug=normalize({...raised,edits:[...raised.edits,{id:raised.edits.at(-1)!.id+1,op:"dig",radiusMm:6000,pointsMm:[[0,-6000,0],[0,20000,0]]}]});
  const sent:MeshJob[][]=[], self={onmessage:undefined as unknown as (e:{data:MeshJob})=>Promise<void>,postMessage(a:MeshAnswer){back(a);}};
  let back:(a:MeshAnswer)=>void=()=>{};
  vi.resetModules();
  vi.stubGlobal("self",self);
  await import("../src/voxel/worker.js");
  class Real {
    readonly got:MeshJob[]=[];
    onmessage!: (e:{data:MeshAnswer})=>void;
    constructor(){sent.push(this.got);}
    postMessage(message:MeshJob){this.got.push(message);back=data=>this.onmessage({data});void self.onmessage({data:message});}
  }
  vi.stubGlobal("Worker",Real);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  try {
    // West of the middle and over it, and under the hill in the east.
    const columns=Array.from({length:90},(_,i)=>19*40+(i%10)+15+40*Math.floor(i/10)).concat([8*40+36,8*40+35]), {top}=fieldReader(dug);
    const got=(await new MeshJobs(3).shore(dug,columns))!, whole=shoreGround(dug,top,columns);
    expect(sent.map(w=>w.flatMap(m=>Object.values(m.shores!)).map(p=>p.length))).toEqual([[31],[31],[30]]);
    expect([...got.columns].sort()).toEqual([...columns].sort());
    [...got.columns].forEach((c,i)=>{
      const k=columns.indexOf(c);
      expect([c,got.hollow[i],[...got.tops.subarray(i*64,i*64+64)]]).toEqual([c,whole.hollow[k],[...whole.tops.subarray(k*64,k*64+64)]]);
    });
    expect(new Set(whole.tops).size).toBeGreaterThan(10);
    expect(new Set(whole.hollow)).toEqual(new Set([0,1]));
    // Short tunnel strokes still need 64 exact heights in each column.
    sent.length=0;
    const small=(await new MeshJobs(3).shore(dug,columns.slice(0,9)))!;
    expect(sent.map(w=>w.flatMap(m=>Object.values(m.shores!)).map(p=>p.length))).toEqual([[3],[3],[3]]);
    expect(small).toEqual(shoreGround(dug,top,columns.slice(0,9)));
    // Too few to wake them all.
    sent.length=0;
    expect((await new MeshJobs(3).shore(dug,columns.slice(0,5)))!.columns).toEqual(Int32Array.from(columns.slice(0,5)));
    expect(sent.map(w=>w.length)).toEqual([1,0,0]);
  } finally {vi.unstubAllGlobals();vi.resetModules();}
});

it("tells the workers at every job whether anybody can sculpt",async()=>{
  const sent:MeshJob[]=[];
  class Fake {
    onmessage!: (e:{data:MeshAnswer})=>void;
    postMessage(message:MeshJob) {
      sent.push(message);
      for(const key of message.keys)this.onmessage({data:{job:message.job,key,mesh:null,fieldMs:0,meshMs:0,digest:null}});
    }
  }
  vi.stubGlobal("Worker",Fake);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  try {
    let playing=true;
    const jobs=new MeshJobs(1,()=>playing);
    await jobs.run(raised,["0,0,0"]);
    playing=false;
    await jobs.run(raised,["0,0,0"]);
    expect(sent.map(m=>m.visit)).toEqual([true,undefined]);
  } finally {vi.unstubAllGlobals();}
});

it("refuses a stale worker request after loading a different spatial revision",async()=>{
  const answers:MeshAnswer[]=[];
  const worker={
    onmessage:undefined as unknown as (e:{data:MeshJob})=>Promise<void>,
    postMessage(answer:MeshAnswer){answers.push(answer);}
  };
  vi.stubGlobal("self",worker);
  try {
    await import("../src/voxel/worker.js");
    const key="0,0,0";
    const run=(job:number,revision:number,recipe?:typeof empty)=>worker.onmessage({data:{
      job,revision,recipe,keys:[key],patches:{[key]:tilePlan(empty,[focus]).get(key)!}
    }});
    await run(1,1,raised);
    await run(2,1);
    expect(answers[0].mesh).not.toBeNull();
    expect(answers[0].mesh?.positions).toEqual(answers[1].mesh?.positions);
    await run(3,3,empty);
    await run(4,1);
    expect(answers[3].error).toMatch(/revision/i);
    expect(answers[3].mesh).toBeNull();
    // Only a volumetric worker pass can emit both faces of this sphere.
    const volume=normalize({...empty,edits:[{id:1,op:"add",radiusMm:3000,pointsMm:[[112000,12000,-112000]]}]});
    const [name,tile]=[...tilePlan(volume,[focus])].find(([,t])=>t.volume && t.cy===0)!;
    await worker.onmessage({data:{job:5,revision:5,recipe:volume,keys:[name],patches:{[name]:tile}}});
    expect(answers[4].mesh?.bounds[4]).toBe(15);
    expect(answers[4].mesh?.positions).toEqual(generatePatch(volume,tile)[0].positions);
  } finally {vi.unstubAllGlobals();}
});

it("streams 100 dispersed 3D edits and restores authoring precision around the brush",()=>{
  const edits:Stroke[]=[];
  for(let x=-144;x<=144;x+=32)for(let z=-144;z<=144;z+=32)
    edits.push({id:edits.length+1,op:"add",radiusMm:2400,pointsMm:[[x*1000,4200,z*1000]]});
  const r=normalize({...newRecipe(7,320),edits});
  const plan=terrainPlan(r,[focus]),initial=tilePlan(r,[focus]);
  expect(plan.length).toBeLessThan(220);
  expect(initial.size).toBeLessThan(320);
  expect(plan.filter(p=>p.span===8).length).toBeLessThan(100);
  expect(streamedPlan(r,{x:8,z:0},initial,[],false).keys.length).toBeLessThan(60);
  const far=plan.find(p=>p.x===128 && p.z===128)!;
  expect(far.volume).toBe(true);
  expect(far.span).toBe(32);
  const moved=streamedPlan(r,activeFocus(focus,{x:144,z:144,radius:3}),initial,[],false);
  expect(moved.tiles.has("18,0,18")).toBe(true);
  expect(moved.removed.some(k=>initial.get(k)?.x===128 && initial.get(k)?.z===128)).toBe(true);
  expect(r.grid.cellMm).toBe(250);
});

it("keeps both faces of an overhang crossing a coarse boundary and clips the outer layers",()=>{
  const r=normalize({...empty,edits:[{id:1,op:"add",radiusMm:3000,pointsMm:[[96000,12000,-112000]]},
    {id:2,op:"add",radiusMm:3000,pointsMm:[[96000,23000,-112000]]}]});
  const plan=terrainPlan(r,[focus]);
  const sides=plan.filter(p=>(p.x===96||p.x+p.span===96) && p.z<=-112 && p.z+p.span>-112);
  expect(sides).toHaveLength(2);
  expect(sides[0].span).toBe(sides[1].span);
  const heights=sides.map(p=>{
    expect(p.volume).toBe(true);
    const ys=new Set<number>();
    for(const {positions:a} of generatePatch(r,p))for(let i=0;i<a.length;i+=3){
      if(a[i+1]>24 || a[i+1]<-8)throw Error("outside authoring grid");
      if(a[i]===96 && a[i+2]===-112)ys.add(a[i+1]);
    }
    return [...ys].sort((a,b)=>a-b);
  });
  expect(heights).toEqual([[4,9,15,20],[4,9,15,20]]);
});

it("balances touching volume edges before switching to a simpler profile",()=>{
  const edge=terrainPlan(empty,[focus]).find(p=>p.span===8 && p.edges[1]>.25)!;
  const x=edge.x+8,z=edge.z+4;
  const r=normalize({...empty,edits:[{id:1,op:"add",radiusMm:2400,pointsMm:[[x*1000,12000,z*1000]]}]});
  const neighbor=terrainPlan(r,[focus]).find(p=>p.x===x && p.z<=z && p.z+p.span>z)!;
  expect(neighbor.span).toBe(8);
  expect(neighbor.edges[0]).toBe(.25);
});
