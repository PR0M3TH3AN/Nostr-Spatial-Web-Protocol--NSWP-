import { Group, Scene } from "three";
import { expect, it, vi } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { studio, type Studio } from "../src/voxel/studio.js";

const river=(level:number):Studio=>({...studio(),plants:[{kind:"grass",x:0,z:0}],
  marks:[{kind:"river",radius:1300,after:0,points:[[-5000,-5000,level+250],[5000,5000,level]]}]});
function make(){
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.halfExtent=160000;
  b.terrain=()=>4000;
  b.apply(river(3000));
  b.refreshPlants(true);
  return b;
}

it("checks the plant list again even in the last pause before the shore",()=>{
  const b=make();
  b.resolvedLand(river(3300),true);
  const refresh=vi.spyOn(b,"refreshPlants");
  const step=b.refreshStroke(["0,0,0"],8000,undefined,undefined,true);
  expect(step).toBeTypeOf("function");
  b.forgetPlants();
  step!();
  expect(refresh).toHaveBeenCalledOnce();
  expect(refresh.mock.calls[0]![6]).toBeUndefined();
});

it("checks the clock inside the root list before installing it",()=>{
  const b=make();
  const plants=Array.from({length:2500},(_,i)=>({kind:"grass" as const,x:(i%50)*500,z:Math.floor(i/50)*500}));
  b.apply({...river(3000),plants});
  b.refreshPlants(true);
  const clock=vi.spyOn(performance,"now");
  let time=0,paused=0;
  clock.mockImplementation(()=>time+=10);
  try{
    const install=vi.fn();
    let step=b.refreshStroke(["0,0,0"],8000,new Map([[0,4050]]),undefined,true,install);
    while(step){if(!install.mock.calls.length)paused++;step=step()||undefined;}
    expect(install).toHaveBeenCalledOnce();
    expect(paused).toBeGreaterThan(2);
  }finally{clock.mockRestore();}
});

import { applyEdit } from "../src/collaboration.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { newRecipe, normalize, recipeText, type Stroke } from "../src/voxel/recipe.js";
import { channelFirst } from "../src/voxel/stroke-job.js";
import type { Tile } from "../src/voxel/residency.js";
import type { Mesh } from "three";

it("asks for the complete hand and channel columns first, only on a stable grid",()=>{
  const tiles=new Map<string,Tile>();
  for(const x of [-8,0,8,16])for(const cy of [-1,0])tiles.set(x+","+cy,{x,z:0,cy,span:8,edges:[]});
  const plan={tiles,removed:[] as string[],keys:[...tiles.keys()]};
  const stroke:Stroke={id:1,op:"add",radiusMm:20000,pointsMm:[[17000,4000,2000]],
    profile:{curve:"round",core:35,height:900,scale:2000,noise:0}};
  const cuts=river(3000).marks!;
  expect(channelFirst(plan,stroke,cuts)).toEqual(["16,-1","16,0","0,-1","0,0"]);
  plan.removed.push("old");
  expect(channelFirst(plan,stroke,cuts)).toEqual([]);
});

function picture(b:Blockout){
  const mesh=(b.water as unknown as {mesh:Mesh}).mesh.geometry;
  const bytes=(v:ArrayBufferView)=>Buffer.from(v.buffer,v.byteOffset,v.byteLength);
  return [bytes(b.plan!.atlas),bytes(mesh.index!.array),...Object.values(mesh.attributes).map(a=>bytes(a.array)),
    ...[...b.planting.batches.values()].filter(m=>m.count).map(m=>bytes(m.instanceMatrix.array.subarray(0,16*m.count)))];
}

it.each([11,53,71,123])("matches 50 river raises, another person's stroke and Undo, seed %i",seed=>{
  const pick=(size:number)=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%size;
  const original=newRecipe(19,320);
  original.terrain.heightMm=0;
  original.terrain.baseMm=4000;
  const base=normalize({...original,studio:river(3000)});
  const direct=make(),sliced=make();
  const stroke=(id:number):Stroke=>({id,op:"add",radiusMm:2300+pick(900),pointsMm:[[pick(2001)-1000,3000,pick(2001)-1000]],
    profile:{curve:"round",core:35,height:350+pick(900),noise:10,scale:2000}});
  let t=0;
  const clock=vi.spyOn(performance,"now").mockImplementation(()=>t+=10);
  try{
    for(let i=0;i<50;i++){
      const a=stroke(1),b=stroke(2);
      const raised=applyEdit(base,{stroke:a}),both=applyEdit(raised,{stroke:b});
      const undone=applyEdit(both,{remove:1});
      expect(recipeText(undone)).toBe(recipeText(normalize({...base,edits:[b]})));
      for(const r of [raised,both,undone]){
        const bytes=recipeText(r),land=adjustedStudio(r)!;
        expect(land).not.toBe(r.studio);
        const top=fieldReader(r).top;
        for(const target of [direct,sliced]){
          target.terrain=top;
          target.resolvedLand(land,true);
        }
        direct.refreshStroke(["0,0,0"],8000);
        const restore=r===undone?undefined:()=>sliced.planting.restore();
        if(!restore)sliced.planting.restore();
        let step=sliced.refreshStroke(["0,0,0"],8000,undefined,undefined,true,restore,i%2?8:20);
        while(step)step=step()||undefined;
        const expected=picture(direct),actual=picture(sliced);
        expect(actual.length===expected.length && actual.every((v,k)=>v.equals(expected[k]!))).toBe(true);
        expect(recipeText(r)).toBe(bytes);
      }
    }
  }finally{clock.mockRestore();}
});
