// Somebody builds without an account and then signs in. Their worlds stay on this device in a place the account's list never
// reads: My Worlds has to say so. Everything here goes through My Worlds itself (worlds-page.ts).
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { id, thumbnail } = await import("../src/library.js");
const own = "forge:user:" + pubkey + ":", empty = newRecipe(1);
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
let date = Date.now() - 900_000;
const world = async (n: number, name: string, of = id(), parent: string | null = null) => {
  const recipe = strokes(n);
  return { recipe, info: { world: of, root: await stateRoot(recipe), name, seed: recipe.seed, parent, date: (date += 1000), thumb: thumbnail([], recipe), count: recipe.edits.length } };
};
type World = Awaited<ReturnType<typeof world>>;
/** As the guest left them on this device. */
function left(worlds: World[], prefix = "forge:") {
  for (const w of worlds) small.raw.set(prefix + w.info.root, recipeText(w.recipe));
  small.raw.set(prefix + "library", JSON.stringify({ format: "forge-library/1", rows: worlds.map((w) => w.info) }));
}
const head = (w: World) => JSON.parse(account.read("fg-h-" + w.info.world) ?? "null")?.root;

beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("a guest with two worlds signs in: My Worlds tells of them, and nothing goes up by itself", async () => {
  const island = await world(2, "Island"), harbor = await world(3, "Harbor");
  left([island, harbor]);
  const page = await open(empty, true);
  expect(await page.until(() => page.all().some((l) => l.startsWith("Island ·")))).toBe(true);
  page.signIn();
  expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()))).toBe(true);
  expect(await page.until(() => page.all().some((l) => /before you signed in|Island/.test(l)), 1500)).toBe(true);
  expect(head(island)).toBeUndefined();
  expect(account.asks).toEqual([]);
}, 30_000);

const guestShelf = () => JSON.parse(small.raw.get("forge:library") ?? "null"), brought = () => JSON.parse(small.raw.get("forge:brought") ?? "[]");
const signedIn = async (page: Awaited<ReturnType<typeof open>>) => {
  page.signIn();
  expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()))).toBe(true);
};
const tiles = (page: Awaited<ReturnType<typeof open>>) => [0, 1, 2, 3].map((i) => page.label("fg-before-" + i).split(" ·")[0]).filter(Boolean);

test("they are shown with their names, one is left out, the others get into the account; the guest's own stay", async () => {
  const one = await world(1, "Island"), two = await world(2, "Island", one.info.world), harbor = await world(3, "Harbor"), brothers = await world(4, "Not mine");
  left([one, two, harbor, brothers]);
  const before = new Map(small.raw), page = await open(empty, true);
  await signedIn(page);
  expect(await page.until(() => page.label("fg-guest-line"))).toBe(true);
  expect(page.label("fg-guest-line")).toBe("3 worlds from before you signed in are on this device.");
  await page.press("fg-guest-look");
  expect(tiles(page)).toEqual(["Not mine", "Harbor", "Island"]);
  await page.press("fg-before-0");
  expect(page.label("fg-before-0")).toBe("Not mine · left out");
  expect(page.label("fg-bring-yes")).toBe("Save 2 worlds to your account");
  expect(account.asks).toEqual([]);
  await page.press("fg-bring-yes");
  expect(await page.until(() => head(two) === two.info.root && head(harbor) === harbor.info.root)).toBe(true);
  expect(head(brothers)).toBeUndefined();
  // The earlier version stands on this device's list, and only the newest went up.
  expect(small.raw.get(own + one.info.root)).toBe(before.get("forge:" + one.info.root));
  for (const [k, v] of before) expect([k, small.raw.get(k)]).toEqual([k, v]);
  expect(brought().map(([w]: string[]) => w).sort()).toEqual([two.info.world, harbor.info.world].sort());
  expect(await page.until(() => page.label("fg-guest-line") === "1 world from before you signed in is on this device.")).toBe(true);
  // The next visit, signed in from the start.
  const next = await open(empty);
  expect(await next.until(() => next.label("fg-guest-line") === "1 world from before you signed in is on this device.")).toBe(true);
}, 40_000);

test("what is on screen while they sign in is one of them, and Save goes on with it under its name", async () => {
  const island = await world(1, "Island");
  left([island]);
  const page = await open(empty, true);
  await page.openWorld("Island");
  expect(await page.until(() => page.root() === island.info.root && page.label("fg-save") === "Save locally · Island")).toBe(true);
  const more = strokes(3), root = await stateRoot(more);
  await page.draw(more);
  page.f.canUndo = true;
  await signedIn(page);
  expect(page.label("fg-save")).toBe("Save to account · Island");
  expect(await page.until(() => page.label("fg-guest-line") === "1 world from before you signed in is on this device.")).toBe(true);
  expect(guestShelf().rows.map((r: any) => [r.world, r.name, r.root === root])).toEqual([[island.info.world, "Island", true], [island.info.world, "Island", false]]);
  await page.press("fg-save");
  expect(await page.until(() => head(island) === root)).toBe(true);
  expect(await page.until(() => !page.label("fg-guest-line") && page.label("fg-tile-0").startsWith("Island ·"))).toBe(true);
  expect(page.label("fg-tile-1")).toBe("");
  expect(page.warned).toEqual([]);
}, 40_000);

