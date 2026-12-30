import { expect, it } from "vitest";
import { normalize, newRecipe, needsNewer } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { asBackdrop } from "../src/scenery.js";
import { farScenery, FORMAT_WAITING } from "../src/far-switch.js";
import { skyGroups, palettes } from "../src/workspace.js";
import { Skybox } from "../src/skybox.js";
import { Group } from "three";

it("default build refuses fitted copies with or without a declared level and keeps today's controls and view",()=>{
  expect(farScenery).toBe(false);
  expect(skyGroups).not.toContain("Far scenery");
  expect(palettes.Sky.test("fg-far-use")).toBe(false);
  const sky=new Skybox(new Group(),()=>{});
  sky.mesh.geometry.setIndex([0,1,2]);
  sky.show(true);expect(sky.mesh.visible).toBe(false);
  sky.show(false);expect(sky.mesh.visible).toBe(true);
  const r={...newRecipe(2),studio:{...studio(),backdrop:{...asBackdrop(newRecipe(3)),fit:true}}};
  expect(needsNewer({...r,format:FORMAT_WAITING})).toBe(true);
  expect(()=>normalize({...r,format:FORMAT_WAITING})).toThrow(/newer Forge/);
  expect(()=>normalize(r)).toThrow(/newer Forge/);
});
