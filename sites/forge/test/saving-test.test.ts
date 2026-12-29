// The row that tries saving by itself on one device (saving-test.ts), pressed on a page of My Worlds itself: who sees it, what it
// says first, and that the visit it opens neither shows nor changes a world from before, on the device or in the account.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, folder, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore(), tab = memory(), TEST = "forge-saving-test:";
/** The large stores the test makes for itself, by their names. */
const apart = new Map<string, ReturnType<typeof largeStore>>();
const factory = { open: (name: string) => {
  if (!name.startsWith(TEST)) return large.indexedDB.open();
  if (!apart.has(name)) apart.set(name, largeStore());
  return apart.get(name)!.indexedDB.open();
}, deleteDatabase: (name: string) => {
  // Only ever the test's own.
  expect(name.startsWith(TEST)).toBe(true);
  apart.delete(name);
  const req: Record<string, any> = {};
  setTimeout(() => req.onsuccess?.());
  return req;
} };
/** A new page has the browser's own doors again, and runs saving-door.js before anything else, as the built page does. */
const doors = async () => {
  vi.stubGlobal("localStorage", small.store);
  vi.stubGlobal("sessionStorage", tab.store);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  vi.stubGlobal("indexedDB", factory);
  delete (globalThis as unknown as Record<symbol, unknown>)[Symbol.for("forge:saving-test")];
  vi.resetModules();
  await import("../src/saving-door-page.js");
};
await doors();
let may = true;
/** Another account that may, too. */
const other = "ab".repeat(32);
let both = false;
/** How often a page asked whether an account may. */
let asks = 0;
const went: string[] = [];
// The made-up account has the hash of one that may. The module itself is the real one, read anew by every page.
vi.mock("../src/voxel/canonical.js", async (real) => {
  const it = await real<typeof import("../src/voxel/canonical.js")>();
  return { ...it, sha256Hex: async (b: Uint8Array | string) => (String(b).startsWith("forge:saving-test:") && asks++, (may && b === "forge:saving-test:" + pubkey) || (both && b === "forge:saving-test:" + other) ? "c1bf33f5b66fbfa416332f4d579805aeaf208a33e1b240009a8c24fea1a32aeb" : it.sha256Hex(b)) };
});
vi.mock("../src/opening.js", async (real) => ({ ...(await real<object>()), openForgePage: (path: string) => void went.push(path) }));
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js");
type Recipe = ReturnType<typeof newRecipe>;
type Page = Awaited<ReturnType<typeof open>>;

const empty = newRecipe(1), mine = "forge:user:" + pubkey + ":", row = "Test: worlds that save by themselves…";
const hills = (...these: number[]): Recipe => normalize({ ...newRecipe(11), edits: these.map((n, i) => ({ id: i + 1, op: "add" as const, radiusMm: 3000, pointsMm: [[n * 4000 - 20000, 4000, -6000]] })) });
const said = (page: Page) => page.f.keeping.said() as { line: string; more: string; presses: string[] };
async function visit() {
  await doors();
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
const close = async () => { await doors(); signer.state = "locked"; const page = await open(empty, true); await page.until(() => false, 60); signer.guest = false; };
/** All that stands on the device, but for what the test put there under its own name. */
const own = () => JSON.stringify([...small.raw, ...large.raw].filter(([k]) => !String(k).startsWith(TEST)).map(([k, v]) => [k, v]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)));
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
  apart.clear();
  account.reset();
  folder.reset();
  folder.yes = true;
  may = true;
  both = false;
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
  expect(other.all().filter((l) => /save by themselves|(start|end) the test|(the|your) test worlds?/i.test(l))).toEqual([]);
}, 60_000);

// The answer draws the list anew, and the list looks as it is drawn: asked again after a no, My Worlds never stopped drawing, and the page stood still.
test("signed in, an account is asked about once and the list drawn anew once, whether it may or not", async () => {
  for (const named of [false, true]) {
    may = named;
    const page = await visit(), add = page.kit.controls.add;
    await page.until(() => false, 200);
    let drawn = 0;
    asks = 0;
    page.kit.controls.add = (...a: unknown[]) => { if (!a.length) drawn++; return add(...a); };
    for (let i = 0; i < 20; i++) { page.all(); await page.until(() => false, 10); }
    expect([named, asks, drawn, page.label("fg-saving") === row]).toEqual([named, 1, 1, named]);
  }
}, 60_000);

