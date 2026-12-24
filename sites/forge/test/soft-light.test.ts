import { expect, it } from "vitest";
import { applyEdit, difference } from "../src/collaboration.js";
import { checked } from "../src/library.js";
import { resizedMap } from "../src/map-size.js";
import { FORMAT, newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

const world = (light?: unknown) => normalize({ ...newRecipe(4), studio: { ...studio(), ...(light === undefined ? {} : { light }) } } as never);

it.each(["soft", "bare"])("reads a world that chose the %s light, and saves it again", (light) => {
  const r = world(light);
  expect([r.format, r.studio!.light]).toEqual([19, light]); expect(FORMAT).toBeGreaterThanOrEqual(19);
  expect(recipeText(JSON.parse(recipeText(r)))).toBe(recipeText(r));
  expect(checked(r).studio!.light).toBe(light); expect(resizedMap(r, 320).studio!.light).toBe(light);
});
it("leaves every other world as it was, and refuses a light it doesn't know", () => {
  expect(world().format).toBeUndefined(); expect(recipeText(world())).not.toContain("light\":");
  for (const bad of ["deep", "", null, 1, {}]) expect(() => world(bad)).toThrow();
});
it("is one change for Undo and for people building together, both ways", () => {
  const a = world(), b = world("soft");
  expect(difference(a.studio!, b.studio!)).toEqual({ patch: [["light", "soft"]] });
  expect(applyEdit(a, difference(a.studio!, b.studio!))).toEqual(b);
  expect(applyEdit(b, difference(b.studio!, a.studio!)).studio).toEqual(a.studio);
});
