import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { account, open, pubkey, signer } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { localPrefix } from "../src/library.js";

/* A full device, and an account that didn't take it: the only copy of a drawing is the one on screen. */
const prefix = localPrefix(pubkey), other = "a".repeat(64);
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
const bare = newRecipe(1);
let small: ReturnType<typeof memory>, large: ReturnType<typeof largeStore>, tab: ReturnType<typeof memory>, full = true;
beforeEach(() => {
  account.reset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  full = true;
  tab = memory();
  vi.stubGlobal("sessionStorage", tab.store);
  device();
});
afterEach(() => {
  signer.state = "locked";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
/** The same device, as full as it is now. */
function device() {
  small = memory(small && !full ? small.raw : new Map(), full ? 0 : Infinity);
  large = largeStore();
  large.refuse = () => full;
  vi.stubGlobal("localStorage", small.store);
  vi.stubGlobal("indexedDB", large.indexedDB);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
}
type Page = Awaited<ReturnType<typeof open>>;
const listed = async (page: Page) => expect(await page.until(() => /account revisions/.test(page.line())), page.line()).toBe(true);
/** Draws two strokes, and presses Save: neither the device nor the account takes it. */
async function unkept() {
  const page = await open(bare);
  await listed(page);
  await page.draw(strokes(2));
  page.f.unkept = page.f.unwritten = true;
  account.refuse = () => true;
  await page.press("fg-as", "Harbor");
  expect(await page.until(() => page.warned.length)).toBe(true);
  expect([account.db.size, small.raw.has(prefix + page.root()), large.raw.has(prefix + page.root())]).toEqual([0, false, false]);
  return page;
}
/** The account goes, and the page begins anew. */
function goes(page: Page) {
  const reload = vi.fn();
  Object.assign(globalThis.location, { reload });
  page.f.group = { visible: true };
  signer.state = "locked";
  page.signIn();
  expect(reload).toHaveBeenCalledTimes(1);
  expect(page.f.group.visible).toBe(false);
}

test("leaving still asks after Save, as long as nothing has kept the drawing", async () => {
  const page = await unkept();
  expect(page.f.keeping.said()).toMatchObject({ warn: true });
  expect(page.f.leavingCosts()).toBe(true);
  // The account takes it after all: nothing is asked any more.
  account.refuse = () => false;
  await page.press("fg-save");
  expect(await page.until(() => page.said.some((s) => s.startsWith("Saved")) && !page.f.leavingCosts()), page.said.join(" | ")).toBe(true);
}, 30_000);

test("the account goes: the drawing waits in the tab, and is back on the device once there is room", async () => {
  const before = await unkept(), root = before.root(), name = before.f.keeping.said().name;
  goes(before);
  // Somebody else at this device learns that there is something, not whose or what. Leaving the tab would lose it.
  const guest = await open(bare, true);
  expect(await guest.until(() => guest.said.some((s) => /waits in this tab/.test(s)))).toBe(true);
  expect(guest.said.join() + guest.all().join()).not.toContain(name);
  expect(guest.f.leavingCosts()).toBe(true);
  full = false;
  device();
  account.refuse = () => true;
  const page = await open(bare);
  expect(await page.until(() => page.said.includes(name + " is back. It's on this device now.")), page.said.join(" | ")).toBe(true);
  expect(await page.until(() => large.raw.has(prefix + root) || small.raw.has(prefix + root))).toBe(true);
  expect([...tab.raw.keys()]).toEqual([]);
  // Nothing was sent by itself: the signature had been refused.
  await listed(page);
  expect(account.db.size).toBe(0);
  await page.openWorld(name);
  expect(page.root()).toBe(root);
}, 40_000);

test("the device is still full: it opens by itself, still asks, and goes to the account with Save", async () => {
  const before = await unkept(), root = before.root();
  goes(before);
  account.refuse = () => false;
  const page = await open(bare, false, true);
  expect(await page.until(() => page.root() === root), page.warned.join(" | ")).toBe(true);
  page.f.unkept = page.f.unwritten = true;
  // The list was read before it opened.
  expect(await page.until(() => page.said.includes("Opened Harbor")), page.line()).toBe(true);
  expect(page.f.leavingCosts()).toBe(true);
  expect(page.f.keeping.said()).toMatchObject({ warn: true });
  expect([...tab.raw.keys()]).toEqual(["forge:no-room:" + prefix + root]);
  await page.press("fg-save");
  expect(await page.until(() => account.db.size && !page.f.leavingCosts()), [...page.said, ...page.warned].join(" | ")).toBe(true);
  expect([...tab.raw.keys()]).toEqual([]);
}, 40_000);

test("another account gets nothing of it", async () => {
  const { heldInTab, holdInTab } = await import("../src/tab-shelf.js"), page = await unkept();
  goes(page);
  expect((await heldInTab(prefix)).map((d) => d.info.root)).toEqual([page.root()]);
  expect(await heldInTab(localPrefix(other))).toEqual([]);
  // A tab without room says so, instead of throwing in the middle of a sign-out.
  const doc = (await heldInTab(prefix))[0]!;
  vi.stubGlobal("sessionStorage", memory(new Map(), 0).store);
  expect(holdInTab(prefix, doc)).toBe(false);
}, 30_000);
