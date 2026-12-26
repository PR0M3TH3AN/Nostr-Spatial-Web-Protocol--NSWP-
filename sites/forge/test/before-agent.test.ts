// What stands on the device around an agent that builds: the version from before it, the one after it, and what opens again.
// Everything goes through My Worlds itself (worlds-page.ts).
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
const how = { full: false };
vi.stubGlobal("indexedDB", { open() {
  const req = large.indexedDB.open(), { transaction } = req.result;
  req.result.transaction = (...of: unknown[]) => { const tx = transaction(...of); if (how.full && of[1] === "readwrite") setTimeout(tx.abort); return tx; };
  return req;
} });
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { id, thumbnail } = await import("../src/library.js");
const drawing = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
type Page = Awaited<ReturnType<typeof open>>;
const shelf = () => JSON.parse(small.raw.get("forge:library") ?? '{"rows":[],"marks":[]}') as { rows: { world: string; name: string; root: string; date: number }[]; marks: [string, number, string | null][] };
const gone = () => new Set((shelf().marks ?? []).filter(([, , name]) => name !== null).map(([world]) => world));
const names = () => shelf().rows.filter((r) => !gone().has(r.world)).sort((a, b) => b.date - a.date).map((r) => r.name);
/** Harbor stands on this device and is open. */
async function harbor() {
  const recipe = drawing(1), world = id(), root = await stateRoot(recipe);
  small.raw.set("forge:" + root, recipeText(recipe));
  small.raw.set("forge:library", JSON.stringify({ format: "forge-library/1", rows: [{ world, root, name: "Harbor", seed: 5, parent: null, date: Date.now() - 60_000, thumb: thumbnail([], recipe), count: 1 }] }));
  const page = await open(newRecipe(1), true);
  await page.openWorld("Harbor");
  expect(await page.until(() => page.root() === root)).toBe(true);
  page.f.exchange = async (r: typeof recipe) => { await page.draw(r); return true; };
  return { page, world, root, recipe };
}
const saved = async (page: Page, n: number) => { await page.draw(drawing(n)); await page.f.keepAfter(); expect(await page.until(() => page.f.saveState().kept === "device")).toBe(true); };

beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("before: a world of its own beside Harbor, which itself stays the newest; once for the same drawing", async () => {
  const { page, root, world } = await harbor();
  await page.f.keepAside("Claude");
  await page.f.keepAside("Claude");
  expect(names()).toEqual(["Harbor", "Harbor before Claude"]);
  expect(shelf().rows.filter((r) => r.root === root)).toHaveLength(2);
  // It isn't the last world, and what is saved now goes to Harbor.
  await saved(page, 2);
  expect(shelf().rows.filter((r) => r.world === world)).toHaveLength(2);
  expect(names()[0]).toBe("Harbor");
}, 30_000);

test("going back puts that very drawing into Harbor, under Harbor's own name", async () => {
  const { page, root, world } = await harbor();
  await page.f.keepAside("Claude");
  await saved(page, 3);
  expect(await page.f.goBack()).toBe(true);
  expect(page.root()).toBe(root);
  // What stood here until then, with whatever they built themselves, was a version already: it still is.
  await page.f.keepAfter();
  await page.draw(drawing(4));
  const mine = page.root();
  expect(await page.f.goBack()).toBe(true);
  expect([page.root(), shelf().rows.some((r) => r.world === world && r.root === mine)]).toEqual([root, true]);
  await page.draw(drawing(4));
  await page.f.keepAfter();
  expect(await page.until(() => shelf().rows.some((r) => r.world === world && r.root === page.root()))).toBe(true);
  // An earlier yes for the same drawing: that one is the way back again, not one that came between.
  await page.f.keepAside("Claude");
  await page.draw(drawing(1));
  await page.f.keepAside("Claude");
  await page.draw(drawing(5));
  expect(await page.f.goBack()).toBe(true);
  expect(page.root()).toBe(root);
}, 30_000);

