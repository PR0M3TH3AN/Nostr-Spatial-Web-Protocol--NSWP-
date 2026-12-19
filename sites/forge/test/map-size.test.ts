import { expect, it } from "vitest";
import { resizedMap } from "../src/map-size.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { highlands } from "../src/highlands.js";

it("extends a populated map without moving buildings, plants, water or sculpt strokes", () => {
  const r=normalize(highlands());
  const large=resizedMap(r,640);
  expect(large.boundsMm[3]).toBe(320000);
  expect({...large,boundsMm:r.boundsMm}).toEqual(r);
  expect(()=>resizedMap(r,64)).toThrow();
  expect(()=>resizedMap({...large,district:[1,1]},320)).toThrow(/districts/);
});

it("guards paint and sculpt radii as well as object positions", () => {
  const r=newRecipe(2,320);
  expect(resizedMap(r,64)).toEqual(newRecipe(2));
  expect(()=>resizedMap({...r,edits:[{id:1,op:"add",radiusMm:1200,pointsMm:[[31500,4000,0]]}]},64)).toThrow(/Terrain/);
  expect(()=>resizedMap({...r,studio:{...studio(),marks:[{kind:"forest",radius:2000,points:[[0,-31000,4000]]}]}},64)).toThrow(/paint/);
  expect(()=>resizedMap({...r,studio:{...studio(),lights:[{x:50000,y:7000,z:0,color:0xffffff,power:100,range:5000}]}},64)).toThrow(/fit/);
});
