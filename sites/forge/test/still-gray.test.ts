import { expect, it } from "vitest";
import { newRecipe, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { lakeside } from "../src/lakeside.js";
import { showsLines } from "../src/still-gray.js";

const having = (more: Partial<Studio>): Recipe => ({ ...newRecipe(1), studio: { ...studio(), ...more } });
const gray = having({ blocks: lakeside().studio!.blocks.slice(0, 1) }), painted = having({ surface: "natural" });
const building = { playing: false, published: false }, maker = { playing: true, published: false }, visitor = { playing: true, published: true };
const shows = (who: Parameters<typeof showsLines>[0]) => [newRecipe(1), gray, painted].map((r) => showsLines(who, () => r));

it("keeps the measured lines for makers in their own world while its ground is gray, whatever stands on it", () => {
  expect(shows(building)).toEqual([true, true, true]);
  expect(shows(maker)).toEqual([true, true, false]);
});

it("never shows them to a visitor, nor on a walk through a world somebody else hosts", () => {
  expect(shows(visitor)).toEqual([false, false, false]);
  expect(shows({ ...maker, team: { active: true, hosting: false } })).toEqual([false, false, false]);
  expect(shows({ ...maker, team: { active: true, hosting: true } })).toEqual([true, true, false]);
  expect(shows({ ...maker, team: { active: false, hosting: false } })).toEqual([true, true, false]);
});
