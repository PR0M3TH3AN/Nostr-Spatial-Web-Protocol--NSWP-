import { expect, it, vi } from "vitest";
import { Forge } from "../src/forge.js";
import { groundSample } from "../src/recent-ground.js";
import { stressWorld640 } from "../src/stress640.js";
import { fieldReader } from "../src/voxel/field.js";
import { newRecipe } from "../src/voxel/recipe.js";

it("rechecks eye clearance every frame without rebuilding the same seven field values", () => {
  const recipe = newRecipe(7);
  const first = vi.fn(() => 5);
  const f = Object.assign(Object.create(Forge.prototype), {
    published: true, displayed: {recipe}, reader: () => first,
  });
  for (let i = 0; i < 72; i++) expect(f.eyeClear(recipe, 4.4, 1.6, 7.2)).toBe(true);
  expect(first).toHaveBeenCalledTimes(7);
  // A millimeter of motion, a preview and edit mode must all read the field.
  expect(f.eyeClear(recipe, 4.401, 1.6, 7.2)).toBe(true);
  expect(first).toHaveBeenCalledTimes(14);
  first.mockReturnValue(-1);
  expect(f.eyeClear({...recipe}, 4.4, 1.6, 7.2)).toBe(false);
  f.published = false;
  expect(f.eyeClear(recipe, 4.4, 1.6, 7.2)).toBe(false);
  f.exploring = true;
  const second = vi.fn(() => -1);
  f.reader = () => second;
  expect(f.eyeClear(recipe, 4.4, 1.6, 7.2)).toBe(false);
  expect(f.eyeClear({ ...recipe, studio: { motion: { ground: false } } }, 4.4, 1.6, 7.2)).toBe(true);
  expect(second).toHaveBeenCalledTimes(1);
});

it("matches raw field values at 256 random columns, surfaces and colliding coordinates", () => {
  const read = fieldReader(stressWorld640());
  let seed = 72;
  const pick = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 640001) - 320000;
  for (let i = 0; i < 256; i++) {
    const x = pick(), z = pick(), top = read.top(x, z);
    for (const y of [top - 1, top, top + 1, pick()]) {
      const expected = read(x, y, z);
      expect(groundSample(read, x, y, z)).toBe(expected);
      expect(groundSample(read, x, y, z)).toBe(expected);
    }
  }
  const id = (x: number) => x;
  for (const x of [0, 2 ** 32, 0, .1, .2, -(2 ** 32)]) expect(groundSample(id, x, 0, 0)).toBe(x);
});