test("a drawing nobody saved is one of them too, also after a reload", async () => {
  const page = await open(empty, true), more = strokes(2), root = await stateRoot(more);
  await page.until(() => page.label("fg-save"));
  await page.draw(more);
  page.f.canUndo = true;
  await signedIn(page);
  expect(await page.until(() => page.label("fg-guest-line"))).toBe(true);
  const next = await open(empty);
  expect(await next.until(() => next.label("fg-guest-line"))).toBe(true);
  await next.press("fg-guest-look");
  // Called by the day it was begun.
  expect(tiles(next)).toEqual([expect.stringMatching(/^[A-Z][a-z]+day (morning|afternoon|evening|night)$/)]);
  await next.press("fg-bring-yes");
  const { world: of } = guestShelf().rows[0];
  expect(await next.until(() => JSON.parse(account.read("fg-h-" + of) ?? "null")?.root === root)).toBe(true);
}, 40_000);

test("a ground that an address made isn't: nobody built on it", async () => {
  const seeded = newRecipe(32), root = await stateRoot(seeded);
  small.raw.set("forge:last", root);
  small.raw.set("forge:" + root, recipeText(seeded));
  // On that address, and on the empty map afterwards, where the sign-in becomes known only after the list was read.
  for (const [start, late] of [[seeded, false], [empty, true]] as const) {
    const page = await open(start, late);
    if (late) { await page.until(() => page.label("fg-save")); await page.until(() => false, 300); await signedIn(page); }
    await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
    await page.until(() => page.label("fg-guest-line"), 600);
    expect(page.label("fg-guest-line")).toBe("");
    expect(guestShelf()).toBeNull();
  }
}, 20_000);

test("brought along, and gone on with as a guest: the next version; gone on with in the account as well: a world of its own", async () => {
  const one = await world(1, "Island"), two = await world(2, "Island", one.info.world), three = await world(3, "Island", one.info.world), four = await world(4, "Island", one.info.world);
  left([one]);
  const bring = async () => {
    const page = await open(empty);
    // The row is there once the page has read the account's list.
    expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()) && page.label("fg-guest-look"))).toBe(true);
    await page.press("fg-guest-look");
    await page.press("fg-bring-yes");
    return page;
  };
  let page = await bring();
  expect(await page.until(() => head(one) === one.info.root)).toBe(true);
  left([one, two]);
  page = await bring();
  expect(await page.until(() => head(one) === two.info.root)).toBe(true);
  // In the account somebody draws on.
  await page.until(() => page.label("fg-tile-0"));
  await page.openWorld("Island");
  await page.until(() => page.root() === two.info.root && page.label("fg-save") === "Save to account · Island");
  await page.draw(four.recipe);
  await page.press("fg-save");
  expect(await page.until(() => head(one) === four.info.root)).toBe(true);
  left([one, two, three]);
  page = await bring();
  expect(await page.until(() => [0, 1, 2, 3].some((i) => page.label("fg-tile-" + i).startsWith("Island copy ·")))).toBe(true);
  expect(await page.until(() => [...account.signed].some((s) => s.startsWith("fg-h-") && s !== "fg-h-" + one.info.world))).toBe(true);
  expect(head(one)).toBe(four.info.root);
}, 60_000);

test("no copy that can be read again, or no list from the account: nothing counts as brought along, and the page says why", async () => {
  const island = await world(2, "Island"), harbor = await world(3, "Harbor");
  left([island, harbor]);
  small.raw.set("forge:" + island.info.root, recipeText(strokes(7)));
  let page = await open(empty);
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()) && page.label("fg-guest-look"));
  await page.press("fg-guest-look");
  await page.press("fg-bring-yes");
  expect(await page.until(() => head(harbor) === harbor.info.root)).toBe(true);
  expect(page.said.some((s) => /Not brought along: Island\./.test(s))).toBe(true);
  expect(brought()).toEqual([[harbor.info.world, harbor.info.root]]);
  expect(page.label("fg-guest-line")).toBe("1 world from before you signed in is on this device.");

  small.raw.clear();
  account.reset();
  account.silent = () => true;
  left([harbor]);
  page = await open(empty);
  await page.until(() => page.label("fg-guest-look"), 25_000);
  await page.press("fg-guest-look");
  await page.press("fg-bring-yes");
  expect(page.warned.at(-1)).toMatch(/^Your account's list couldn't be read just now\. Your worlds are safe on this device/);
  expect(brought()).toEqual([]);
  expect(small.raw.has(own + harbor.info.root)).toBe(false);
}, 60_000);