/** Questions about accounts, answered by hand. */
async function questions() {
  const { askOnce } = await import("../src/saving-test.js"), out: { who: string; yes(may: boolean): void; no(): void }[] = [], drawn = vi.fn();
  const it = askOnce((who) => new Promise((yes, no) => { out.push({ who, yes, no: () => no(Error("not now")) }); }), drawn);
  return { it, out, drawn, soon: () => new Promise((r) => setTimeout(r)) };
}

test("another account signs in while the question is out: the answer about the first counts for nobody", async () => {
  const { it, out, drawn, soon } = await questions();
  expect([it.may("a"), it.may("a"), it.may("b"), out.map((q) => q.who)]).toEqual([false, false, false, ["a", "b"]]);
  out[0]!.yes(true); await soon();
  expect([it.may("b"), drawn.mock.calls.length, out.length]).toEqual([false, 0, 2]);
  out[1]!.yes(false); await soon();
  expect([it.may("b"), it.may("b"), drawn.mock.calls.length, out.length]).toEqual([false, false, 1, 2]);
  // Back to the first, which may; and nobody is signed in.
  expect(it.may("a")).toBe(false);
  out[2]!.yes(true); await soon();
  expect([it.may("a"), it.may(null), it.may("a"), it.may("b"), out.length]).toEqual([true, false, true, false, 4]);
});

test("a question that failed is put again when the menu is next opened, and no sooner", async () => {
  const { it, out, drawn, soon } = await questions();
  it.may("a"); it.opened(); it.may("a");
  expect(out.length).toBe(1);
  out[0]!.no(); await soon();
  for (let i = 0; i < 20; i++) it.may("a");
  expect([out.length, drawn.mock.calls.length]).toEqual([1, 0]);
  it.opened(); it.may("a"); it.may("a");
  expect(out.length).toBe(2);
  out[1]!.yes(true); await soon();
  it.opened();
  expect([it.may("a"), out.length, drawn.mock.calls.length]).toEqual([true, 2, 1]);
});

