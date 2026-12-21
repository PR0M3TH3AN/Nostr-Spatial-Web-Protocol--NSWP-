import { Shade } from "../src/shade.js";
import { plantHeight } from "../src/growth.js";
import { expect, it } from "vitest";
import { waterFromBuffers,waterGeometry } from "../src/water-geometry.js";
import { Landscape } from "../src/landscape.js";
import { prepareCover } from "../src/region-cover.js";
import { fieldReader, restoreBed } from "../src/voxel/field.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

it("transfers road masks, water, root heights and bed windows together and allows repainting", () => {
  const r = newRecipe(17,640), s = studio();
  r.studio = s;
  r.terrain.heightMm = 0;
  s.marks = [
    {kind:"forest",radius:5000,points:[[254000,-14000,0],[258000,-15000,0]]},
    {kind:"pond",natural:true,radius:2500,depth:800,points:[[256000,0,3900]]},
    {kind:"road",radius:1100,road:{surface:"dirt",line:"None",walk:0},points:[[256000,-11000,0],[256000,-19000,0]]},
  ];
  const pre = prepareCover(r), reference = fieldReader(r);
  expect(pre.plants.length).toBeGreaterThan(0);
  const other = structuredClone(r);
  const transfer = pre.plan.transferCover();
  transfer.push(pre.clear.buffer,pre.water!.index.buffer,...pre.water!.attributes.map(a=>a.data.buffer));
  const clone = structuredClone(pre,{transfer});
  expect(pre.water!.index.byteLength).toBe(0);
  expect(pre.plan.atlas.byteLength).toBe(0);
  const plan = Landscape.restore(clone.plan);
  const surface=waterFromBuffers(clone.water!), direct=waterGeometry(plan);
  expect(surface.boundingSphere).toEqual(direct.boundingSphere);
  expect(surface.index!.array).toEqual(direct.index!.array);
  for(const [name,attribute] of Object.entries(direct.attributes)){
    expect(surface.attributes[name].itemSize).toBe(attribute.itemSize);
    expect(surface.attributes[name].array).toEqual(attribute.array);
  }
  expect(clone.clear.length).toBe(clone.plants.length);
  expect(clone.clear.every(v=>v===1)).toBe(true);
  restoreBed(other,clone.bed);
  const sample = fieldReader(other);
  for(const x of [255750,256000,256250]){
    expect(plan.level(x,0)).toBe(3900);
    expect(sample.top(x,0)).toBe(reference.top(x,0));
    expect(plan.roads.has(x,-15000)).toBe(true);
  }
  for(const [i,p] of clone.plants.entries()){
    expect(sample.top(p.x,p.z)).toBe(clone.heights[i]);
    expect(plan.roads.has(p.x,p.z)).toBe(false);
  }
  plan.compile({...s,marks:[]},[],()=>true);
  expect(plan.roads.has(256000,-15000)).toBe(false);
  expect(plan.wet).toBe(false);
});

it("prepares the same canopy as live edits and clears old coverage on replacement", () => {
  const r = newRecipe(17,640), s = studio();
  r.studio=s;
  r.terrain.heightMm=0;
  s.plants=[{kind:"pine",x:0,z:0},{kind:"pine",x:1500,z:-800}];
  const c=prepareCover(r), shade=new Shade();
  expect(c.canopy?.some(v=>v>0)).toBe(true);
  shade.clear(640);
  for(const p of c.plants)shade.canopy(p.x/1000,p.z/1000,plantHeight(p,s.paint?.garden)*.55);
  const reference = shade["data"].slice();
  expect(c.canopy?.every((v,i)=>v===reference[i])).toBe(true);
  shade.canopy(14,12,8);
  shade.clear(640,c.canopy);
  expect(shade["data"].every((v,i)=>v===reference[i])).toBe(true);
  shade.clear(640);
  expect(shade["data"].some(v=>v!==0)).toBe(false);
});

it("restores generated and authored plant rows incrementally in root order",async()=>{
  const {packPlants,unpackPlants}=await import("../src/region-cover.js");
  const plants=Array.from({length:6902},(_,i):import("../src/voxel/studio.js").Plant=>
    i===300 ? {kind:"oak",x:320000,z:-320000,detached:true,form:{seed:123}} :
    i===40 ? {kind:"pine",x:0,z:1} : {kind:i%2?"grass":"fern",x:i,z:-i-1,scale:i%251});
  const packedPlants=packPlants(plants);
  const r=newRecipe(17,640);
  r.studio=studio();
  const cover=structuredClone({...prepareCover(r),packedPlants},{transfer:[packedPlants.rows.buffer]});
  expect(packedPlants.rows.byteLength).toBe(0);
  const steps=unpackPlants(cover);
  expect(steps.next().done).toBe(false);
  expect(cover.plants.length).toBe(256);
  for(const _ of steps){ /* finish the same revision */ }
  expect(cover.plants).toEqual(plants);
  expect(cover.packedPlants).toBeUndefined();
});
