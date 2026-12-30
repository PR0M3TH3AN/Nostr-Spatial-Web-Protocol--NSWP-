// "Save a full copy" of a landscape built on in place: the strokes leave their own place on the device, which every tab
// shares, only where the copy has them.
import { beforeEach, expect, it, vi } from "vitest";
import { open } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { newRecipe, normalize, type Recipe } from "../src/voxel/recipe.js";

const dig = (seed: number): Recipe => normalize({ ...newRecipe(seed), edits: [{ id: 1, op: "dig", radiusMm: 800, pointsMm: [[0, 4000, seed]] }] });
const copy = dig(13), ours = copy.edits, theirs = JSON.stringify(dig(14).edits);
const land = { world: "a".repeat(24), root: "c".repeat(64), name: "Bellwater", date: 1, thumb: "", seed: 1, count: 0, parent: null };
const last = "forge:regions:" + land.root + ":last";

beforeEach(() => {
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", memory().store);
});

/** What the device holds of that landscape's strokes once a full copy is made of ours. */
async function after(held: string) {
  localStorage.setItem(last, held);
  const page = await open(newRecipe(1), true), load = page.f.load;
  // A level that isn't cut into pieces takes the whole copy on "Edit".
  page.f.stream = { bundled: false, spatial: false, editing: true, overlay: ours, allPins: [], index: { info: land }, draftKey: (prefix: string) => prefix + "regions:" + land.root + ":", cancel() {}, editable: async () => copy };
  page.f.load = async (recipe: Recipe, prefix: string, _: unknown, stream: unknown) => { await load(recipe, prefix); page.f.stream = stream; };
  // The list is read first.
  expect(await page.until(() => { if (page.f.stream && !page.f.hydrating) page.f.editStream(); return !page.f.stream && !page.f.hydrating; }, 4000), page.line() + page.warned.join()).toBe(true);
  expect(page.f.recipe().edits).toEqual(ours);
  return localStorage.getItem(last);
}

it("takes its own strokes along", async () => expect(await after(JSON.stringify(ours))).toBe("[]"), 20000);
it("leaves what another tab built there since", async () => expect(await after(theirs)).toBe(theirs), 20000);