test("not now makes it a quiet row, a later world asks again; deleting asks first and can be taken back signed out", async () => {
  const island = await world(2, "Island"), harbor = await world(3, "Harbor");
  left([island]);
  let page = await open(empty);
  await page.until(() => page.label("fg-guest-later"));
  await page.press("fg-guest-later");
  expect([page.label("fg-guest-line"), page.label("fg-earlier")]).toEqual(["", "From before you signed in · 1 world"]);
  page = await open(empty);
  expect(await page.until(() => page.label("fg-earlier"))).toBe(true);
  expect(page.label("fg-guest-line")).toBe("");
  left([island, harbor]);
  page = await open(empty);
  expect(await page.until(() => page.label("fg-guest-line"))).toBe(true);
  await page.press("fg-guest-look");
  expect(page.label("fg-bring-drop")).toBe("");
  await page.press("fg-before-1");
  expect(page.label("fg-bring-drop")).toBe("Delete Island from this device…");
  await page.press("fg-bring-drop");
  expect(page.label("fg-bring-ask")).toBe("Delete Island from this device? Signed out, Deleted worlds can bring it back.");
  expect(page.label("fg-keep-it")).toBe("Keep it");
  await page.press("fg-bring-sure");
  // The one they want to keep still stands there, ready to be saved.
  expect(await page.until(() => tiles(page).join() === "Harbor" && page.label("fg-bring-yes") === "Save 1 world to your account")).toBe(true);
  expect(page.label("fg-before-0")).not.toMatch(/left out/);
  expect(small.raw.has("forge:" + island.info.root)).toBe(true);
  page = await open(empty, true);
  expect(await page.until(() => page.label("fg-bin") === "Deleted worlds · 1")).toBe(true);
}, 40_000);

test("two are left out: the question and the button name those two, and only they go", async () => {
  const worlds = [await world(1, "Island"), await world(2, "Harbor"), await world(3, "Orchard")];
  left(worlds);
  const page = await open(empty);
  await page.until(() => page.label("fg-guest-look"));
  await page.press("fg-guest-look");
  await page.press("fg-before-0");
  await page.press("fg-before-2");
  expect(page.label("fg-bring-drop")).toBe("Delete the 2 left out from this device…");
  await page.press("fg-bring-drop");
  expect(page.label("fg-bring-ask")).toBe("Delete Orchard, Island from this device? Signed out, Deleted worlds can bring them back.");
  expect([page.label("fg-keep-it"), page.label("fg-bring-sure")]).toEqual(["Keep them", "Delete 2 worlds"]);
  await page.press("fg-keep-it");
  expect([page.label("fg-before-0"), page.label("fg-before-2")]).toEqual(["Orchard · left out", "Island · left out"]);
  await page.press("fg-bring-drop");
  await page.press("fg-bring-sure");
  expect(await page.until(() => tiles(page).join() === "Harbor")).toBe(true);
  expect(guestShelf().marks.map((m: unknown[]) => m[2]).sort()).toEqual(["Island", "Orchard"]);
}, 40_000);

for (const why of ["QuotaExceededError", "SecurityError"]) test("this browser doesn't keep the note of what was brought along (" + why + "): it is there all the same, and once", async () => {
  const one = await world(1, "Island"), theirs = await world(2, "Island", one.info.world);
  left([one]);
  // The account went on with that world by itself, so the guest's gets a place of its own.
  left([theirs], own);
  const set = localStorage.setItem.bind(localStorage), full = vi.spyOn(localStorage, "setItem").mockImplementation((k, v) => { if (k === "forge:brought") throw new DOMException("The browser said no.", why); set(k, v); });
  try {
    const page = await open(empty);
    await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()) && page.label("fg-guest-look"));
    await page.press("fg-guest-look");
    await page.press("fg-bring-yes");
    expect(await page.until(() => [0, 1, 2, 3].some((i) => page.label("fg-tile-" + i).startsWith("Island copy ·")))).toBe(true);
    expect(page.said.join("\n")).toMatch(/1 world from before you signed in is in My Worlds now\./);
    expect(page.said.join("\n")).not.toMatch(/Not brought along|The browser said/);
    expect([page.label("fg-guest-line"), page.label("fg-earlier")]).toEqual(["", ""]);
    expect(full).toHaveBeenCalled();
  } finally {
    full.mockRestore();
  }
}, 40_000);
