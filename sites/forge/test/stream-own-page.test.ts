// A world whose newest version is in the person's own folder, on a page of My Worlds itself (worlds-page.ts): what opens, what
// is said of where it is, and that no save goes over it unasked. Another device wrote the versions; this Forge only reads them.
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, folder, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { living, readShelf } = await import("../src/library.js");
const { covers, holds, stampOf } = await import("../src/lasting-table.js"), { Lasting } = await import("../src/stream-state.js"), { writeVersion, piecesOf } = await import("../src/stream-parts.js"), { packVersion } = await import("../src/stream-pack.js"), { streamed } = await import("../src/streamed.js");
const { deviceEntries, inAccount, lastingWorld } = await import("../../../trials/forge-lasting.mjs" as string);
import type { Recipe } from "../src/voxel/recipe.js";

const empty = newRecipe(1), mine = "forge:user:" + pubkey + ":";
const kept = { write: account.write, read: (slot: string) => { const data = account.read(slot); return data && { data }; } };
type Page = Awaited<ReturnType<typeof open>>;
beforeEach(async () => { const page = await open(empty, true); await page.until(() => false, 150); signer.guest = false; small.raw.clear(); large.raw.clear(); account.reset(); folder.reset(); folder.yes = true; vi.spyOn(console, "warn").mockImplementation((...a) => { if (process.env.LOUD) console.log(...a); }); });

const text = (key: string) => (large.raw.get(key) ?? small.raw.get(key)) as string | undefined;
const rowsOf = (prefix = mine) => readShelf(text(prefix + "library") ?? null).rows;
const xs = (r: Recipe) => r.edits.map((e) => e.pointsMm[0]![0] / 1000).sort((a, b) => a - b);
const plus = (r: Recipe, x: number): Recipe => normalize({ ...r, edits: [...r.edits, { id: r.edits.at(-1)!.id + 1, op: "add", radiusMm: 3000, pointsMm: [[x * 1000, 4000, 9000]] }] });
const write = async (...a: Parameters<typeof writeVersion>) => { streamed.open = true; try { return await writeVersion(...a); } finally { streamed.open = false; } };
type Version = { recipe: Recipe; made: any };
/** Somebody's other device goes on from `from`, and its save is in the folder. */
async function there(w: any, from: Version, x: number, also: string[] = []) {
  const names = await Lasting.open(from.recipe, from.made, { name: "Ada", kind: "person" }, true), recipe = plus(from.recipe, x), edit = names.change(recipe, await stampOf(from.recipe, from.made))!, made = names.table(recipe);
  const info = { name: w.info.name, date: Date.now() - 60_000, thumb: w.info.thumb, parent: w.info.root }, v = await write(recipe, made, [edit], undefined, { info, also });
  await folder.put(w.info.world, w.info.name, v);
  return { recipe, made, edit, root: await stateRoot(recipe) };
}
const base = (w: any): Version => ({ recipe: w.version, made: w.made });
async function onDevice(w: any, how: { edits?: string } = {}) {
  const e = deviceEntries(w, { edits: "none", who: pubkey, ...how });
  small.raw.set(e.prefix + "library", JSON.stringify({ format: "forge-library/1", rows: [e.row] }));
  for (const [k, v] of [e.body, ...e.edits]) large.raw.set(k, v);
}
const line = (page: Page) => page.f.keeping.said()?.line;
const quiet = (page: Page) => page.until(() => !/…$/.test(page.line()));
async function shows(page: Page, want: number[]) { expect(await page.until(() => JSON.stringify(xs(page.f.recipe())) === JSON.stringify(want)), JSON.stringify([xs(page.f.recipe()), page.said, page.warned, page.line()])).toBe(true); await quiet(page); }
async function opened(name = "Hills") { const page = await open(empty); await page.openWorld(name); return page; }
const head = (w: any) => JSON.parse(account.read("fg-h-" + w.info.world) ?? "null")?.root;
const saves = () => account.signed.filter((s) => s.startsWith("fg-"));

test("a world that is only in the folder comes to My Worlds and opens, on every visit", async () => {
  const w = await lastingWorld("Hills"), v = await there(w, base(w), 10);
  for (let n = 0; n < 2; n++) {
    const page = await opened();
    await shows(page, xs(v.recipe));
    expect(await page.until(() => /^In your account/.test(line(page))), String(line(page))).toBe(true);
    expect(rowsOf().map((r) => [r.world, r.root, r.name])).toEqual([[w.info.world, v.root, "Hills"]]);
    expect([page.warned, saves()]).toEqual([[], []]);
  }
}, 60_000);

