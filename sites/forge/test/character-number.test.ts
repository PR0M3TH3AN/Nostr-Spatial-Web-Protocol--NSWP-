// A character's number comes from all that every reader takes, so that a new one doesn't get the number of one that is gone.
import { afterEach, expect, it, vi } from "vitest";
import { chrPick } from "../src/character-level-edit.js";
import type { ChrAnchor } from "../src/character-level-data.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { fileOf, fromFile } from "../src/library.js";
import { joinCast } from "../src/character-join.js";
import { normalize, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

const most = 2147483647;
const one = (id: number, x: number): ChrAnchor => ({ id, who: "dog", x, y: 0, z: 9000, size: 100, turn: 0, mode: "roam", ring: 3000 });
const world = (cast?: ChrAnchor[]) => normalize({ seed: 26, studio: { ...studio(), ...(cast ? { cast } : {}) } } as unknown as Recipe);
afterEach(() => { vi.restoreAllMocks(); });

it("is drawn from the whole range, and never one that is taken", () => {
  const by = vi.spyOn(Math, "random");
  by.mockReturnValue(0); expect(chrPick.free(() => false)).toBe(1);
  by.mockReturnValue(1 - 2 ** -53); expect(chrPick.free(() => false)).toBe(most);
  by.mockReturnValueOnce(0.5).mockReturnValueOnce(0.75); expect(chrPick.free((id) => id === 1073741824)).toBe(1610612736);
});
it("a world with the highest numbers opens, is saved and goes to those who build along unchanged", async () => {
  const cast = [one(most, 0), one(most - 1, 9000)], r = world(cast), root = await stateRoot(r);
  expect(r.studio!.cast).toEqual(cast);
  expect(recipeText(normalize(JSON.parse(recipeText(r))))).toBe(recipeText(r));
  const info = { world: "a".repeat(24), name: "High numbers", root, date: 1, seed: r.seed, count: 0, parent: null, thumb: "A".repeat(192) };
  const back = await fromFile(fileOf({ info, recipe: r }));
  expect([await stateRoot(back.recipe), back.recipe.studio!.cast]).toEqual([root, cast]);
  const empty = world(), joined = applyEdit(empty, difference(empty.studio!, r.studio!));
  expect(recipeText(joined)).toBe(recipeText(r));
  const moved = world([cast[0]!, { ...cast[1]!, x: 5000 }]);
  expect(recipeText(applyEdit(joined, difference(joined.studio!, moved.studio!)))).toBe(recipeText(moved));
});
it("two that drew the highest one at once are told apart, by a number that every reader takes", () => {
  expect(joinCast([], [one(most, 9000)], [one(most, 0)])).toEqual([one(most, 0), one(1, 9000)]);
});
