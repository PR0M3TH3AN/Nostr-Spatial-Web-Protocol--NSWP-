// What waits while somebody is away in the dev world: other tabs, another account, a full device and further trips must not
// change it. Once it is open again and kept it is only marked, so that no other tab and no late write can take the last copy.
// The first six are the reviewer's (2026-12-28, round 2), and so are the ones under "Round 3".
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { account, open, pubkey, signer } from "./worlds-page.js";
import { largeStore } from "./device-large.js";
import { memory } from "./device-memory.js";
import { newRecipe, normalize, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import * as left from "../src/room-and-back.js";
import { deviceEntries, lastingWorld } from "../../../trials/forge-lasting.mjs";

const source = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../src/blossom-tiles.js", async (real) => ({ ...(await real<object>()), BlossomTiles: { start: source.read, example: source.read } }));

const home = "forge:", user = "forge:user:" + pubkey + ":", base = "c".repeat(64), info = { world: "a".repeat(24), name: "Hills", root: base, date: 1, thumb: "", parent: null, seed: 1, count: 0 };
const flat = () => { const r = newRecipe(1); r.terrain.heightMm = 0; return r; };
const drawn = (x: number, seed = 1) => normalize({ ...newRecipe(seed), edits: [{ id: 1, op: "dig", radiusMm: 800, pointsMm: [[x, 4000, 0]] }] });
const a = drawn(100).edits, b = drawn(200).edits, A = JSON.stringify(a), B = JSON.stringify(b), slot = (prefix = home) => prefix + "regions:" + base + ":last";
function map() {
  const stream = { map: "bellwater640", bundled: true, spatial: true, index: { info }, overlay: [] as typeof a, draftKey: (prefix: string) => slot(prefix).slice(0, -4), editing: false, cancel() {}, allPins: [],
    editable: async () => normalize({ ...newRecipe(1), edits: stream.overlay }) };
  return { stream, info, recipe: newRecipe(1) };
}
function gate() {
  let started!: () => void, release!: () => void;
  const begun = new Promise<void>((r) => { started = r; }), wait = new Promise<void>((r) => { release = r; });
  return { begun, release, pause: async () => { started(); await wait; } };
}
let near: ReturnType<typeof memory>;
beforeEach(() => {
  near = memory();
  vi.stubGlobal("__devWorld", { halls: [{ id: "worlds", name: "Worlds", color: "#888" }], doors: [] });
  vi.stubGlobal("localStorage", near.store);
  vi.stubGlobal("sessionStorage", memory().store);
  account.reset();
  source.read.mockReset().mockImplementation(async () => map());
});
afterEach(() => { signer.state = "locked"; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
type Page = Awaited<ReturnType<typeof open>>;
/** Every envelope there is, whoever's. */
const waiting = () => [...(left.allLeft?.(home) ?? []), ...(left.allLeft?.(user) ?? [])], strokesLeft = () => waiting().map((e) => ("strokes" in e ? e.strokes : undefined));
async function trip(page: Page) {
  const went: string[] = [], warned = page.warned.length;
  Object.assign(location, { assign: (to: string) => went.push(to) });
  expect(await page.until(() => page.label("fg-dev") || page.label("fg-dev-halls"), 4000), page.line()).toBe(true);
  if (page.label("fg-dev")) await page.press("fg-dev");
  await page.press("fg-dev-halls");
  await page.until(() => went.length || page.warned.length > warned, 4000);
  return went.length === 1;
}
/** They leave Hills with a hole of their own in it. */
async function leaves(guest = true) {
  const page = await open(flat(), guest);
  near.raw.set(slot(guest ? home : user), A);
  page.f.stream = { ...map().stream, editing: true, overlay: a };
  expect(await trip(page), page.warned.join()).toBe(true);
}
async function comes(guest = true, whileLoading = () => {}, search = "?tour=return") {
  const page = await open(flat(), guest, true, search), load = page.f.load;
  page.f.load = async (r: Recipe, prefix: string, _: unknown, s: unknown) => { whileLoading(); await load(r, prefix); page.f.stream = s; };
  page.f.startRegionalEdit = async (strokes: typeof a) => Object.assign(page.f.stream, { editing: true, overlay: strokes });
  return page;
}
const over = async (page: Page) => expect(await page.until(() => !left.worldLeft(true) || page.label("fg-again"), 4000), [page.line(), page.warned, page.said].join()).toBe(true);
const shows = (page: Page) => JSON.stringify(page.f.stream?.overlay ?? page.f.recipe().edits);
async function shelf(prefix = home) {
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js");
  return new Library(device, prefix === home ? null : pubkey);
}

it("opens what they left, not what another tab put in its place while the ground loaded", async () => {
  await leaves();
  const page = await comes(true, () => near.raw.set(slot(), B));
  await over(page);
  expect([shows(page), near.raw.get(slot()), left.worldLeft(true)]).toEqual([A, B, undefined]);
  expect((await shelf()).list().map((r) => r.name)).toEqual(["Hills copy"]);
}, 20000);

it("asks nothing of a page that is gone when its clock for old drawings comes round", async () => {
  const later: (() => void)[] = [], real = setTimeout;
  vi.stubGlobal("setTimeout", (run: () => void, ms?: number, ...rest: unknown[]) => (ms === 5000 ? later.push(run) : real(run, ms, ...rest)));
  const page = await open(flat(), true);
  expect(page.f.ready).toBe(true);
  expect(later.length).toBeGreaterThan(0);
  vi.stubGlobal("document", undefined);
  // Until the page has nothing else to do, or it wouldn't look that far.
  for (let i = 0; i < 10; i++) {
    for (const run of later.splice(0)) expect(run).not.toThrow();
    await new Promise((r) => real(r, 50));
  }
}, 20000);

it("keeps a guest's own from an account that signs in while it is on its way", async () => {
  await leaves();
  const slow = gate();
  source.read.mockImplementationOnce(async () => { await slow.pause(); return map(); });
  const page = await comes();
  await slow.begun;
  page.signIn();
  slow.release();
  await page.until(() => !left.worldLeft(true) || page.warned.length, 1300);
  expect([(await shelf(user)).list(), left.worldLeft(true)?.prefix, account.signed]).toEqual([[], home, []]);
  // And it isn't offered to them either.
  expect(page.label("fg-again")).toBe("");
}, 20000);

it("keeps what never came back, however many trips follow", async () => {
  await leaves();
  near.raw.set(slot(), B);
  source.read.mockRejectedValueOnce(Error("offline"));
  const page = await comes();
  await over(page);
  expect(page.label("fg-again")).toMatch(/^Open what you left again/);
  await page.draw(drawn(300, 7));
  expect(await trip(page), page.warned.join()).toBe(true);
  expect(JSON.stringify([left.worldLeft(true), waiting()])).toContain("100,4000,0");
  // The newer one opens by itself, and the older one still waits.
  const again = await comes();
  expect(await again.until(() => !left.worldLeft(true) && again.label("fg-again"), 4000), again.line()).toBe(true);
  expect(again.root()).toBe(await stateRoot(drawn(300, 7)));
  await again.press("fg-again");
  expect(await again.until(() => !waiting().length, 4000), again.line()).toBe(true);
  expect([shows(again), near.raw.get(slot())]).toEqual([A, B]);
}, 30000);

it("waits on where the device has no room for the copy", async () => {
  await leaves(false);
  near.raw.set(slot(user), B);
  const slow = gate();
  source.read.mockImplementationOnce(async () => { await slow.pause(); return map(); });
  const page = await comes(false);
  await slow.begun;
  // Full: what stands there stays, and nothing more goes in.
  vi.stubGlobal("localStorage", memory(near.raw, 0).store);
  page.f.unkept = page.f.unwritten = true;
  slow.release();
  await over(page);
  expect([shows(page), near.raw.has(user + "library")]).toEqual([A, false]);
  expect(page.said.join()).not.toMatch(/is a copy of its own now, in My Worlds/);
  expect(left.worldLeft(true)).toMatchObject({ strokes: A });
}, 20000);

it("doesn't take another world they opened meanwhile for it", async () => {
  await leaves();
  near.raw.set(slot(), B);
  const { thumbnail } = await import("../src/library.js"), other = drawn(300, 8), root = await stateRoot(other);
  await (await shelf()).put({ ...info, world: "9".repeat(24), root, name: "Valley", date: Date.now(), count: 1, seed: 8, thumb: thumbnail([]) }, other);
  const slow = gate();
  source.read.mockImplementationOnce(async () => { await slow.pause(); return map(); });
  const page = await comes();
  await slow.begun;
  await page.openWorld("Valley");
  expect(await page.until(() => page.root() === root, 2500)).toBe(true);
  slow.release();
  await over(page);
  expect([page.root(), strokesLeft(), page.said.join().includes("copy of its own")]).toEqual([root, [A], false]);
  // A press opens it all the same, and Valley stays what it is.
  await page.press("fg-again");
  expect(await page.until(() => !waiting().length, 4000), page.line()).toBe(true);
  expect(shows(page)).toBe(A);
  expect((await shelf()).list().map((r) => r.name).sort()).toEqual(["Hills copy", "Valley"]);
}, 20000);

it("opens the drawing that was on screen where its saved world lost the edits beside it", async () => {
  const large = largeStore();
  vi.stubGlobal("indexedDB", large.indexedDB);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  const w = await lastingWorld(), store = deviceEntries(w);
  near.raw.set(home + "library", JSON.stringify({ format: "forge-library/1", rows: [store.row] }));
  for (const [k, v] of [store.body, ...store.edits]) large.raw.set(k!, v);
  const page = await open(flat(), true);
  await page.openWorld("Hills");
  expect(await page.until(() => page.root() === w.wholeRoot, 4000), page.line()).toBe(true);
  large.raw.set(home + w.wholeRoot, recipeText(w.whole));
  expect(await trip(page), page.warned.join()).toBe(true);
  for (const [k] of store.edits) large.raw.delete(k!);
  const again = await comes();
  await over(again);
  expect([again.f.recipe().edits.length, left.worldLeft(true)]).toEqual([4, undefined]);
  // The saved world is as it was.
  expect((await shelf()).list().some((r) => r.root === w.info.root)).toBe(true);
}, 30000);

it("says before the sixth trip that five still wait, and goes once one of them is open again", async () => {
  for (let n = 0; n < 5; n++) left.noteTourLeft(home, { map: "bellwater640", strokes: JSON.stringify(drawn(n + 1).edits), name: "Hills" });
  const page = await comes(true, undefined, "");
  await page.until(() => page.label("fg-again-4"), 4000);
  await page.draw(drawn(300, 7));
  expect(await trip(page)).toBe(false);
  expect(page.warned.join()).toBe("Five drawings are still waiting in My Worlds. Open or remove one of them before you leave.");
  expect([page.root(), waiting().length]).toEqual([await stateRoot(drawn(300, 7)), 5]);
  expect(page.all()).toEqual(expect.arrayContaining(["These drawings are still waiting", "Open Hills", "Remove Hills"]));
  expect(page.all().filter((label) => /^(Open|Remove) Hills$/.test(label))).toHaveLength(10);
  await page.press("fg-again");
  expect(await page.until(() => waiting().length === 4, 4000), page.line()).toBe(true);
  expect(await trip(page), page.warned.join()).toBe(true);
}, 30000);

it("goes again once one that can never be opened is removed, after one question", async () => {
  source.read.mockReset().mockRejectedValue(Error("gone for good"));
  for (let n = 0; n < 5; n++) left.noteTourLeft(home, { map: "bellwater640", strokes: JSON.stringify(drawn(n + 1).edits), name: "Hills " + n });
  vi.stubGlobal("sessionStorage", memory().store);
  const page = await comes(true, undefined, ""), all = () => waiting().map((e) => e.name).sort();
  await page.until(() => page.label("fg-again-4-remove"), 4000);
  await page.draw(drawn(300, 7));
  const name = page.label("fg-again-2").replace("Open ", ""), others = all().filter((n) => n !== name);
  await page.press("fg-again-2");
  expect(await page.until(() => page.warned.length && page.label("fg-again-2"), 4000)).toBe(true);
  expect(await page.until(() => page.said.join().includes(name + " couldn't be opened. It still waits here."), 2000), page.said.join()).toBe(true);
  await page.press("fg-again-2-remove");
  expect(page.label("fg-again-ask")).toMatch(new RegExp("^Remove " + name + ", which you left on .+\\? What you built there is gone for good"));
  // Nothing else is asked or offered meanwhile; a second press of the same hand, and "Keep it", remove nothing.
  expect([page.label("fg-again"), page.label("fg-dev")]).toEqual(["", ""]);
  await page.press("fg-again-sure");
  await page.press("fg-keep-it");
  expect([all().length, page.label("fg-again-ask")]).toEqual([5, ""]);
  await page.press("fg-again-2-remove");
  await new Promise((r) => setTimeout(r, 520));
  await page.press("fg-again-sure");
  expect(all()).toEqual(others);
  expect(page.root()).toBe(await stateRoot(drawn(300, 7)));
  expect(await trip(page), page.warned.join()).toBe(true);
}, 30000);

it("offers to remove one only where it couldn't be opened, or five wait", async () => {
  await leaves();
  source.read.mockRejectedValueOnce(Error("offline"));
  const page = await comes();
  await over(page);
  expect([page.label("fg-again-line"), page.label("fg-again-remove")]).toEqual(["", "Remove Hills"]);
  vi.stubGlobal("sessionStorage", memory().store);
  const other = await comes(true, undefined, "");
  expect(await other.until(() => other.label("fg-again"), 4000)).toBe(true);
  expect(other.label("fg-again-remove")).toBe("");
}, 20000);

it("lets go of a drawing that was opened again by another way", async () => {
  const page = await open(flat(), true), world = drawn(100, 5), root = await stateRoot(world);
  await page.draw(world);
  expect(await trip(page), page.warned.join()).toBe(true);
  expect(waiting()).toHaveLength(1);
  // The tab was closed out there. Another one opens the Forge and goes on with the same drawing from the list.
  vi.stubGlobal("sessionStorage", memory().store);
  const later = await comes(true, undefined, "");
  expect(await later.until(() => later.label("fg-again") && later.label("fg-tile-0"), 4000), later.line()).toBe(true);
  await later.press("fg-tile-0");
  await later.press("fg-open");
  expect(await later.until(() => later.root() === root && !waiting().length, 4000), later.line()).toBe(true);
  expect(left.allBack(home)).toHaveLength(1);
}, 20000);

it("stays, and leaves nothing behind, where the envelope has no room", async () => {
  const page = await open(flat(), true);
  await page.draw(drawn(100, 5));
  const set = near.store.setItem;
  near.store.setItem = (key, value) => { if (key.endsWith(":drawing")) throw new DOMException("full", "QuotaExceededError"); set(key, value); };
  expect(await trip(page)).toBe(false);
  expect(page.warned.join()).toMatch(/no way back/);
  expect([...near.raw.keys()].filter((k) => k.includes("left:"))).toEqual([]);
}, 20000);

// Round 3.
const back = () => left.allBack(home), row = (page: Page) => page.label("fg-again"), more = (x: number, id = 2) => ({ ...drawn(x).edits[0]!, id });
/** A tab of its own on the same device. */
async function elsewhere<T>(act: () => Promise<T>) {
  const mine = sessionStorage;
  vi.stubGlobal("sessionStorage", memory().store);
  try { return await act(); } finally { vi.stubGlobal("sessionStorage", mine); }
}
/** A new page of the Forge, once it has looked at what is back. */
async function visit() {
  const page = await comes(true, undefined, "");
  expect(await page.until(() => page.label("fg-dev"), 4000), page.line()).toBe(true);
  await new Promise((r) => setTimeout(r, 60));
  return page;
}

it("still opens for the tab that left it after another tab opened the same drawing", async () => {
  const page = await open(flat(), true), world = drawn(100, 5), root = await stateRoot(world);
  await page.draw(world);
  expect(await trip(page), page.warned.join()).toBe(true);
  await elsewhere(async () => {
    const other = await visit();
    await other.press("fg-tile-0");
    await other.press("fg-open");
    expect(await other.until(() => other.root() === root && !row(other), 4000), other.line()).toBe(true);
  });
  expect([waiting().length, back().length]).toEqual([0, 1]);
  const again = await comes();
  expect(await again.until(() => again.root() === root && !left.worldLeft(true), 4000), again.line()).toBe(true);
}, 20000);

it("shows it again by itself where another tab put something else in its place, and not where they went on building", async () => {
  await leaves();
  await over(await comes());
  expect([waiting().length, back().length]).toEqual([0, 1]);
  near.raw.set(slot(), JSON.stringify([...a, more(300)]));
  expect(row(await visit())).toBe("");
  near.raw.set(slot(), B);
  const page = await visit();
  expect([row(page), page.label("fg-again-remove")]).toEqual(["Open what you left again · Hills", "Remove Hills"]);
  await page.press("fg-again");
  expect(await page.until(() => !row(page), 4000), page.line()).toBe(true);
  expect([shows(page), near.raw.get(slot())]).toEqual([A, B]);
  // It is a world of its own by now, and nothing waits for it.
  expect(row(await visit())).toBe("");
}, 30000);

it("doesn't show it again once a full copy has taken the strokes over", async () => {
  await leaves();
  const page = await comes();
  await over(page);
  await page.f.fullCopy?.();
  if (!page.f.fullCopy) await page.press("fg-save");
  expect(await page.until(() => near.raw.get(slot()) === "[]", 4000), page.line()).toBe(true);
  expect(row(await visit())).toBe("");
}, 20000);

it("goes after seven days, or for a new one that needs the room, and one that waits goes for neither", async () => {
  const now = Date.now(), ids: string[] = [];
  for (let n = 0; n < 5; n++) ids.push(left.noteTourLeft(home, { map: "bellwater640", name: "Hills " + n }));
  for (const [n, key] of ids.slice(0, 4).entries()) {
    vi.spyOn(Date, "now").mockReturnValue(now - (n ? n : 8) * 86_400_000);
    left.markBack(key, "");
  }
  vi.restoreAllMocks();
  vi.stubGlobal("sessionStorage", memory().store);
  const page = await visit();
  expect(await page.until(() => back().length === 3, 2000)).toBe(true);
  expect(back().map((e) => e.key)).toEqual([ids[3], ids[2], ids[1]]);
  // Four are here. The first trip has room, the second takes the place of the one that has been back for longest.
  await page.draw(drawn(300, 7));
  expect(await trip(page), page.warned.join()).toBe(true);
  expect(back()).toHaveLength(3);
  const next = await elsewhere(visit);
  await next.draw(drawn(400, 8));
  expect(await trip(next), next.warned.join()).toBe(true);
  expect(back().map((e) => e.key)).toEqual([ids[2], ids[1]]);
  expect(waiting().map((e) => e.key)).toContain(ids[4]);
  expect(waiting()).toHaveLength(3);
}, 30000);

it("keeps what is on screen where the device can't, and says why", async () => {
  await leaves();
  source.read.mockRejectedValueOnce(Error("offline"));
  const page = await comes();
  await over(page);
  const level = map(), mine = JSON.stringify([...a, more(200)]);
  await page.f.load(level.recipe, home, undefined, level.stream);
  Object.assign(level.stream, { editing: true, overlay: JSON.parse(mine) });
  page.f.unkept = page.f.unwritten = true;
  page.warned.length = 0;
  await page.press("fg-again");
  await page.until(() => page.warned.length, 2000);
  expect([shows(page), page.warned, waiting().length]).toEqual([mine, ["Save a full copy of the landscape before leaving."], 1]);
}, 20000);

it("sees that another tab took the place of what is on screen, before it opens the one that waits", async () => {
  await leaves();
  source.read.mockRejectedValueOnce(Error("offline"));
  const page = await comes();
  await over(page);
  const level = map(), mine = JSON.stringify([...a, more(200)]);
  await page.f.load(level.recipe, home, undefined, level.stream);
  Object.assign(level.stream, { editing: true, overlay: JSON.parse(mine) });
  // In the large store, of which this page still remembers what it wrote itself.
  const large = largeStore(), { device } = await import("../src/device.js");
  vi.stubGlobal("indexedDB", large.indexedDB);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  large.raw.set(slot(), mine);
  await device.prepare(slot().slice(0, -4));
  expect(device.getItem(slot())).toBe(mine);
  large.raw.set(slot(), B);
  await page.press("fg-again");
  await page.until(() => page.warned.length, 2000);
  expect([shows(page), large.raw.get(slot())]).toEqual([mine, B]);
}, 20000);

it("hands the ground its owner's word, and it is no longer good once they sign in", async () => {
  await leaves();
  near.raw.set(slot(user), B);
  const slow = gate(), page = await comes();
  let valid = () => true;
  page.f.startRegionalEdit = async (strokes: typeof a, still = () => true) => {
    valid = still;
    expect(still()).toBe(true);
    await slow.pause();
    if (!still()) throw Error("not theirs");
    Object.assign(page.f.stream, { editing: true, overlay: strokes });
  };
  await slow.begun;
  page.signIn();
  expect(valid()).toBe(false);
  slow.release();
  await page.until(() => page.warned.length, 2000);
  expect([shows(page), near.raw.get(slot(user)), left.worldLeft(true)?.prefix, back()]).toEqual(["[]", B, home, []]);
}, 20000);

it("opens the very drawing it looked at, not one that another tab adds to meanwhile", async () => {
  const large = largeStore();
  vi.stubGlobal("indexedDB", large.indexedDB);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  const w = await lastingWorld(), store = deviceEntries(w);
  near.raw.set(home + "library", JSON.stringify({ format: "forge-library/1", rows: [store.row] }));
  large.raw.set(store.body[0]!, store.body[1]);
  const page = await open(flat(), true);
  await page.openWorld("Hills");
  expect(await page.until(() => page.root() === w.info.root, 4000), page.line()).toBe(true);
  expect(await trip(page), page.warned.join()).toBe(true);
  const again = await comes(), { device } = await import("../src/device.js"), under = device.under.bind(device);
  let reads = 0;
  vi.spyOn(device, "under").mockImplementation(async (from: string) => {
    const all = await under(from);
    if (from === "forge-edits:guest:" + w.info.world + ":" && ++reads === 1) await device.keep(store.edits);
    return all;
  });
  await over(again);
  expect(again.root()).toBe(w.info.root);
}, 30000);
