// Out of the Forge to the dev world, and back: what is open must be open again afterwards, or nobody leaves.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { open } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { newRecipe, normalize, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { noteTourLeft, worldLeft } from "../src/room-and-back.js";

/** Our own map and somebody's published one, as this test hands them out. */
const maps: { example: () => Promise<unknown>; start: () => Promise<unknown> } = vi.hoisted(() => ({ example: async () => { throw Error("gone"); }, start: async () => { throw Error("gone"); } }));
vi.mock("../src/blossom-tiles.js", async (real) => {
  const all = await real<typeof import("../src/blossom-tiles.js")>();
  return { ...all, BlossomTiles: Object.assign(Object.create(all.BlossomTiles), { example: () => maps.example(), start: () => maps.start() }) };
});
vi.mock("../src/cloud.js", async (real) => {
  const all = await real<typeof import("../src/cloud.js")>();
  return { ...all, inspectPost: async (e: { id: string }) => (e.id === post.id ? { tiles: {}, info: land } : all.inspectPost(e as never)) };
});
vi.stubGlobal("__devWorld", { halls: [{ id: "worlds", name: "Our worlds", color: "#8fe04c" }], doors: [{ id: "van", hall: "worlds", name: "Van", line: "", to: { path: "/?tour=van" } }] });

const dig = (seed: number): Recipe => normalize({ ...newRecipe(seed), edits: [{ id: 1, op: "dig", radiusMm: 800, pointsMm: [[0, 4000, seed]] }] });
const drawing = dig(13), whole = dig(14), strokes = JSON.stringify(drawing.edits), theirs = JSON.stringify(whole.edits);
const post = { id: "d".repeat(64), kind: 1, pubkey: "e".repeat(64), created_at: 1, tags: [["x", "c".repeat(64)]], content: "", sig: "f".repeat(128) };
const land = { world: "a".repeat(24), root: "c".repeat(64), name: "Bellwater", date: 1, thumb: "", seed: 1, count: 0, parent: null };
const slot = "forge:regions:" + land.root + ":";
const stream = (more: object) => ({ bundled: false, spatial: true, editing: false, overlay: [] as unknown[], allPins: [], index: { info: land }, draftKey: (prefix: string) => prefix + "regions:" + land.root + ":", cancel() {}, editable: async () => whole, ...more });

let tab: ReturnType<typeof memory>;
beforeEach(() => {
  tab = memory();
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("sessionStorage", tab.store);
});
afterEach(() => vi.restoreAllMocks());

/** A guest's page with this open, and a press on "Walk through the halls". */
async function leaving(recipe: Recipe | null, level?: object) {
  const page = await open(newRecipe(1), true), went: string[] = [];
  Object.assign(location, { assign: (to: string) => went.push(to) });
  expect(await page.until(() => page.label("fg-dev"), 4000), page.line()).toBe(true);
  if (recipe) await page.draw(recipe);
  if (level) page.f.stream = level;
  return { page, went, async leave() {
    await page.press("fg-dev");
    await page.press("fg-dev-halls");
    await page.until(() => went.length || page.warned.length, 4000);
  } };
}
/** "Back to Forge". A level comes once `came` is called, and what the made-up Forge lacks for one is here. */
async function back(level?: ReturnType<typeof stream>) {
  let came!: () => void;
  const ready = new Promise<void>((done) => { came = done; });
  if (level) maps.example = maps.start = async () => { await ready; return { stream: level, recipe: whole, info: land }; };
  const page = await open(newRecipe(1), true, true, "?tour=return"), load = page.f.load, put: unknown[] = [];
  page.f.load = async (recipe: Recipe, prefix: string, _: unknown, s: unknown) => { await load(recipe, prefix); page.f.stream = s; };
  page.f.startRegionalEdit = async (all: unknown[]) => { put.push(all); page.f.stream.editing = true; page.f.stream.overlay = all; };
  came();
  return { page, put };
}

it("keeps a drawing whose row another tab removed, and goes nowhere when the drawing is gone too", async () => {
  const { Library, thumbnail } = await import("../src/library.js"), { device } = await import("../src/device.js");
  const root = await stateRoot(drawing), info = { world: "f".repeat(24), root, name: "Guest", parent: null, date: Date.now(), thumb: thumbnail([]), count: 1, seed: drawing.seed };
  const shelf = new Library(device, null);
  await shelf.put(info, drawing);
  const { page, went, leave } = await leaving(drawing);
  await shelf.letGo(info.world, new Set([root]));
  await device.forget("forge:", [root]);
  await leave();
  expect(went).toEqual([]);
  expect(page.warned.join()).toMatch(/another tab/i);
  expect(page.root()).toBe(root);
  expect(worldLeft(true)).toBeUndefined();
  // Its row alone is gone: what is on screen comes back as it was, and the row they deleted does not.
  localStorage.setItem("forge:" + root, JSON.stringify(drawing));
  page.warned.length = 0;
  await page.press("fg-dev-halls");
  expect(await page.until(() => went.length, 4000), page.warned.join()).toBe(true);
  const again = await back();
  expect(await again.page.until(() => again.page.root() === root, 4000), again.page.line()).toBe(true);
  expect(shelf.list()).toEqual([]);
}, 30000);