test("a second one carries the time; three stay for a world, older ones go to Deleted worlds, and one line says so", async () => {
  const { page } = await harbor();
  await page.f.keepAside("Claude");
  for (const n of [2, 3]) { await saved(page, n); await page.f.keepAside("Claude"); }
  expect(names().filter((n) => n.includes("before"))).toHaveLength(3);
  expect(names().filter((n) => /^Harbor before Claude, \d\d?:\d\d( [AP]M)?$/.test(n))).toHaveLength(2);
  expect(page.said.join(" ")).not.toContain("Deleted worlds");
  await saved(page, 4);
  await page.f.keepAside("Claude");
  expect(names().filter((n) => n.includes("before"))).toHaveLength(3);
  expect(page.said).toContain("“Harbor before Claude” goes to Deleted worlds, where it stays for 30 days.");
  // Nothing of it is gone: it only stands in the other list.
  expect(shelf().rows.some((r) => r.name === "Harbor before Claude")).toBe(true);
}, 30_000);

test("a drawing that was never saved is saved as itself first", async () => {
  const page = await open(newRecipe(1), true);
  await page.draw(drawing(2));
  await page.f.keepAside("Claude");
  expect(names()).toHaveLength(2);
  expect(names()[1]).toBe(Array.from(names()[0]!).slice(0, 18).join("").trim() + " before Claude");
}, 30_000);

test("no room on the device: it throws, so nobody is let in", async () => {
  const { page } = await harbor();
  await page.draw(drawing(2));
  const put = small.store.setItem;
  how.full = true;
  small.store.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  try { await expect(page.f.keepAside("Claude")).rejects.toThrow(); } finally { how.full = false; small.store.setItem = put; }
  expect(names()).toEqual(["Harbor"]);
}, 30_000);

test("no room for what stands now: nothing goes back", async () => {
  const { page } = await harbor();
  await page.f.keepAside("Claude");
  await page.draw(drawing(2));
  const put = small.store.setItem, now = page.root();
  how.full = true;
  small.store.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  try { expect(await page.f.goBack()).toBe("unkept"); } finally { how.full = false; small.store.setItem = put; }
  expect(page.root()).toBe(now);
}, 30_000);
test("after: a version of the world like any other; the page says where it stands", async () => {
  const { page, world } = await harbor();
  expect(page.f.saveState()).toEqual({ account: false, kept: "device" });
  await page.draw(drawing(2));
  expect(page.f.saveState()).toEqual({ account: false, kept: "none" });
  await page.f.keepAfter();
  expect(page.f.saveState()).toEqual({ account: false, kept: "device" });
  expect(shelf().rows.filter((r) => r.world === world)).toHaveLength(2);
  // Kept already: nothing is saved a second time.
  await page.f.keepAfter();
  expect(shelf().rows).toHaveLength(2);
}, 30_000);

test("the page opens again: the world with what was built comes by itself, any other is only offered", async () => {
  for (const mine of [true, false]) {
    small.raw.clear(); large.raw.clear();
    const { page, root } = await harbor();
    small.raw.set("forge:last", root);
    const again = await open(newRecipe(1), true, true);
    again.f.guest = { waitsIn: (r: string) => mine && r === root, opened() {}, leaving() {} };
    if (mine) expect(await again.until(() => again.root() === root)).toBe(true);
    else {
      expect(await again.until(() => again.f.startOffer.name() === "Harbor")).toBe(true);
      expect(again.root()).not.toBe(root);
    }
    expect(page.root()).toBe(root);
  }
}, 60_000);

test("it opens also where the account's list takes longer than the page", async () => {
  const mine = "forge:user:" + pubkey + ":", recipe = drawing(3), root = await stateRoot(recipe);
  small.raw.set(mine + root, recipeText(recipe));
  small.raw.set(mine + "last", root);
  const page = await open(newRecipe(1), false, true), find = signer.find;
  let come = () => {};
  const list = new Promise<void>((r) => (come = r));
  signer.find = async (slot: string) => { await list; return find(slot); };
  page.f.guest = { waitsIn: (r: string) => r === root, opened() {}, leaving() {} };
  await new Promise((r) => setTimeout(r, 2500));
  expect(page.root()).not.toBe(root);
  come();
  expect(await page.until(() => page.root() === root)).toBe(true);
  expect(page.said).not.toContain("Please wait for My Worlds.");
}, 30_000);
