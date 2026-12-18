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
