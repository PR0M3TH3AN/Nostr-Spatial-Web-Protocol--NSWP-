import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { biomeGarden, biomePlants, conifer } from "../src/landscape-biomes.js";
import { generateLandscape } from "../src/landscape-generation.js";
import { isLow } from "../src/flora.js";
import { checkSlot } from "../src/tree-slots.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { hillsHeight } from "../src/voxel/field.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import type { Plant } from "../src/voxel/studio.js";

const tree=(p:Plant)=>!isLow(p.kind);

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
  expect(mountains.filter(tree).every(p=>conifer(p.kind,biomeGarden("rockies")))).toBe(true);
  expect(moor.filter(tree).length).toBeLessThan(moor.length/5);
  expect(moor.filter(p=>p.kind==="grass").length).toBeGreaterThan(moor.length/2);
  expect(fold.filter(p=>tree(p) && !conifer(p.kind,biomeGarden("fold"))).length).toBeGreaterThan(fold.length/3);
  expect(desert.length).toBeLessThan(moor.length);
  expect(desert.every(p=>tree(p) || p.kind==="grass")).toBe(true);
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

// Taken from the Forge before new lands had plants of the library: each seed keeps its places, whatever grows there.
const places={alpine:"d06833fae4ab",valley:"a068c19ad023",dunes:"cc146425c9c4",badlands:"90af6031882f",mesas:"413f4cb4768c",volcano:"598a33e9fc7b",
  islands:"3444d4e5de81",fjords:"e91e0d28888c",canyon:"40edc81b354f",rockies:"1756125b8cb6",moor:"e500deea71ec",fold:"1987f580223e"} as const;
it("plants the same places as before with kinds of the library, the spruce where spruces belong, and never the oldest oak and fern",()=>{
  for(const [kind,hash] of Object.entries(places) as [keyof typeof places,string][]){
    const plants=biomePlants(landscapeWorld(73,320,kind)),garden=biomeGarden(kind);
    expect(createHash("sha256").update(JSON.stringify(plants.map(p=>[p.x,p.z]))).digest("hex").slice(0,12),kind).toBe(hash);
    expect(plants.filter(p=>p.kind==="oak"||p.kind==="fern"),kind).toEqual([]);
    // "pine" is the spruce with a drawing of its own.
    expect(plants.some(p=>p.kind==="pine"),kind).toBe(["alpine","fjords","rockies"].includes(kind));
    for(const [slot,form] of Object.entries(garden))expect(()=>checkSlot(slot as Plant["kind"],form)).not.toThrow();
  }
});
it("saves the designs that stand in a new land, and no others",()=>{
  const r=generateLandscape(73,320,"islands",100,60,{erosion:0,rivers:false,vegetation:true});
  const slots=[...new Set(r.studio!.plants!.map(p=>p.kind))].filter(k=>/^(tree|plant)[A-Z]$/.test(k)).sort();
  expect(Object.keys(r.studio!.paint!.garden!).sort()).toEqual(slots);
  expect(normalize(JSON.parse(JSON.stringify(r)))).toEqual(r);
});
