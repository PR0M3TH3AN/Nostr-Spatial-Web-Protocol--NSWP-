import { expect, it } from "vitest";
import { unsaved } from "../src/drafts.js";
import { lookedWords } from "../src/library.js";
import { FORMAT, needsNewer, newerWords, newRecipe, recipeText, type Recipe } from "../src/voxel/recipe.js";

const hash = (n: number) => n.toString(16).padStart(64, "0");
const stroke = (id: number, x = id) => ({ id, x }) as unknown as Recipe["edits"][number];
const world = (seed: number, edits: number[], studio?: object, format?: number) =>
  JSON.stringify({ ...newRecipe(seed), edits: edits.map((n) => stroke(n)), ...(studio ? { studio } : {}), ...(format ? { format } : {}) });
const plant = (x: number) => ({ kind: "oak", x, z: 0 });
async function look(kept: Record<number, string>, listed: number[] = [], onScreen?: number) {
  const roots = Object.keys(kept).map((n) => hash(Number(n)));
  const got = await unsaved(roots, async (r) => kept[parseInt(r, 16)] ?? null, listed.map((n) => ({ root: hash(n) })), onScreen === undefined ? null : hash(onScreen), FORMAT);
  return got.map((d) => ({ ...d, root: parseInt(d.root, 16), roots: d.roots.map((r) => parseInt(r, 16)) }));
}

it("shows a drawing once, at its furthest, however many strokes kept a state of it", async () => {
  const got = await look({ 1: world(5, [1]), 2: world(5, [1, 2]), 3: world(5, [1, 2, 3]), 4: world(9, [7]) });
  expect(got).toMatchObject([{ root: 3, strokes: 3, seed: 5, side: 64, newer: false }, { root: 4, strokes: 1 }]);
  expect(got[0].roots.sort()).toEqual([1, 2, 3]);
});
it("joins the states before and after the first stroke", async () => {
  // The state that has both comes last, and still brings the two together.
  expect(await look({ 1: world(5, [], { plants: [plant(1)] }), 2: world(5, [1]), 3: world(5, [1, 2], { plants: [plant(1), plant(2)] }) })).toMatchObject([{ root: 3, placed: 2 }]);
});
it("leaves out what a list shows, what is on screen, and an empty landscape", async () => {
  const kept = { 1: world(5, [1]), 2: world(5, [1, 2]), 3: world(6, [4]), 4: world(1, []) };
  expect(await look(kept, [2], 3)).toEqual([]);
  // Drawn on after the last save: that part is in no list. The saved state is never among what Delete takes away.
  expect(await look(kept, [1], 3)).toMatchObject([{ root: 2, roots: [2] }]);
});
it("finds a drawing this Forge can't read, and says so", async () => {
  expect(await look({ 1: world(5, [], { plants: [{ kind: "not known yet", x: 1 }] }, FORMAT + 1), 2: "{broken", 3: "null" })).toMatchObject([{ root: 1, newer: true }]);
  expect(needsNewer(JSON.parse(recipeText(newRecipe(1))))).toBe(false);
  expect(needsNewer(null)).toBe(false);
  expect(needsNewer({ format: FORMAT + 1 })).toBe(true);
});
it("tells a newer world from a broken one in the look for missing worlds", () => {
  const base = { found: [], broken: 0, read: 3, stopped: false, sure: true, own: false };
  expect(newerWords(1)).toBe("1 world was made with a newer Forge. Reload this page to open it.");
  expect(lookedWords({ ...base, newer: 1 })).toContain(newerWords(1));
  expect(lookedWords({ ...base, newer: 2 })).toContain("2 worlds were made with a newer Forge.");
  expect(lookedWords({ ...base, broken: 1 })).not.toContain("newer Forge");
});
