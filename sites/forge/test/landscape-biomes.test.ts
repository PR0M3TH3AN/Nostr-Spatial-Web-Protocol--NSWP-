import { expect, it } from "vitest";
import { biomePlants } from "../src/landscape-biomes.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { hillsHeight } from "../src/voxel/field.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import type { Plant } from "../src/voxel/studio.js";

const tree=(p:Plant)=>p.kind==="pine" || p.kind==="oak";

it("plants stay editable, bounded and deterministic across all map sizes",()=>{
  expect(biomePlants(newRecipe(73))).toEqual([]);
  for(const [side,cap] of [[64,140],[320,1100],[640,2200]] as const){
    const r=landscapeWorld(73,side,"fold");
    const plants=biomePlants(r);
    expect(plants).toEqual(biomePlants(normalize(r)));
    expect(plants.length).toBeGreaterThan(0);
    expect(plants.length).toBeLessThanOrEqual(cap);
    expect(plants.every(p=>p.x*p.x+p.z*p.z>=5000*5000)).toBe(true);
    expect(new Set(plants.map(p=>p.x+","+p.z)).size).toBe(plants.length);
    r.studio!.plants=plants;
    const saved=normalize(r);
    expect(saved.studio!.plants).toEqual(plants);
    saved.studio!.plants!.shift();
    expect(normalize(saved).studio!.plants).toEqual(plants.slice(1));
  }
});

it("favors distinct local planting mixes for the four regional terrains",()=>{
  const sample=(kind:"canyon"|"rockies"|"moor"|"fold")=>biomePlants(landscapeWorld(73,640,kind));
  const mountains=sample("rockies"),moor=sample("moor"),fold=sample("fold"),desert=sample("canyon");
  expect(mountains.filter(tree).length).toBeGreaterThan(50);
  expect(mountains.some(p=>p.kind==="oak")).toBe(false);
  expect(moor.filter(tree).length).toBeLessThan(moor.length/5);
  expect(moor.filter(p=>p.kind==="grass").length).toBeGreaterThan(moor.length/2);
  expect(fold.filter(p=>p.kind==="oak").length).toBeGreaterThan(fold.length/3);
  expect(desert.length).toBeLessThan(moor.length);
  expect(desert.some(p=>p.kind==="fern")).toBe(false);
});

it("rejects wet roots, bank shoulders, snow and cliffs without moving unaffected plants",()=>{
  const r=landscapeWorld(73,320,"valley");
  r.studio!.paint!.geology!.snow=24000;
  const dry=biomePlants(r);
  const x=dry[0].x;
  r.studio!.marks=[{kind:"river",natural:true,radius:2000,points:[[x,-160000,4500],[x,160000,4000]]}];
  const survivors=biomePlants(r);
  // 2 m radius, 0.96 m blended bank and 1 m root clearance.
  expect(survivors).toEqual(dry.filter(p=>Math.abs(p.x-x)>=3960));
  expect(survivors.length).toBeGreaterThan(0);
  expect(survivors.every(({x,z})=>{
    const h=hillsHeight(r,x,z);
    return h>=r.studio!.sea!+400 && h<24000 &&
      Math.abs(hillsHeight(r,x-600,z)-h)<=450 && Math.abs(hillsHeight(r,x,z+600)-h)<=450;
  })).toBe(true);
});
