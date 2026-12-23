import { expect, it } from "vitest";
import { generateLandscape } from "../src/landscape-generation.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { checked } from "../src/library.js";
import { resizedMap } from "../src/map-size.js";
import { fieldAt, hillsHeight, hillRange } from "../src/voxel/field.js";
import { landscapes } from "../src/voxel/heightmap.js";
import { newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";
import { checkBudget } from "../src/voxel/sculpt-budget.js";

for(const kind of Object.keys(landscapes) as (keyof typeof landscapes)[]) {
  it(kind+" generates bounded, reproducible relief without spending stroke budget",()=>{
    for(const size of [64,320,640] as const) {
      const r=checked(landscapeWorld(73,size,kind,150,100));
      expect(r.format).toBe(["volcano","islands"].includes(kind)?14:["canyon","moor","rockies","fold"].includes(kind)?8:7);
      expect(checkBudget(r)).toBe(0);
      expect(recipeText(r).length).toBeLessThan(2048);
      const restored=normalize(JSON.parse(recipeText(r)));
      const sample=(a:typeof r)=>Array.from({length:73},(_,k)=>
        hillsHeight(a,(k-36)*6*size,((k*7)%71-35)*9*size));
      const heights=sample(r);
      expect(sample({...r,seed:74})).not.toEqual(heights);
      expect(sample(restored)).toEqual(heights);
      expect(Math.max(...heights)-Math.min(...heights)).toBeGreaterThan(size*10);
      expect(Math.min(...heights)).toBeGreaterThan(r.boundsMm[1]);
      expect(Math.max(...heights)).toBeLessThan(r.boundsMm[4]);
      const y=hillsHeight(r,0,0);
      if(r.studio?.sea!==undefined)expect(y).toBeGreaterThan(r.studio.sea);
      expect(fieldAt(r,0,y,0)).toBe(0);
      const cut=checked({...r,edits:[{id:1,op:"dig",radiusMm:1200,pointsMm:[[0,y,0]]}]});
      expect(fieldAt(cut,0,y,0)).toBeGreaterThan(0);
      expect(normalize({...cut,edits:[]})).toEqual(r);
    }
  });
}

it("preserves legacy terrain and validates versioned inputs",()=>{
  expect(landscapeWorld(3,64,"rolling")).toEqual(newRecipe(3));
  expect(landscapeWorld(3,64,"flat").format).toBeUndefined();
  const r=landscapeWorld(3,640,"dunes");
  for (const patch of [{kind:"toString"},{spanMm:0},{roughness:1.5},{roughness:101},{raw:[]}])
    expect(()=>normalize({...r,terrain:{...r.terrain,map:{...r.terrain.map,...patch}}})).toThrow();
  expect(()=>normalize({...r,terrain:{...r.terrain,preset:"rolling-hills"}})).toThrow();
  expect(()=>normalize({...r,terrain:{...r.terrain,heightMm:250000}})).toThrow();
  expect(()=>resizedMap(r,64)).toThrow();
});

it("keeps border heights and conservative layer ranges through resize and cache eviction",()=>{
  const r=landscapeWorld(41,320,"alpine");
  const big=resizedMap(r,640);
  expect(hillsHeight(r,89850,-110000)).toBe(hillsHeight(big,89850,-110000));
  for(const dx of [-2147483648,-1,0,2147483646]) {
    const a=checked({...big,district:[dx,-1]});
    const b=checked({...big,district:[dx+1,-1]});
    const [low,high]=hillRange(a,312,-8,8);
    for(let z=-8000;z<=0;z+=250) {
      const y=hillsHeight(a,320000,z);
      expect(y).toBe(hillsHeight(b,-320000,z));
      expect(y).toBeGreaterThanOrEqual(low);
      expect(y).toBeLessThanOrEqual(high);
    }
  }
});

it("pins v1 millimetre samples so changing the algorithm requires a new version",()=>{
  const samples=Object.entries(landscapes).map(([kind])=>{
    const r=landscapeWorld(73,640,kind as keyof typeof landscapes);
    return [kind,hillsHeight(r,-70281,71813),hillsHeight(r,28011,-53200),hillsHeight(r,160090,18401)];
  });
  expect(samples).toEqual([
    ["alpine",47432,63704,56843],["valley",65561,10135,38588],["dunes",30691,20252,11765],
    ["badlands",54753,56689,53304],["mesas",11114,12164,11568],["volcano",106909,57078,5971],
    ["islands",-11600,-10329,-11598],["fjords",77251,-3391,27969],
    ["canyon",6714,12876,91583],["rockies",51657,47261,48841],
    ["moor",14828,19039,57659],["fold",39568,52231,34820],
  ]);
});

it("bakes bounded erosion once, preserving spawn, atlas edges and the plain preset",()=>{
  const plain=landscapeWorld(73,640,"valley");
  const options={erosion:100,rivers:false,vegetation:false};
  const eroded=checked(generateLandscape(73,640,"valley",100,60,options));
  expect(checkBudget(eroded)).toBe(0);
  expect(eroded.format).toBe(8);
  expect(eroded.studio).toEqual(plain.studio);
  expect(generateLandscape(73,640,"valley",100,60,{...options,erosion:0})).toEqual(plain);
  const east=checked({...eroded,district:[1,0]});
  const reopened=checked(JSON.parse(recipeText(eroded)));
  const samples=(r:typeof plain)=>Array.from({length:128},(_,i)=>hillsHeight(r,5000*(i-64),15000));
  const before=samples(plain),after=samples(eroded);
  expect(after).not.toEqual(before);
  expect(samples(reopened)).toEqual(after);
  expect(samples(plain)).toEqual(before);
  expect(hillsHeight(eroded,0,0)).toBe(hillsHeight(plain,0,0));
  for(let z=-320000;z<=320000;z+=5000){
    const edge=hillsHeight(plain,320000,z);
    expect(hillsHeight(eroded,320000,z)).toBe(edge);
    expect(hillsHeight(east,-320000,z)).toBe(edge);
  }
  const map=eroded.terrain.map!, layer=map.erosion!;
  expect(reopened.terrain.map!.erosion).toBe(layer);
  expect(()=>normalize({...eroded,terrain:{...eroded.terrain,map:{...map,spanMm:64000}}})).toThrow(/depth/);
  for(const patch of [{strength:0},{strength:101},{deltas:""},{deltas:"!".repeat(layer.deltas.length)},
    {deltas:"AQ"+layer.deltas.slice(2)},{ extra:true }]){
    expect(()=>normalize({...eroded,terrain:{...eroded.terrain,map:{...map,erosion:{...layer,...patch}}}})).toThrow();
  }
});
