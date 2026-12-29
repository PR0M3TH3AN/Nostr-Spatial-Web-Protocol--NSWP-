import { expect, it } from "vitest";
import { sharing, stateOf, unsaved, madeOf, placedOf } from "../src/drafts.js";
import { behindWords, guestWords, lookedWords, ONLY_HERE } from "../src/library.js";
import { FORMAT, needsNewer, newerWords, newRecipe, recipeText, type Recipe } from "../src/voxel/recipe.js";

const hash = (n: number) => n.toString(16).padStart(64, "0");
const stroke = (id: number, x = id) => ({ id, x }) as unknown as Recipe["edits"][number];
const world = (seed: number, edits: number[], studio?: object, format?: number) =>
  JSON.stringify({ ...newRecipe(seed), edits: edits.map((n) => stroke(n)), ...(studio ? { studio } : {}), ...(format ? { format } : {}) });
const plant = (x: number) => ({ kind: "oak", x, z: 0 });
function look(kept: Record<number, string>, listed: number[] = [], onScreen?: number, last?: number) {
  const share = sharing(), states = Object.entries(kept).map(([n, text]) => stateOf(hash(Number(n)), text, FORMAT)).filter((s) => !!s).map(share);
  const got = unsaved(states, new Set([...listed, ...(onScreen === undefined ? [] : [onScreen])].map(hash)), last === undefined ? null : hash(last));
  return got.map((d) => ({ ...d, root: parseInt(d.root, 16), roots: d.roots.map((r) => parseInt(r, 16)).sort((a, b) => a - b) }));
}

