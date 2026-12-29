// The row that tries saving by itself on one device (saving-test.ts), pressed on a page of My Worlds itself: who sees it, what it
// says first, and that the visit it opens neither shows nor changes a world from before, on the device or in the account.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, folder, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore(), tab = memory();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("sessionStorage", tab.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
let may = true;
const went: string[] = [];
// The made-up account has the hash of one that may. The module itself is the real one, read anew by every page.
vi.mock("../src/voxel/canonical.js", async (real) => {
  const it = await real<typeof import("../src/voxel/canonical.js")>();
  return { ...it, sha256Hex: async (b: Uint8Array | string) => (may && b === "forge:saving-test:" + pubkey ? "c1bf33f5b66fbfa416332f4d579805aeaf208a33e1b240009a8c24fea1a32aeb" : it.sha256Hex(b)) };
});
vi.mock("../src/opening.js", async (real) => ({ ...(await real<object>()), openForgePage: (path: string) => void went.push(path) }));
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js");
type Recipe = ReturnType<typeof newRecipe>;
type Page = Awaited<ReturnType<typeof open>>;

const empty = newRecipe(1), mine = "forge:user:" + pubkey + ":", row = "Test: worlds that save by themselves…";
const hills = (...these: number[]): Recipe => normalize({ ...newRecipe(11), edits: these.map((n, i) => ({ id: i + 1, op: "add" as const, radiusMm: 3000, pointsMm: [[n * 4000 - 20000, 4000, -6000]] })) });
const said = (page: Page) => page.f.keeping.said() as { line: string; more: string; presses: string[] };
async function visit() {
  const page = await open(empty), { PACE } = await import("../src/stream-pace.js");
  Object.assign(PACE, { record: 40, recordSmall: 60, version: 200, versionQuiet: 60_000, gather: 20, first: 60, most: 50, pause: 15 });
  await page.until(() => !/…$/.test(page.line()));
  return page;
}
async function draw(page: Page, recipe: Recipe) {
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js");
  const beside = page.f.beside?.(recipe), root = await stateRoot(recipe);
  await writeDrawing(device, page.f.prefix, root, recipeText(recipe), Date.now(), page.f.goesOnFrom?.(), beside?.entries);
  await page.draw(recipe);
  beside?.kept();
}
const close = async () => { signer.state = "locked"; const page = await open(empty, true); await page.until(() => false, 60); signer.guest = false; };
/** All that stands on the device under the account's own name. */
const own = () => JSON.stringify([...small.raw, ...large.raw].filter(([k]) => String(k).includes(pubkey)).map(([k, v]) => [k, v]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)));
const switched = async () => (await import("../src/streamed.js")).streamed.open;
async function start(page: Page) {
  expect(await page.until(() => page.label("fg-saving") === row)).toBe(true);
  await page.press("fg-saving");
  const n = went.length;
  await page.press("fg-saving-go");
  expect(await page.until(() => went.length > n), JSON.stringify([page.line(), page.warned])).toBe(true);
}
// The first one reads all of the Forge: that alone takes over ten seconds on a busy computer.
beforeEach(async () => {
  await close();
  for (const s of [small, large, tab]) s.raw.clear();
  account.reset();
  folder.reset();
  folder.yes = true;
  may = true;
  went.length = 0;
  vi.spyOn(console, "warn").mockImplementation((...a) => { if (process.env.LOUD) console.log(...a); });
}, 60_000);
afterEach(() => { vi.restoreAllMocks(); });

test("the row is there for who may try it, and for nobody else", async () => {
  expect(await (await visit()).until(() => false, 50)).toBe(false);
  const page = await visit();
  expect(await page.until(() => page.label("fg-saving") === row)).toBe(true);
  expect(page.label("fg-saving-go")).toBe("");
  may = false;
  const other = await visit();
  await other.until(() => false, 200);
  expect(other.all().filter((l) => /save by themselves|the test/i.test(l))).toEqual([]);
}, 60_000);

