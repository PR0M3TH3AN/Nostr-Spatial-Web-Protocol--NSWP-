import { expect, it } from "vitest";
import { layerTools } from "../src/layers-seeds.js";
import { fieldReader } from "../src/voxel/field.js";
import { normalize } from "../src/voxel/recipe.js";

it("requires a layers build even with the switch on", () => {
  expect(layerTools("?layers=1")).toBeUndefined();
  const r = normalize({seed:20261108,terrain:{heightMm:0},edits:[
    {id:1,op:"add",radiusMm:4000,pointsMm:[[0,4000,0]],
      profile:{curve:"round",form:"mountain",core:25,height:1600,noise:60,scale:3000}},
  ]});
  const view = {...r,edits:r.edits.map(s=>({...s,reliefSeed:20261109}))};
  expect(fieldReader(view).top(-250,0)).toBe(5572);
});