it("leaves only with a way back that this tab really has", async () => {
  vi.stubGlobal("sessionStorage", memory(new Map(), 0).store);
  const { page, went, leave } = await leaving(drawing);
  await leave();
  expect(went).toEqual([]);
  expect(page.warned.join()).toMatch(/no way back/);
}, 20000);

it("brings back flat ground of another size, and leaves no row for it", async () => {
  const flat = normalize({ ...newRecipe(1, 640), terrain: { heightMm: 0, baseMm: 6000 } }), { went, leave, page } = await leaving(flat);
  await leave();
  expect(went.length, page.warned.join()).toBe(1);
  const again = await back(), root = await stateRoot(flat);
  expect(await again.page.until(() => again.page.root() === root, 4000), again.page.line()).toBe(true);
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js");
  expect(new Library(device, null).list()).toEqual([]);
}, 20000);

it.each([["our own map", { bundled: true, map: "bellwater640" }], ["a published world", { post }]])("opens %s again for sculpting, with what was built on it", async (_, from) => {
  localStorage.setItem(slot + "last", strokes);
  const { page, went, leave } = await leaving(null, stream({ ...from, editing: true, overlay: drawing.edits }));
  await leave();
  expect(went.length, page.warned.join()).toBe(1);
  const again = await back(stream(from));
  expect(await again.page.until(() => again.put.length, 4000), again.page.line()).toBe(true);
  expect(JSON.stringify(again.put[0])).toBe(strokes);
  expect(await again.page.until(() => !worldLeft(true), 2000)).toBe(true);
}, 20000);

it("opens a level that was only looked at to look at", async () => {
  const { went, leave } = await leaving(null, stream({ post }));
  await leave();
  expect(went.length).toBe(1);
  const level = stream({ post }), again = await back(level);
  expect(await again.page.until(() => again.page.f.stream === level && !worldLeft(true), 4000), again.page.line()).toBe(true);
  expect(again.put).toEqual([]);
}, 20000);

it("doesn't leave a level it couldn't open again", async () => {
  const { page, went, leave } = await leaving(null, stream({ bundled: true }));
  await leave();
  expect(went).toEqual([]);
  expect(page.warned.join()).toMatch(/full copy/);
}, 20000);

it("keeps both where another tab built on the same landscape meanwhile", async () => {
  localStorage.setItem(slot + "last", strokes);
  const from = { bundled: true, map: "bellwater640" }, { went, leave, page } = await leaving(null, stream({ ...from, editing: true, overlay: drawing.edits }));
  await leave();
  expect(went.length, page.warned.join()).toBe(1);
  localStorage.setItem(slot + "last", theirs);
  const level = stream(from), again = await back(Object.assign(level, { editable: async () => ({ ...whole, edits: level.overlay }) }));
  expect(await again.page.until(() => !worldLeft(true), 4000), again.page.line()).toBe(true);
  expect(again.page.f.recipe().edits).toEqual(drawing.edits);
  expect(localStorage.getItem(slot + "last")).toBe(theirs);
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js");
  expect(new Library(device, null).list().map((r) => [r.root === again.page.root(), r.name])).toEqual([[true, "Bellwater copy"]]);
  expect(again.page.said.join()).toMatch(/Another tab built on Bellwater too/);
}, 20000);

it("keeps the way back until the world is open: a failure is tried again", async () => {
  const { went, leave } = await leaving(null, stream({ post }));
  await leave();
  expect(went.length).toBe(1);
  maps.start = async () => { throw Error("The files of this world can't be loaded right now."); };
  const failed = await open(newRecipe(1), true, true, "?tour=return");
  expect(await failed.until(() => failed.label("fg-again"), 4000), failed.line()).toBe(true);
  expect(failed.warned.join()).toMatch(/can't be loaded/);
  // By a reload of the same address, too.
  expect(worldLeft(true)).toMatchObject({ post: { id: post.id } });
  const level = stream({ post }), again = await back(level);
  expect(await again.page.until(() => again.page.f.stream === level && !worldLeft(true), 4000), again.page.line()).toBe(true);
  expect(again.page.label("fg-again")).toBe("");
}, 20000);

it("remembers the way back for as long as they are away", () => {
  const now = Date.now();
  noteTourLeft("forge:", { root: "a".repeat(64) });
  vi.spyOn(Date, "now").mockReturnValue(now + 31 * 60_000);
  expect(worldLeft(true)).toMatchObject({ root: "a".repeat(64) });
});