it("shows a drawing once, at its furthest, however many strokes kept a state of it", () => {
  const got = look({ 1: world(5, [1]), 2: world(5, [1, 2]), 3: world(5, [1, 2, 3]), 4: world(9, [7]) });
  expect(got).toMatchObject([{ root: 3, strokes: 3, seed: 5, side: 64, newer: false }, { root: 4, strokes: 1 }]);
  expect(got[0].roots).toEqual([1, 2, 3]);
});
it("joins the states before and after the first stroke", () => {
  // The state that has both comes last, and still brings the two together.
  expect(look({ 1: world(5, [], { plants: [plant(1)] }), 2: world(5, [1]), 3: world(5, [1, 2], { plants: [plant(1), plant(2)] }) })).toMatchObject([{ root: 3, placed: 2 }]);
});
it("leaves out what a list shows, what is on screen, and an empty landscape", () => {
  const kept = { 1: world(5, [1]), 2: world(5, [1, 2]), 3: world(6, [4]), 4: world(1, []) };
  expect(look(kept, [2], 3)).toEqual([]);
  // Drawn on after the last save: that part is in no list. The saved state is never among what Delete takes away.
  expect(look(kept, [1], 3)).toMatchObject([{ root: 2, roots: [2] }]);
});
it("shows two drawings begun from one saved world as two, and Delete takes one", () => {
  const kept = { 1: world(5, [1]), 2: world(5, [1, 20]), 3: world(5, [1, 20, 21]), 4: world(5, [1, 40]), 5: world(5, [1, 40, 41]), 6: world(5, [1, 40, 41, 42]) };
  expect(look(kept, [1])).toMatchObject([{ root: 6, roots: [4, 5, 6], kin: true, small: false }, { root: 3, roots: [2, 3], kin: true, small: false }]);
  // One of them saved: the other is still found, and nothing of the saved one goes with it.
  expect(look(kept, [1, 6])).toMatchObject([{ root: 3, roots: [2, 3], small: false }]);
  // Where nothing was saved, the common beginning belongs to neither, and goes with the last one.
  expect(look(kept).map((d) => d.roots)).toEqual([[4, 5, 6], [2, 3]]);
  const { 4: _a, 5: _b, 6: _c, ...rest } = kept;
  expect(look(rest).map((d) => d.roots)).toEqual([[1, 2, 3]]);
});
it("puts single steps last, never away, and never into another drawing's Delete", () => {
  const got = look({ 1: world(5, [1, 2]), 2: world(5, [1, 2, 3]), 3: world(5, [1, 2, 9]), 4: world(5, [1, 2, 3, 4]) });
  expect(got).toMatchObject([{ root: 4, roots: [2, 4], small: false }, { root: 3, roots: [3], small: true }]);
});
it("Delete leaves a drawing on other ground, though it began with the same stroke", () => {
  const on = (heightMm: number, edits: number[], studio?: object) => { const r = newRecipe(5); return JSON.stringify({ ...r, terrain: { ...r.terrain, heightMm }, edits: edits.map((n) => stroke(n)), ...(studio ? { studio } : {}) }); };
  const kept = { 1: on(1000, [1]), 2: on(2000, [1]), 3: on(2000, [1, 2]) };
  expect(look(kept, [], undefined, 1)).toMatchObject([{ root: 3, roots: [2, 3] }]);
  // The other one is deleted: this one is found now.
  expect(look({ 1: kept[1] })).toMatchObject([{ root: 1, roots: [1] }]);
  // Another sky on the way is still the same drawing, and one press takes all of it.
  expect(look({ 1: on(0, [1], { sky: { hour: 9 } }), 2: on(0, [1, 2], { sky: { hour: 18 } }) })).toMatchObject([{ root: 2, roots: [1, 2] }]);
});
it("takes a thing moved many times for one drawing, the newest state first", () => {
  const at = (n: number) => world(5, [1], { plants: [0, 1, 2, 3, 4, 5].map((i) => plant(i < n ? 100 + i : i)) });
  const got = look({ 1: at(0), 2: at(1), 3: at(2), 4: at(3), 5: at(4), 6: at(5), 7: at(6) }, [], undefined, 7);
  expect(got).toHaveLength(7);
  expect(got.filter((d) => !d.small)).toMatchObject([{ root: 7 }]);
});
it("shares what states have in common, whichever comes first", () => {
  for (const order of [[1, 2, 3], [3, 2, 1], [2, 3, 1]]) {
    const share = sharing(), states = order.map((n) => share(stateOf(hash(n), world(5, [1, 2, 3].slice(0, n)), FORMAT)!));
    expect(new Set(states.map((s) => s.lists.edits.all)).size).toBe(1);
    expect(states.map((s) => s.lists.edits.n)).toEqual(order);
    expect(states[0].lists.edits.all.chain).toHaveLength(3);
  }
});
it("finds a drawing this Forge can't read, and says so", () => {
  expect(look({ 1: world(5, [], { plants: [{ kind: "not known yet", x: 1 }] }, FORMAT + 1), 2: "{broken", 3: "null" })).toMatchObject([{ root: 1, newer: true }]);
  expect(needsNewer(JSON.parse(recipeText(newRecipe(1))))).toBe(false);
  expect(needsNewer(null)).toBe(false);
  expect(needsNewer({ format: FORMAT + 1 })).toBe(true);
});
it("says so of the numbers that were passed over as well, just as opening the drawing does", () => {
  for (const format of [25, 26, 36, 37, 45, FORMAT, FORMAT + 1]) {
    const text = world(1, [1], undefined, format);
    expect(stateOf(hash(1), text, FORMAT)?.newer, String(format)).toBe(needsNewer(JSON.parse(text)));
  }
  expect(look({ 1: world(1, [1], undefined, 26), 2: world(2, [1], undefined, 40) }).map((d) => d.newer)).toEqual([true, true]);
});
it("tells a newer world from a broken one in the look for missing worlds", () => {
  const base = { found: [], broken: 0, read: 3, stopped: false, sure: true, own: false };
  expect(newerWords(1)).toBe("1 world was made with a newer Forge. Reload this page to open it.");
  expect(lookedWords({ ...base, newer: 1 })).toContain(newerWords(1));
  expect(lookedWords({ ...base, newer: 2 })).toContain("2 worlds were made with a newer Forge.");
  expect(lookedWords({ ...base, broken: 1 })).not.toContain("newer Forge");
});

it("what is only in this browser says what clearing it does", () => {
  expect(guestWords(0)).not.toContain("deletes");
  for (const words of [guestWords(1), guestWords(3), behindWords(1), ONLY_HERE]) expect(words).toContain("Only in this browser. Clearing its site data deletes it.");
  expect(behindWords(1)).toMatch(/^1 world isn't in your account yet\. /);
  expect(behindWords(12)).toBe("12 worlds aren't in your account yet. Only in this browser. Clearing its site data deletes them.");
});

it("says what a version holds, and of one with lamps alone never that it has no strokes", () => {
  expect([madeOf(0, 4), madeOf(1, 1), madeOf(12, 0), madeOf(0, 0)]).toEqual([["4 things placed"], ["1 stroke", "1 thing placed"], ["12 strokes"], []]);
  expect(placedOf({ studio: { lights: [1, 2], blocks: [1], sky: 5 } })).toBe(3);
  expect([placedOf({}), placedOf(null)]).toEqual([0, 0]);
});
