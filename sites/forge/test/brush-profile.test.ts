import { expect, it } from "vitest";
import { chunkField, fieldAt, fieldReader } from "../src/voxel/field.js";
import { normalize, recipeText, type BrushProfile, type Stroke } from "../src/voxel/recipe.js";
import { applyEdit } from "../src/collaboration.js";

const profile: BrushProfile = {curve:"round", height:400, core:0, noise:0, scale:2000};
const stroke: Stroke = {id:1, op:"add", radiusMm:2000, pointsMm:[[0,4000,0]], profile};
const make = (...edits: Stroke[]) => normalize({seed:7, terrain:{heightMm:0}, edits});
const top = (s: Stroke) => fieldReader(make(s)).top;

it("uses a measured falloff and leaves the original volume brush unchanged", () => {
  const rise = top(stroke);
  expect([0,500,1000,1500,2000].map(x=>rise(x,0))).toEqual([4400,4337,4200,4062,4000]);
  expect(top({...stroke,op:"dig"})(1000,0)).toBe(3800);
  expect(top({...stroke,profile:{...profile,core:50}})(1000,0)).toBe(4400);
  expect(top({...stroke,profile:{...profile,curve:"ridge"}})(1000,0)).toBe(4100);
  expect(top({...stroke,profile:undefined})(0,0)).toBe(6000);
  expect(fieldAt(make(stroke),0,1500,0)).toBe(-2500);
});

it("levels to the first sample, without bridging large voids or digging through another floor", () => {
  const level: Stroke = {...stroke, op:"dig", profile:{...profile,curve:"level"},pointsMm:[[0,4500,0],[2000,4500,0]]};
  expect(top(level)(1750,0)).toBe(4500);
  expect(top({...level,pointsMm:[[0,7000,0]]})(0,0)).toBe(4000);
  expect(top({...stroke,op:"smooth",strength:3,pointsMm:[[0,3800,0]]})(0,0)).toBe(3800);
});

it("keeps noise stable when input samples are subdivided, and rejects unknown or out of range settings", () => {
  const p = {...profile,noise:80};
  const a: Stroke = {...stroke,profile:p,pointsMm:[[-2000,4000,0],[2000,4000,0]]};
  const b: Stroke = {...a,pointsMm:[[-2000,4000,0],[0,4000,0],[2000,4000,0]]};
  const heights = (s: Stroke) => Array.from({length:17},(_,i)=>top(s)(i*250-2000,0));
  expect(heights(a)).toEqual(heights(b));
  expect(heights(a)).not.toEqual(heights({...a,profile:{...p,scale:1000}}));
  for (const bad of [{core:86},{height:0},{noise:101},{scale:0},{curve:"code"},{other:1},{height:1.5}])
    expect(()=>normalize({seed:1,edits:[{...stroke,profile:{...p,...bad}}]})).toThrow();
});

it("replays all four weather stamps through co-op, saved JSON, preview and both sides of a mesh seam", () => {
  const results = new Set<string>();
  for (const pattern of ["runoff","strata","gullies","scree"] as const) {
    const s: Stroke = {...stroke,op:"erode",pattern,strength:2,profile:{...profile,noise:50}};
    const r = applyEdit(make(), {stroke:s});
    expect(normalize(JSON.parse(recipeText(r)))).toEqual(make(s));
    const right = chunkField(r,{cx:0,cy:0,cz:0}),left=chunkField(r,{cx:-1,cy:0,cz:0});
    const sample = fieldReader(r,fieldReader(make()));
    const seam = [];
    for(let z=0;z<=2000;z+=250) {
      const value = fieldAt(r,0,4000,z);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(sample(0,4000,z)).toBe(value);
      for (const c of [left,right]) {
        const index = -c.origin[0]+c.size*(16-c.origin[1]+c.size*(z/250-c.origin[2]));
        expect(c.values[index]).toBe(value);
        if (z===0) expect(c.wear![index]).toBeGreaterThan(0);
      }
      seam.push(value);
    }
    results.add(seam.join());
  }
  expect(results.size).toBe(4);
});