test("a later version in the folder opens instead of the account's, which stays among the versions", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  const v = await there(w, base(w), 10), page = await opened();
  await shows(page, xs(v.recipe));
  expect(await page.until(() => /^In your account/.test(line(page))), String(line(page))).toBe(true);
  expect(page.warned).toEqual([]);
  expect(rowsOf().filter((r) => r.world === w.info.world).map((r) => r.root)).toContain(v.root);
  // Still, a moment later: nothing opens a second time, and nothing is asked.
  const said = page.said.length;
  await page.until(() => false, 1500);
  expect([page.said.length, line(page)]).toEqual([said, expect.stringMatching(/^In your account/)]);
  expect(saves()).toEqual([]);
}, 60_000);

test("edits of this device and of the account's slot go onto the folder's version", async () => {
  const w = await lastingWorld("Hills");
  await onDevice(w, { edits: "whole" });
  const v = await there(w, base(w), 10), page = await opened();
  await shows(page, [...xs(w.whole), 10].sort((a, b) => a - b));
  expect(page.warned).toEqual([]);
  small.raw.clear();
  large.raw.clear();
  await inAccount(kept, w, { edits: "whole" });
  const other = await opened();
  await shows(other, [...xs(w.whole), 10].sort((a, b) => a - b));
  expect(v.recipe.edits).toHaveLength(2);
}, 60_000);

test("a save goes on from the folder's version, and the next visit opens that save", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  const v = await there(w, base(w), 10);
  let page = await opened();
  await shows(page, xs(v.recipe));
  const next = plus(page.f.recipe(), 20), root = await stateRoot(next);
  await page.draw(next);
  await page.press("fg-save");
  expect(await page.until(() => head(w) === root), JSON.stringify([page.said, page.warned])).toBe(true);
  const { Cloud } = await import("../src/cloud.js"), c = new Cloud(signer as any), made = (await c.exact(JSON.parse(account.read("fg-h-" + w.info.world)!).event)).made!;
  expect(covers(holds(made), holds(v.made))).toBe(true);
  small.raw.clear();
  large.raw.clear();
  page = await opened();
  await shows(page, xs(next));
  await page.until(() => false, 1000);
  expect([xs(page.f.recipe()), page.warned]).toEqual([xs(next), []]);
}, 90_000);

test("nobody can say what is in the folder: the world opens, and a save waits here until it is known", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  const v = await there(w, base(w), 10);
  folder.instead = () => ({ is: "unknown" });
  const page = await opened();
  await shows(page, xs(w.version));
  const next = plus(page.f.recipe(), 20), root = await stateRoot(next);
  await page.draw(next);
  await page.press("fg-save");
  expect(await page.until(() => rowsOf().some((r) => r.root === root))).toBe(true);
  await page.until(() => false, 2500);
  expect(head(w)).toBe(w.info.root);
  expect(saves().filter((s) => s === "fg-h-" + w.info.world)).toEqual([]);
  // It answers again, and has something this one lacks: both are there.
  folder.instead = () => undefined;
  const again = await opened();
  expect(await again.until(() => line(again) === "Changed on two devices"), JSON.stringify([line(again), again.said, again.warned])).toBe(true);
  expect(rowsOf().some((r) => r.root === root)).toBe(true);
  expect(head(w)).toBe(w.info.root);
  expect(v.recipe.edits).toHaveLength(2);
}, 90_000);

test("another device saved to the folder while this one was drawing: nothing goes over it, and nothing is lost", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  const page = await opened();
  await shows(page, xs(w.version));
  await page.until(() => false, 500);
  await there(w, base(w), 10);
  const next = plus(page.f.recipe(), 20), root = await stateRoot(next);
  await page.draw(next);
  await page.press("fg-save");
  await page.until(() => page.warned.length || page.said.some((s) => /newer/i.test(s)));
  await page.until(() => false, 1500);
  expect(head(w), JSON.stringify([page.said, page.warned])).toBe(w.info.root);
  expect(rowsOf().some((r) => r.root === root)).toBe(true);
}, 90_000);

