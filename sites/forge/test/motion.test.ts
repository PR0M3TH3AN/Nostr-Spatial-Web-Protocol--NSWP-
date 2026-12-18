import { expect, it } from "vitest";
import { defaultMotion, VerticalMotion } from "../src/motion.js";
import { studio, layout } from "../src/voxel/studio.js";
import { normalize } from "../src/voxel/recipe.js";
import { difference, applyEdit } from "../src/collaboration.js";

it("keeps legacy hashes stable, validates percentages and replicates settings in both directions", () => {
  const before = studio();
  const after = layout({ ...before, motion: {...defaultMotion, gravity:0, ground:false} });
  expect(layout(before)).not.toHaveProperty("motion");
  for (const bad of [{gravity:-1}, {gravity:200.2}, {buoyancy:Infinity}, {swim:"yes"}, {ground:0}])
    expect(() => layout({ ...before, motion:{...defaultMotion,...bad} })).toThrow();
  const r = applyEdit(normalize({seed:1,studio:before}), difference(before,after));
  expect(r.studio?.motion).toEqual(after.motion);
  expect(applyEdit(r,difference(after,before)).studio).not.toHaveProperty("motion");
});

it("low gravity extends hang time and zero gravity allows controlled ascent and descent", () => {
  function jump(gravity:number) {
    const vertical = new VerticalMotion();
    let y = 0;
    for(let i=0;i<72;i++) y = vertical.step({...defaultMotion,gravity},1/72,y,0,-Infinity,i===0,false);
    return y;
  }
  expect(jump(100)).toBe(0);
  expect(jump(16)).toBeGreaterThan(2);
  const v = new VerticalMotion(), space={...defaultMotion,gravity:0};
  let y = 0;
  for(let i=0;i<72;i++) y=v.step(space,1/72,y,-8,-Infinity,true,false);
  expect(y).toBeGreaterThan(2);
  for(let i=0;i<144;i++) y=v.step(space,1/72,y,-8,-Infinity,false,true);
  expect(y).toBeLessThan(-1);
});

it("floats at the waterline, lets the player dive and sink, and stops at the bed", () => {
  const v = new VerticalMotion(), lake={...defaultMotion,swim:true};
  let y = 0;
  for(let i=0;i<400;i++) y=v.step(lake,1/72,y,0,4,false,false);
  expect(y).toBeCloseTo(2.8,1);
  for(let i=0;i<72;i++) y=v.step(lake,1/72,y,0,4,false,true);
  expect(y).toBeLessThan(1);
  for(let i=0;i<144;i++) y=v.step({...lake,buoyancy:0},1/72,y,0,4,false,false);
  expect(y).toBe(0);
});
