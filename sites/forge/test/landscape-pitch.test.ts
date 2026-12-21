import { expect,it } from "vitest";
import { newRecipe, normalize, landscapePitch, recipeText, type Stroke } from "../src/voxel/recipe.js";
import { fieldReader,chunkField,hillRange,hillsHeight,fieldAt,liftedBox,BrushCache,chunksTouched } from "../src/voxel/field.js";
import { checkBudget,strokeWork } from "../src/voxel/sculpt-budget.js";
import { profileHeight } from "../src/voxel/profile-height.js";

import {featureSize} from "../src/voxel/forms.js";

it("keeps noise adjustable above the landscape sampling interval",()=>{
  expect(featureSize(500)).toBe(500);
  expect(featureSize(500,8000)).toBe(18000);
  expect(featureSize(8000,8000)).toBe(48000);
});

const blank={...newRecipe(1,640),terrain:{heightMm:0,baseMm:4000}};
const fine={curve:"round" as const,core:10,height:1450,noise:0,scale:2000};
const dab:Stroke={id:1,op:"add",radiusMm:320000,pointsMm:[[0,0,0]],profile:fine};
const lift=(id:number,height:number):Stroke=>({...dab,id,profile:{...fine,pitchMm:landscapePitch(320000),height}});
const build=(...edits:Stroke[])=>normalize({...blank,edits});

it("charges an island by coarse sites, leaves the unpitched legacy validator and canonical form unchanged",()=>{
  expect(strokeWork(build(),dab)).toBe(846075009);
  expect(()=>checkBudget(build(dab))).toThrow(/budget/);
  expect(landscapePitch(15999)).toBeUndefined();
  expect(landscapePitch(320000)).toBe(8000);
  const island=build(lift(1,1450));
  expect(island.format).toBe(5);
  expect(island.boundsMm).toEqual([-320000,-128000,-320000,320000,384000,320000]);
  expect(checkBudget(island)).toBeLessThan(4000000);
  expect(chunksTouched(island,island.edits[0])).toHaveLength(6400);
  expect(recipeText({...island,edits:[]})).toEqual(recipeText(blank));
  const sweep={...dab,radiusMm:160000};
  expect(checkBudget(build(sweep,lift(2,1450)))).toEqual(checkBudget(build(sweep))+checkBudget(island));
  expect(checkBudget(build(...Array.from({length:40},(_,i)=>lift(i+1,1450))))).toBeLessThan(600000000);
  expect(()=>checkBudget(build(...Array.from({length:200},(_,i)=>lift(i+1,1450))))).toThrow(/budget/);
});

it("keeps precision cuts and a buried tunnel registered after a second lift, even across i16 limits",()=>{
  const large=lift(1,100000);
  const path:Stroke={id:2,op:"dig",radiusMm:1600,pointsMm:[[0,104000,0]],profile:{...fine,height:350}};
  const tunnel:Stroke={id:3,op:"dig",radiusMm:1000,pointsMm:[[0,100000,0]]};
  const prior=build(large,path,tunnel),r=build(large,path,tunnel,lift(4,200000));
  const cache=new BrushCache();
  const restored=normalize(JSON.parse(recipeText(r)));
  expect(fieldReader(prior).top(0,0)).toEqual(103650);
  expect(fieldReader(restored).top(0,0)).toEqual(303650);
  expect(liftedBox(r,r.edits[2]).slice(1,2)).toEqual([298000]);
  expect(profileHeight(r,-4,-4,8)(0,0)).toBe(303650);
  expect(fieldAt(r,0,300000,0)).toBeGreaterThan(0);
  expect(fieldAt(r,0,302000,0)).toBeLessThan(0);
  for(const recipe of [r,prior,restored]){
    const cy=recipe===prior ? 12 : 37;
    const key={cx:0,cy,cz:0};
    const chunk=cache.prepare(recipe)(key);
    expect(Buffer.from(chunk.values.buffer)).toEqual(Buffer.from(chunkField(recipe,key).values.buffer));
    const sample=fieldReader(recipe);
    for(let j=0;j<35;j++){
      const at=1+35*(j+35), y=(cy*32+j-1)*250;
      expect(chunk.values[at]).toBe(fieldAt(recipe,0,y,0)+0);
      expect(sample(0,y,0)+0).toBe(chunk.values[at]);
    }
  }
});

it("reconstructs integer landscape offsets bilinearly through negative coordinates and across a district seam",()=>{
  const model={...lift(1,300000),profile:{...fine,noise:27,pitchMm:8000,height:150000}};
  const x=-64000,z=24000;
  const r=build(model),h=(u:number,v:number)=>hillsHeight(r,u,v);
  expect(h(x+4000,z+4000)).toBe(Math.round((h(x,z)+h(x+8000,z)+h(x,z+8000)+h(x+8000,z+8000))/4));
  const [lo,hi]=hillRange(r,-62,25,10);
  for(let i=-62000;i<=-52000;i+=250)for(let j=25000;j<=35000;j+=250){
    const v=h(i,j);
    if(v<lo || v>hi)throw Error("Unbounded height");
  }
  const district=(dx:number,dz:number)=>normalize({...blank,district:[dx,dz],
    edits:[{...model,pointsMm:[[288000-dx*640000,0,251000-dz*640000]]}]});
  const world=district(0,0);
  for(const [dx,dz] of [[1,0],[0,1],[1,1]]){
    const neighbour=district(dx,dz);
    for(const u of [-250,0,250]){
      expect(hillsHeight(neighbour,320000-dx*640000+u,320000-dz*640000-u)).toEqual(hillsHeight(world,320000+u,320000-u));
    }
  }
});