test("only the accounts named in the Forge may: no other key's hash is among them", async () => {
  may = false;
  const { mayTest } = await import("../src/saving-test.js");
  expect([await mayTest(pubkey), await mayTest("0".repeat(64)), await mayTest("")]).toEqual([false, false, false]);
});

test("it says first what it does, and Not now does nothing", async () => {
  const page = await visit();
  expect(await page.until(() => page.label("fg-saving") === row)).toBe(true);
  await page.press("fg-saving");
  expect([page.label("fg-saving-what"), page.label("fg-saving-safe")].join(" ")).toMatch(/a new folder among your files.+Your own worlds aren't shown there, and nothing changes them\..+whenever you open the Forge again, it is off\./);
  await page.press("fg-saving-no");
  expect([page.label("fg-saving"), page.label("fg-saving-go"), went, [...tab.raw.keys()]]).toEqual([row, "", [], []]);
}, 60_000);

test("the visit it opens begins empty, saves a new world by itself, and leaves every other as it was; the next one is without it", async () => {
  // A world of before, in the account, and one more change of it that is only on this device.
  let page = await visit();
  await page.draw(hills(1));
  await page.press("fg-save");
  expect(await page.until(() => account.signed.length > 0 && !/Saving/.test(said(page).line)), JSON.stringify(said(page))).toBe(true);
  await page.until(() => false, 300);
  await page.draw(hills(1, 2));
  await start(page);
  expect(went).toEqual(["/"]);
  await page.until(() => false, 400);
  const before = own(), signed = account.signed.length;
  expect(before.length).toBeGreaterThan(200);

  page = await visit();
  expect([await switched(), [...tab.raw.keys()]]).toEqual([true, []]);
  expect(page.label("fg-saving-on")).toMatch(/^Test: worlds save by themselves here\./);
  expect(page.label("fg-saving")).toBe("");
  expect([page.label("fg-tile-0"), page.label("fg-loose-0")]).toEqual(["", ""]);
  await draw(page, hills(5));
  expect(await page.until(() => /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  await draw(page, hills(5, 6));
  expect(await page.until(() => account.signed.length > signed && /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  await page.f.keeping.press("save");
  await page.until(() => false, 400);
  expect(folder.worlds.size).toBe(1);
  expect(account.signed.slice(signed).filter((s) => !s.startsWith("fg-e-"))).toEqual([]);
  expect(own()).toBe(before);

  // Another visit: off again, the world from before is there, and the test's isn't.
  await close();
  page = await visit();
  expect(await switched()).toBe(false);
  expect(page.label("fg-saving-on")).toBe("");
  expect(page.label("fg-tile-0")).not.toBe("");
  expect(page.label("fg-tile-1")).toBe("");
  expect(own()).toContain(await stateRoot(hills(1, 2)));

  // The test once more, on another device of theirs: the world made in it is there.
  await close();
  small.raw.clear(), large.raw.clear();
  page = await visit();
  await start(page);
  page = await visit();
  expect(await page.until(() => page.label("fg-tile-0") !== ""), page.line()).toBe(true);
  expect(page.label("fg-tile-1")).toBe("");
}, 120_000);

test("without the folder nothing of the test reaches the account, also not by a press on Save", async () => {
  folder.yes = false;
  await start(await visit());
  const page = await visit();
  await draw(page, hills(3));
  await page.press("fg-save");
  await page.until(() => false, 600);
  expect([account.signed, folder.worlds.size]).toEqual([[], 0]);
  expect(await page.until(() => /only into the folder of its own/.test(page.line() + JSON.stringify(said(page)) + page.all().join())), JSON.stringify([page.line(), said(page), page.all()])).toBe(true);
}, 60_000);

test("another account signs in during the test: the Forge opens anew, without it", async () => {
  await start(await visit());
  let again = 0;
  signer.state = "locked";
  const page = await open(empty, true);
  Object.assign(location, { reload() { again++; } });
  const { savingTest } = await import("../src/saving-test.js");
  expect(savingTest.who).toBe(pubkey);
  signer.pubkey = "ab".repeat(32);
  page.signIn();
  expect(again).toBe(1);
  signer.pubkey = pubkey;
}, 60_000);
