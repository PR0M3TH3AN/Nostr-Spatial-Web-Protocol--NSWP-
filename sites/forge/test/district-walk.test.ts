import {BasinCache} from "../src/voxel/basins.js";
import {expect,it,vi} from "vitest";
import { Group, Mesh, MeshBasicMaterial, BufferGeometry } from "three";
import { DistrictStage } from "../src/district-stage.js";
import { Forge } from "../src/forge.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { footprint,studio } from "../src/voxel/studio.js";

it("discards superseded edge reads even if the first finishes last",async()=>{
  const hint=new DistrictStage<string>(16);
  let finish!:(s:string)=>void;
  const late=new Promise<string>(r=>finish=r);
  let signal!:AbortSignal;
  hint.approach(280,2,async(_,s)=>{signal=s;return late;});
  hint.approach(300,6,async()=>"not needed");
  expect(signal.aborted).toBe(false);
  hint.approach(304,40,async()=>"current");
  expect(signal.aborted).toBe(true);
  finish("late");
  await late;
  await Promise.resolve();
  expect(hint.ready).toBe("current");
  hint.approach(0,0,async()=>"unexpected");
  expect(hint.ready).toBeUndefined();
});

it("prepares terrain in bounded batches, rejects blocked landings and frees abandoned buffers",async()=>{
  const r=newRecipe(24,640);
  r.terrain.heightMm=0;
  r.district=[1,0];
  const group=new Group(),abort=new AbortController(),dispose=vi.fn();
  const jobs={run:vi.fn(async (_,keys:string[])=>keys.map(key=>({key})))};
  const f:Forge=Object.assign(Object.create(Forge.prototype),{
    group,jobs,groundOffset:4,readers:new WeakMap(),readerBeds:new BasinCache(),
    makeMesh(){
      const mesh=new Mesh(new BufferGeometry(),new MeshBasicMaterial());
      mesh.geometry.addEventListener("dispose",dispose);
      return mesh;
    }
  });
  const staging=await f.prepareDistrict(r,[1,0],{x:-316,z:0},abort.signal);
  expect(staging?.hash).toBe(await stateRoot(r));
  expect(staging?.dx).toBe(-640);
  expect(staging?.edge.position.x).toBe(640);
  expect(staging!.edge.children.length).toBeGreaterThan(0);
  expect(staging!.edge.children.length).toBeLessThanOrEqual(48);
  expect(jobs.run.mock.calls.length).toBeGreaterThan(1);
  expect(jobs.run.mock.calls.every(([,keys])=>keys.length<=24)).toBe(true);
  expect(f.clearPass(staging!,319.49,0)).toBe(true);
  f.groundOffset=12;
  expect(f.clearPass(staging!,319.49,0)).toBe(false);
  f.groundOffset=4;
  staging!.r.studio={...studio(),plants:[{kind:"pine",x:-319800,z:0}]};
  expect(f.clearPass(staging!,319.49,0)).toBe(false);
  expect(f.clearPass(staging!,319.49,10)).toBe(true);
  // Block origins are minima. Test the far corner, beyond a half-extent.
  staging!.r.studio={...studio(),blocks:[footprint("room",[-320,4,-9],[-308,4,1],500,3000,200,"gray")]};
  expect(f.clearPass(staging!,319.49,0)).toBe(false);
  expect(f.clearPass(staging!,319.49,6)).toBe(true);
  abort.abort();
  expect(group.children).toHaveLength(0);
  expect(dispose).toHaveBeenCalledTimes(staging!.plan.keys.length);
});

it("goes on without the shore of the next piece where a worker can't read it",async()=>{
  const r=newRecipe(24,640),abort=new AbortController(),shore=vi.fn(async()=>{throw Error("the worker went away");});
  r.terrain.heightMm=0;
  r.district=[1,0];
  r.studio={...studio(),ocean:true,sea:3000};
  const f:Forge=Object.assign(Object.create(Forge.prototype),{
    group:new Group(),jobs:{run:async(_:unknown,keys:string[])=>keys.map(key=>({key})),shore},groundOffset:4,readers:new WeakMap(),readerBeds:new BasinCache(),
    makeMesh:()=>new Mesh(new BufferGeometry(),new MeshBasicMaterial()),
  });
  const staging=await f.prepareDistrict(r,[1,0],{x:-316,z:0},abort.signal);
  expect(shore).toHaveBeenCalledTimes(1);
  expect(staging?.shore).toBeUndefined();
  expect(staging!.edge.children.length).toBeGreaterThan(0);
  abort.abort();
});