it("bounds height, rejects tiny pitches on broad strokes, level tools and pitch on unsupported maps",()=>{
  const rise=lift(1,300000);
  expect(fieldReader(build(rise)).top(0,0)).toBe(304000);
  expect(fieldReader(build({...lift(1,100000),op:"dig"})).top(0,0)).toBe(-96000);
  expect(hillsHeight(build(rise,lift(2,300000)),0,0)).toBe(383750);
  for (const patch of [{height:320001},{pitchMm:1},{pitchMm:500},{pitchMm:4000.5},{curve:"level"}])
    expect(()=>normalize({...blank,edits:[{...rise,profile:{...rise.profile,...patch}}]})).toThrow();
  expect(()=>normalize({seed:0,edits:[rise]})).toThrow(/pitch/);
  expect(()=>normalize({...blank,edits:[{...rise,op:"smooth",strength:1}]})).toThrow(/pitch/);
});

it("shares a whole island without treating overlapping detail at another height as independent",async()=>{
  const {applyEdit,compatible}=await import("../src/collaboration.js");
  const edit={stroke:lift(1,100000)};
  const r=applyEdit(build(),edit);
  expect(recipeText(r)).toEqual(recipeText(build(edit.stroke)));
  const brush={...lift(2,12000),radiusMm:32000,profile:{...fine,pitchMm:1000}};
  const high:Stroke={id:3,op:"dig",radiusMm:500,pointsMm:[[0,104000,0]]};
  expect(compatible({stroke:brush},[{seq:1,by:"a",request:1,root:"",edit:{stroke:high}}])).toBe(false);
  expect(recipeText(applyEdit(r,{remove:1}))).toBe(recipeText(blank));
});

it("keeps dry valley and summit entrances, tree roots and distant crowns at their real elevation",async()=>{
  const {prepareCover}=await import("../src/region-cover.js");
  const {studio}=await import("../src/voxel/studio.js");
  const {bake,read}=await import("../src/horizon.js");
  const {waterHeight,DRY}=await import("../src/landscape.js");
  const {defaultEntrance,checkArrival}=await import("../src/entities.js");
  expect(waterHeight(undefined,0,0)).toBe(-Infinity);
  expect(waterHeight({level:()=>-2200},0,0)).toBe(-2200);
  for(const op of ["add","dig"] as const){
    const r=normalize({...build({...lift(1,100000),op}),studio:{...studio(),plants:[{x:0,z:0,kind:"pine"}]}});
    const y=op==="add"?104000:-96000;
    const {plan,roots}=prepareCover(r);
    expect(plan.level(0,0)).toBe(DRY);
    expect(waterHeight(plan,0,0)).toBe(-Infinity);
    expect(roots?.rows[2]).toEqual(y/1000);
    const support={height:fieldReader(r).top,water:(x:number,z:number)=>waterHeight(plan,x,z),clear:()=>true};
    expect(checkArrival(defaultEntrance,support,320000,-128000,384000).ok).toBe(true);
    expect(checkArrival(defaultEntrance,support,320000).ok).toBe(false);
    const h=read(bake(r,r));
    expect(h.version).toBe(2);
    expect(h.entries[0][3]).toBe(y/100);
    expect(()=>read({...h,version:1})).toThrow();
  }
});

it("carries earlier fine cuts by the actual clipped lift and ignores distant pond sentinels",async()=>{
  const {studio}=await import("../src/voxel/studio.js");
  const path:Stroke={id:2,op:"dig",radiusMm:1600,pointsMm:[[0,104000,0]],profile:{...fine,height:500}};
  const r=normalize({...build(lift(1,100000),path,lift(3,300000)),studio:{...studio(),
    marks:[{kind:"pond",natural:true,radius:1250,depth:700,points:[[-313000,-313000,4000]]}]}});
  const sample=fieldReader(r);
  expect(sample.top(0,0)).toBe(383250);
  expect(sample.top(15000,0)).toBe(383750);
  expect(profileHeight(r,-4,-4,8)(0,0)).toBe(383250);
  const b=liftedBox(r,r.edits[1]);
  expect(b[1]).toBe(382150);
  expect(b[4]).toBe(385350);
});

it("merges local and map-wide river influences in saved order",async()=>{
  const {studio}=await import("../src/voxel/studio.js");
  const {adjustedStudio}=await import("../src/voxel/field.js");
  const raise:Stroke={id:2,op:"add",radiusMm:1000,pointsMm:[[0,3600,0]],profile:{...fine,height:300}};
  const lower:Stroke={...lift(3,1000),op:"dig"};
  const level=(...edits:Stroke[])=>adjustedStudio(normalize({...build(...edits),
    studio:{...studio(),marks:[{kind:"river",depth:400,radius:2000,natural:true,after:0,
      points:[[-4000,0,5000],[0,0,4000],[4000,0,3000]]}]}}))!.marks![0].points.find(([x])=>x===0)![2];
  expect(level(lift(1,1000),raise,lower)).toBe(4060);
  // A local stamp aimed 1 m higher only reaches the temporarily raised bank.
  const grazing={...raise,pointsMm:[[0,4600,0]]} as Stroke;
  expect(level(lift(1,1000),grazing,lower)).toBeGreaterThan(4000);
  expect(level(lift(1,1000),lower,{...grazing,id:4})).toBe(4000);
});
