import { expect, it } from "vitest";
import { arches } from "../src/quest-arches.js";
import { recipeText } from "../src/voxel/recipe.js";
import { validateClearance } from "../src/voxel/architecture.js";

it("the hall of arches is a world every reader of format 52 opens", () => {
  const world = arches();
  expect(world.format).toBe(52);
  expect(recipeText(world).length).toBeLessThan(6000);
  expect(() => validateClearance(world.studio!)).not.toThrow();
  expect(world.studio!.blocks[0]!.cuts).toHaveLength(5);
});
