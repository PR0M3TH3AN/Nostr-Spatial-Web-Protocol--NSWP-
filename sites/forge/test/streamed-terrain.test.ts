import { expect, it, vi } from "vitest";
import { MeshJobs } from "../src/jobs.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { BufferAttribute, BufferGeometry, Mesh } from "three";
import { activeFocus, generatePatch, nextFocus, streamedPlan, terrainPlan, tilePlan } from "../src/voxel/residency.js";
import { normalize, newRecipe, type Stroke } from "../src/voxel/recipe.js";
import { chunksTouched,keyOf,fieldReader } from "../src/voxel/field.js";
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
  } finally {vi.unstubAllGlobals();}
});