for (const press of ["go-on-this", "see-other"] as const) test("changed on two devices, one of them in the folder: " + press, async () => {
  const w = await lastingWorld("Hills");
  await onDevice(w);
  const own = await Lasting.open(w.version, w.made, { name: "Lee", kind: "person" }, true), recipe = plus(w.version, -20), made = own.table(recipe), { worldText } = await import("../src/lasting-table.js");
  const info = { ...w.info, root: await stateRoot(recipe), parent: w.info.root, date: w.info.date + 1000, count: 2 };
  small.raw.set(mine + "library", JSON.stringify({ format: "forge-library/1", rows: [info, w.info] }));
  large.raw.set(mine + info.root + ":" + info.world, worldText(recipe, made));
  own.change(recipe, w.on);
  const v = await there(w, base(w), 10);
  let page = await opened();
  await shows(page, xs(recipe));
  expect(await page.until(() => line(page) === "Changed on two devices"), JSON.stringify([line(page), page.said, page.warned])).toBe(true);
  await page.until(() => false, 520);
  expect(page.f.keeping.press(press)).not.toBe(false);
  if (press === "see-other") {
    await shows(page, xs(v.recipe));
    await page.until(() => false, 520);
    expect(page.f.keeping.press("go-on-this")).not.toBe(false);
  }
  expect(await page.until(() => page.said.some((s) => /^Going on/.test(s))), JSON.stringify([page.said, page.warned])).toBe(true);
  const want = press === "see-other" ? xs(v.recipe) : xs(recipe);
  // Both stay, and the next visit asks nothing.
  expect(rowsOf().map((r) => r.root)).toEqual(expect.arrayContaining([info.root, v.root]));
  page = await opened();
  await shows(page, want);
  await page.until(() => false, 1500);
  expect([line(page) === "Changed on two devices", xs(page.f.recipe())]).toEqual([false, want]);
}, 90_000);

test("a version by a newer Forge: the one before opens, and nothing goes over the newer", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  await folder.put(w.info.world, "Hills", await packVersion(piecesOf(w.version, w.made), { is: w.on, from: [], holds: { ...holds(w.made), zzzzzzzz: 4 }, needs: 99 }));
  const page = await opened();
  await shows(page, xs(w.version));
  expect(await page.until(() => [...page.said, ...page.warned].some((s) => /can't read yet/.test(s))), JSON.stringify([page.said, page.warned])).toBe(true);
  await page.draw(plus(page.f.recipe(), 20));
  await page.press("fg-save");
  await page.until(() => false, 1500);
  expect(head(w)).toBe(w.info.root);
}, 60_000);

test("a part of the folder's version is missing: said, and the version before stays open", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  await there(w, base(w), 10);
  folder.files.clear();
  const page = await opened();
  await shows(page, xs(w.version));
  expect(await page.until(() => page.said.some((s) => /^A part of this world's last version is missing/.test(s))), JSON.stringify([page.said, page.warned])).toBe(true);
  const next = plus(page.f.recipe(), 20), root = await stateRoot(next);
  await page.draw(next);
  await page.press("fg-save");
  expect(await page.until(() => rowsOf().some((r) => r.root === root))).toBe(true);
  await page.until(() => false, 1000);
  expect(head(w)).toBe(w.info.root);
}, 60_000);

test("a deleted world doesn't come back from the folder, unless somebody saved it since", async () => {
  const w = await lastingWorld("Hills");
  await there(w, base(w), 10);
  const mark = (at: number) => small.raw.set(mine + "library", JSON.stringify({ format: "forge-library/1", rows: [], marks: [[w.info.world, at, "Hills"]] }));
  mark(Date.now());
  const page = await open(empty);
  await page.until(() => /in your account/.test(page.line()));
  await page.until(() => false, 800);
  expect(page.label("fg-tile-0")).not.toMatch(/^Hills/);
  expect(living(rowsOf(), [])).toEqual([]);
  mark(Date.now() - 3600_000);
  const again = await open(empty);
  expect(await again.until(() => again.label("fg-tile-0").startsWith("Hills ·")), again.line()).toBe(true);
}, 60_000);

test("without their yes the folder is never asked, and all is as before", async () => {
  const w = await lastingWorld("Hills");
  await inAccount(kept, w, { edits: "none" });
  await there(w, base(w), 10);
  folder.yes = false;
  const page = await opened();
  await shows(page, xs(w.version));
  const next = plus(page.f.recipe(), 20), root = await stateRoot(next);
  await page.draw(next);
  await page.press("fg-save");
  expect(await page.until(() => head(w) === root), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(folder.asked).toEqual([]);
}, 60_000);
