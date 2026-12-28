import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { account, first, open, pubkey, signer } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { localPrefix } from "../src/library.js";
import { ALONE, shutRows } from "../src/alone.js";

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
  first.answer = undefined;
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
const listed = async (page: Page) => expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line())), page.line()).toBe(true);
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
  expect(await guest.until(() => guest.said.some((s) => /isn't saved anywhere yet/.test(s)))).toBe(true);
  expect(guest.label("fg-waits")).toMatch(/^A drawing here isn't saved anywhere yet\./);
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

/* The tab has no room either. Then the page is all there is of the drawing: it doesn't begin anew, and shows nothing of it. */
function shut(page: Page) {
  const reload = vi.fn(), seen: boolean[] = [];
  Object.assign(globalThis.location, { reload });
  Object.assign(document, { body: { append() {} }, querySelectorAll: () => [] });
  page.f.hide = (on: boolean) => { seen.push(on); page.f.away = on; };
  signer.state = "locked";
  page.signIn();
  return { reload, seen };
}
/** Somebody signs in, on the same page. */
function comes(page: Page, who: string) {
  signer.pubkey = who;
  signer.state = "unlocked";
  page.signIn();
}
const card = [ALONE.waits, ALONE.signIn, ALONE.leave];

test("the tab refuses too: the page stays, hidden, with one card, and goes only after a second press", async () => {
  vi.stubGlobal("sessionStorage", memory(new Map(), 0).store);
  const page = await unkept(), name = page.f.keeping.said().name, { reload, seen } = shut(page);
  expect([reload.mock.calls.length, seen]).toEqual([0, [true]]);
  expect(page.all()).toEqual(card);
  expect(page.all().join()).not.toContain(name);
  // Not even how many worlds that account has.
  expect(page.line()).toBe("");
  expect(page.f.keeping.said()).toBeUndefined();
  expect(page.f.leavingCosts()).toBe(true);
  page.press("fg-alone-leave");
  expect(page.all()).toEqual([ALONE.gone, ALONE.keep, ALONE.leave]);
  page.press("fg-alone-keep");
  expect(page.all()).toEqual(card);
  page.press("fg-alone-leave");
  expect(reload).not.toHaveBeenCalled();
  page.press("fg-alone-leave");
  expect(reload).toHaveBeenCalledTimes(1);
}, 30_000);

test("a drawing larger than what the tab still takes stays in the page, and leaves no half of it in the tab", async () => {
  const full = memory(new Map([["something", "x".repeat(4_999_000)]]), 5_000_000);
  vi.stubGlobal("sessionStorage", full.store);
  const page = await unkept(), { reload, seen } = shut(page);
  expect([reload.mock.calls.length, seen, page.all()]).toEqual([0, [true], card]);
  expect([...full.raw.keys()]).toEqual(["something"]);
}, 30_000);

test("another account signs in: it sees the card and nothing else, and nothing of it is written", async () => {
  vi.stubGlobal("sessionStorage", memory(new Map(), 0).store);
  const page = await unkept(), { reload, seen } = shut(page);
  account.refuse = () => false;
  full = false;
  comes(page, other);
  await new Promise((r) => setTimeout(r, 300));
  expect([reload.mock.calls.length, seen, page.all()]).toEqual([0, [true], card]);
  expect(page.f.keeping.said()).toBeUndefined();
  expect([account.db.size, [...small.raw.keys(), ...large.raw.keys()].filter((k) => k.includes(other))]).toEqual([0, []]);
}, 30_000);

test("the same account comes back to the page: everything is there, still not saved, and Save takes it", async () => {
  vi.stubGlobal("sessionStorage", memory(new Map(), 0).store);
  const page = await unkept(), root = page.root(), { reload, seen } = shut(page);
  comes(page, other);
  signer.state = "locked";
  page.signIn();
  comes(page, pubkey);
  expect([reload.mock.calls.length, seen, page.root()]).toEqual([0, [true, false], root]);
  expect(page.said.at(-1)).toBe("Your drawing is back. It still isn't saved anywhere.");
  await listed(page);
  expect(page.all().filter((l) => card.includes(l as never))).toEqual([]);
  expect(page.f.keeping.said()).toMatchObject({ warn: true });
  expect(page.f.leavingCosts()).toBe(true);
  account.refuse = () => false;
  await page.press("fg-save");
  expect(await page.until(() => account.db.size && !page.f.leavingCosts()), [...page.said, ...page.warned].join(" | ")).toBe(true);
}, 40_000);

test("somebody else signs in while one waits in the tab: they read the same line, and closing the tab asks", async () => {
  const before = await unkept(), name = before.f.keeping.said().name;
  goes(before);
  const page = await open(bare, true);
  expect(await page.until(() => page.label("fg-waits"))).toBe(true);
  page.said.length = 0;
  signer.pubkey = other;
  page.signIn();
  await listed(page);
  expect(page.label("fg-waits")).toMatch(/^A drawing here isn't saved anywhere yet\./);
  expect(page.f.leavingCosts()).toBe(true);
  expect(page.said.join() + page.all().join()).not.toContain(name);
  // It was said once, and it is still there for its own account.
  expect([page.said.some((s) => /isn't saved anywhere/.test(s)), tab.raw.size]).toEqual([false, 1]);
}, 30_000);

test("a page that opens for its own account says nothing of somebody's drawing before BitLogin has answered", async () => {
  const before = await unkept(), name = before.f.keeping.said().name;
  goes(before);
  let answers = () => {};
  first.answer = new Promise((done) => (answers = done));
  const page = await open(bare, true);
  await page.until(() => false, 300);
  // The question on closing names nothing, and is there from the first moment on.
  expect([page.label("fg-waits"), page.f.leavingCosts()]).toEqual(["", true]);
  full = false;
  device();
  page.signIn();
  answers();
  expect(await page.until(() => page.said.includes(name + " is back. It's on this device now.")), page.said.join(" | ")).toBe(true);
  await listed(page);
  expect([page.said.some((s) => /isn't saved anywhere/.test(s)), page.label("fg-waits"), tab.raw.size]).toEqual([false, "", 0]);
}, 30_000);

test("the tab was closed: a new one says nothing of a drawing, to anybody", async () => {
  goes(await unkept());
  expect(tab.raw.size).toBe(1);
  vi.stubGlobal("sessionStorage", memory().store);
  const guest = await open(bare, true);
  await guest.until(() => false, 300);
  expect([guest.label("fg-waits"), guest.f.leavingCosts()]).toEqual(["", false]);
  const page = await open(bare);
  await listed(page);
  expect([page.root() === tab.raw.keys().next().value, page.f.leavingCosts(), page.said.some((s) => /is back/.test(s))]).toEqual([false, false, false]);
}, 40_000);

test("while it waits, only what is the visitor's own stays in the menu", () => {
  const rows: { id: string; hidden?: () => boolean }[] = [], controls = { add: (...a: never[]) => void rows.push(...a) };
  let away = false;
  shutRows(controls as never, () => away);
  const own = { id: "arm-raise", section: "forge", quiet: true, hidden() { return !this.quiet; } }, add = controls.add as (...a: object[]) => void;
  add(own, { id: "fg-save", section: "my-worlds" }, { id: "signer", section: "you" }, { id: "fg-alone", section: "my-worlds" });
  // The same rows are put in again whenever something changes.
  add(own);
  const seen = () => rows.filter((r) => !r.hidden?.()).map((r) => r.id);
  expect(seen()).toEqual(["arm-raise", "fg-save", "signer", "fg-alone", "arm-raise"]);
  away = true;
  expect(seen()).toEqual(["signer", "fg-alone"]);
});