test("where the Forge has Dev Worlds it stands there, under Games and tests, and My Worlds is without it", async () => {
  vi.stubGlobal("__devWorld", { halls: [{ id: "worlds", name: "Worlds", color: "#888" }, { id: "tests", name: "Games and tests", color: "#888" }],
    doors: [{ id: "van", hall: "worlds", name: "Van", line: "", to: { path: "/van" } }, { id: "speed", hall: "tests", name: "Speed test", line: "", to: { path: "/speed" } }] });
  try {
    let page = await visit();
    const about = () => page.all().filter((l) => /save by themselves|(start|end) the test/i.test(l));
    await page.until(() => false, 300);
    expect([page.label("fg-dev"), about()]).toEqual(["Dev Worlds", []]);
    await page.press("fg-dev");
    expect(await page.until(() => page.label("fg-saving") === row)).toBe(true);
    const all = page.all(), at = (l: RegExp) => all.findIndex((x) => l.test(x));
    expect(at(/^Van/)).toBeLessThan(at(/^Games and tests/));
    expect(at(/^Games and tests/)).toBeLessThan(all.indexOf(row));
    expect(all.indexOf(row)).toBeLessThan(at(/^Speed test/));
    await page.press("fg-saving");
    expect(page.label("fg-saving-safe")).toMatch(/^Your own worlds aren't shown there/);
    await page.press("fg-tour-back");
    expect(about()).toEqual([]);
    await page.press("fg-dev");
    await page.press("fg-saving-go");
    expect(await page.until(() => went.length > 0)).toBe(true);
    // In the test itself My Worlds says that it is on, and ends it.
    page = await visit();
    expect([await switched(), page.label("fg-saving-on") !== "", page.label("fg-saving-end")]).toEqual([true, true, "End the test"]);
    may = false;
    await close();
    page = await visit();
    await page.press("fg-dev");
    await page.until(() => false, 200);
    expect([about(), page.label("dev-hall-tests")]).toEqual([[], "Games and tests · 1"]);
  } finally { vi.stubGlobal("__devWorld", null); }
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
  small.raw.clear(), large.raw.clear(), apart.clear();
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
  await doors();
  const page = await open(empty, true);
  Object.assign(location, { reload() { again++; } });
  const { savingTest } = await import("../src/saving-test.js");
  expect(savingTest.who).toBe(pubkey);
  signer.pubkey = "ab".repeat(32);
  page.signIn();
  expect(again).toBe(1);
  signer.pubkey = pubkey;
}, 60_000);

test("the account that pressed may try it, and so may the one that is signed in: it is still only for the one that pressed", async () => {
  both = true;
  const { mayTest, startTest } = await import("../src/saving-test.js");
  expect([await mayTest(other), await mayTest(pubkey)]).toEqual([true, true]);
  startTest(other);
  let again = 0;
  const real = URL.prototype as { reload?: () => void };
  real.reload = () => { again++; };
  try {
    await (await visit()).until(() => false, 300);
    expect([again, await switched(), account.signed.length]).toEqual([1, false, 0]);
  } finally { delete real.reload; }
}, 60_000);

test("in the test the account signs the edits of a test world, and nothing else, whoever asks", async () => {
  await start(await visit());
  await visit();
  const { Cloud, share, postAtlas } = await import("../src/cloud.js"), { savePublicFile } = await import("../src/release.js"), { goalBook } = await import("../src/goal-book.js"), { NOTHING_PUBLIC, ONLY_FOLDER } = await import("../src/saving-test.js");
  const info = { root: await stateRoot(hills(1)), world: "0".repeat(24) };
  const signs = vi.spyOn(signer, "sign"), files = vi.fn(), it = Object.assign(signer, { saveFile: files }) as never;
  // A world's mark: a record of the account's own list.
  await expect(new Cloud(it).decide({ world: info.world, at: Date.now(), name: "Hills" })).rejects.toThrow(ONLY_FOLDER);
  await expect(share({ info, recipe: hills(1) } as never, it)).rejects.toThrow(NOTHING_PUBLIC);
  await expect(postAtlas({ kind: 1, content: "", tags: [] }, it, () => true)).rejects.toThrow(NOTHING_PUBLIC);
  await expect(savePublicFile({ slot: "atlas", hash: "a".repeat(64), bytes: 2 }, new Uint8Array(2), it, () => {})).rejects.toThrow(NOTHING_PUBLIC);
  // Finished goals: kept on this device, as a guest's are.
  const goals = goalBook("scope", 1, () => ({ run: "1", completedGoals: 1, cancelOffer() {} }) as never, () => {}, it);
  await goals.run(true);
  expect(goals.notice).toBe("Goals saved on this device.");
  // And a dive's checkpoint.
  const { journal } = await import("../src/journal.js");
  const dive = journal({ author: "1".repeat(64), world: info.world, root: info.root }, () => ({ air: 8100, filters: 2, greeted: true, filled: true, marked: true, visible: true, warned: false, done: 1 }), () => {}, 1, true, () => {}, () => {}, it);
  await dive.run(true);
  expect(dive.status).toBe("Guest progress saved on this device.");
  expect([account.asks, signs.mock.calls.length, files.mock.calls.length]).toEqual([[], 0, 0]);
}, 60_000);

test("once the test has ended, its worlds can be deleted from the row: theirs alone, and none comes back", async () => {
  await start(await visit());
  let page = await visit();
  await draw(page, hills(4));
  expect(await page.until(() => /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  const world = [...folder.worlds.keys()][0]!;
  // In the test itself one can't be deleted alone, and it says where they all can.
  await page.until(() => page.label("fg-tile-0") !== "");
  await page.press("fg-tile-0");
  await page.press("fg-delete");
  expect([page.label("fg-delete-yes"), page.line()]).toEqual(["", expect.stringMatching(/deleted together, after the test/)]);

  // Another world of theirs in the same folder, as every other visit writes one: the same but for what it needs.
  const pack = await import("../src/stream-pack.js"), one = folder.files.get(folder.worlds.get(world)!.newest!)!, read = await pack.readList(one), { list } = read;
  expect(list.needs).toBeGreaterThan(1_000_000);
  const { parts } = await pack.readParts(one, read, async () => { throw Error("It is one file."); });
  const ordinary = await pack.packVersion([...parts].map(([name, bytes]) => ({ name, bytes })), { is: list.is, from: [], holds: list.holds, needs: list.needs! - 1_000_000 });
  const theirs = "c".repeat(24);
  folder.worlds.set(theirs, { name: "Theirs", versions: [{ file: "theirs1", sha256: ordinary.hash, size: ordinary.size, at: 1, listed: true }], newest: "theirs1" });
  folder.files.set("theirs1", ordinary.file);

  await close();
  page = await visit();
  expect(await page.until(() => page.label("fg-saving") === row)).toBe(true);
  const before = own();
  // What people carry has a large store of its own, also in the test.
  apart.set(TEST + "nswp-items", largeStore());
  // Just after a reload nobody has said yet whether the folder may be read: it goes on looking.
  folder.yes = false;
  await page.press("fg-saving");
  await page.until(() => false, 300);
  expect(page.label("fg-saving-left")).toBe("");
  folder.yes = true;
  expect(page.label("fg-saving-stays")).toMatch(/^What stays afterwards: the test worlds, .+one sealed record for each/);
  expect(await page.until(() => page.label("fg-saving-left") !== "")).toBe(true);
  expect(page.label("fg-saving-left")).toBe("Delete the test world…");
  await page.press("fg-saving-left");
  expect(page.label("fg-saving-sure")).toMatch(/In your files they go to the bin\. What the test kept on this device is gone for good\./);
  await page.press("fg-saving-keep");
  expect(folder.worlds.size).toBe(2);
  await page.press("fg-saving-left");
  // One file can't be taken away just now: it says so, and the next press does the rest.
  folder.instead = (what) => (what.startsWith("remove:") ? { is: "unknown" } : undefined);
  await page.press("fg-saving-delete");
  expect(page.line() + page.warned.join()).toMatch(/Not all of them could be deleted/);
  folder.instead = () => undefined;
  await page.press("fg-saving-left");
  await page.press("fg-saving-delete");
  expect(page.line()).toMatch(/^The test worlds are deleted/);
  expect([[...folder.worlds.keys()], page.label("fg-saving-left"), own() === before]).toEqual([[theirs], "", true]);
  expect([...small.raw.keys()].filter((k) => String(k).startsWith(TEST))).toEqual([]);
  expect([...apart.keys()]).toEqual([]);
}, 90_000);

test("another account is signed in before the page is built: it gets the Forge as it is for everybody", async () => {
  let page = await visit();
  await page.draw(hills(1));
  await page.press("fg-save");
  expect(await page.until(() => account.signed.length > 0 && !/Saving/.test(said(page).line))).toBe(true);
  await page.until(() => false, 300);
  const before = own(), signed = account.signed.length;
  const { startTest } = await import("../src/saving-test.js");
  startTest("ab".repeat(32));
  let again = 0;
  const real = URL.prototype as { reload?: () => void };
  real.reload = () => { again++; };
  try {
    page = await visit();
    await page.until(() => false, 300);
    expect([again, await switched(), account.signed.length, own() === before]).toEqual([1, false, signed, true]);
    // The page the reload brings.
    page = await visit();
    expect([await switched(), page.label("fg-saving-on"), page.label("fg-tile-0") !== ""]).toEqual([false, "", true]);
    expect(again).toBe(1);
  } finally { delete real.reload; }
}, 60_000);

test("nothing this browser kept before is there in the test, and nothing of it changes, whichever part of the Forge asks", async () => {
  const lib = await import("../src/material-library.js"), { Draft, draftKey } = await import("../src/studio-model.js"), names = await import("../src/studio-names.js");
  await visit();
  lib.saveShelf([{ name: "Before", layer: { color: 0xabcdef } }] as never);
  const kept = new Draft();
  kept.add("Box");
  small.store.setItem(draftKey, JSON.stringify(kept.model));
  small.store.setItem(names.namesKey, JSON.stringify([["a".repeat(64), "Chair"]]));
  // Copies that BitRelay still has to get, as many as are remembered.
  const hex = (i: number) => i.toString(16).padStart(64, "0"), now = Date.now() - 5000;
  small.store.setItem("nswp:bitrelay-owed", JSON.stringify({ [pubkey]: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [hex(i), [hex(i + 300), 1_700_000_000 + i, now + i]])) }));
  small.store.setItem("nswp:unseen", "1");
  small.store.setItem("nswp:comfort", '{"turn":"steps"}');
  small.store.setItem("forge:welcome:" + "c".repeat(64), "1");
  small.store.setItem(mine + "sending", JSON.stringify([{ something: "waits" }]));
  large.raw.set("near:" + mine + "both", { value: "[1]", was: null });
  await start(await visit());
  const before = own();

  const page = await visit(), { savesOwed } = await import("../../../packages/sdk/src/relay-room.js"), { near } = await import("../src/device.js");
  expect(await switched()).toBe(true);
  await near.ready;
  const shelf = await import("../src/material-library.js");
  expect([shelf.shelf(), localStorage.getItem(draftKey), localStorage.getItem(names.namesKey), savesOwed(pubkey).size, near.getItem(mine + "sending"), near.getItem(mine + "both")]).toEqual([[], null, null, 0, null, null]);
  // Whether anything may be sent, and how they turn in a headset, still hold.
  expect([localStorage.getItem("nswp:unseen"), localStorage.getItem("nswp:comfort")]).toEqual(["1", '{"turn":"steps"}']);
  // Who has read the welcome isn't welcomed again.
  expect(localStorage.getItem("forge:welcome:" + "c".repeat(64))).toBe("1");

  Object.assign(signer, { canRelayPublish: true });
  shelf.saveShelf([{ name: "During", layer: { color: 0xabcd00 } }] as never);
  localStorage.setItem(draftKey, "{}");
  localStorage.setItem("nswp:comfort", "{}");
  near.setItem(mine + "sending", "[]");
  await draw(page, hills(5));
  expect(await page.until(() => /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  await draw(page, hills(5, 6));
  expect(await page.until(() => account.signed.length > 0 && /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  await page.until(() => false, 300);
  expect(own()).toBe(before);
  // What this page has of its own is all under one name, and it finds it again.
  expect(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))).toContain(draftKey);
  expect([...apart.keys()]).toEqual([TEST + "forge-device"]);

  const after = await visit();
  expect(await switched()).toBe(false);
  expect((await import("../src/material-library.js")).shelf().map((m) => m.name)).toEqual(["Before"]);
  expect(savesOwed(pubkey).size).toBe(300);
  await after.until(() => false, 50);
}, 120_000);

test("after the test the folder has a world no other visit takes in, also a page that was open all along", async () => {
  // An ordinary page, open from before.
  const files = async () => { const { Files } = await import("../src/stream-own.js"); return new Files(() => signer.own as never); };
  const asBefore = await import("../src/stream-parts.js"), open_ = await files();
  await start(await visit());
  let page = await visit();
  await draw(page, hills(4));
  expect(await page.until(() => /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  expect(folder.worlds.size).toBe(1);
  const world = [...folder.worlds.keys()][0]!, inTest = await (await files()).newest(world);
  expect(inTest?.world).toBe(world);
  await page.press("fg-saving-end");
  await page.until(() => went.length === 2);
  page = await visit();
  expect(await switched()).toBe(false);
  expect(await page.until(() => page.label("fg-tile-0") !== "", 1500)).toBe(false);
  expect(own()).not.toContain(world);
  await expect(open_.newest(world)).rejects.toThrow(/can't read yet/);
  await expect(asBefore.readFront(inTest!.bytes)).rejects.toThrow(/can't read yet/);
}, 60_000);

test("the page runs the door before the app, whatever order the app's own pieces begin in", async () => {
  const { readFileSync } = await import("node:fs"), built = readFileSync(new URL("../build.mjs", import.meta.url), "utf8");
  const page = built.slice(built.indexOf('<div id="stage">'), built.indexOf("</html>")), scripts = page.match(/<script type="module" src="[^?]*/g);
  expect(scripts?.map((s) => s.split("./")[1])).toEqual(["saving-door.js", "${vehicle"]);
  // It is a small one, and brings nothing else of the Forge along.
  expect(readFileSync(new URL("../src/saving-door.ts", import.meta.url), "utf8")).not.toMatch(/^import/m);
});
