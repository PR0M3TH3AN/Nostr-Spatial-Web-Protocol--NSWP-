// Every finished change is on this device within moments, as an edit beside its drawing (stream-writer.ts). A page of My Worlds
// itself (worlds-page.ts); what the Forge there does with a finished change is what the real one does (forge.ts, tried in
// stream-writer-forge.test.ts). The last test holds that none of it happens while edits aren't written.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { readShelf } = await import("../src/library.js"), { holds } = await import("../src/lasting-table.js");
import type { EditRecord } from "../src/workshop-records.js";

const empty = newRecipe(1), mine = "forge:user:" + pubkey + ":", guests = "forge:";
/** The ground with these strokes. Each number is one of its own. */
const hills = (...these: number[]) => normalize({ ...newRecipe(11), edits: these.map((n, i) => ({ id: i + 1, op: "add" as const, radiusMm: 3000, pointsMm: [[n * 4000 - 20000, 4000, -6000]] })) });
const spots = (page: Page) => (page.f.recipe().edits as { pointsMm: number[][] }[]).map((e) => (e.pointsMm[0]![0]! + 20000) / 4000).sort((a, b) => a - b);
type Page = Awaited<ReturnType<typeof open>>;
let writes = true;
async function visit(guest = true) {
  const page = await open(empty, guest);
  (await import("../src/streamed.js")).streamed.open = writes;
  return page;
}
const still = async (page: Page) => { await page.until(() => !/…$/.test(page.line())); await page.until(() => false, 30); };
async function openHills(guest = true, name = "Hills") {
  const page = await visit(guest);
  await page.openWorld(name);
  expect(await page.until(() => page.said.some((s) => s.startsWith("Opened")) || page.warned.length), page.line()).toBeTruthy();
  await still(page);
  expect(page.warned).toEqual([]);
  return page;
}
/** A finished change, as the Forge takes it up. Whether this device has it. */
async function draw(page: Page, recipe: ReturnType<typeof hills>, by?: object) {
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js");
  try {
    const beside = page.f.beside?.(recipe, by), root = await stateRoot(recipe);
    await writeDrawing(device, page.f.prefix, root, recipeText(recipe), Date.now(), page.f.goesOnFrom?.(), beside?.entries);
    beside?.kept();
    return true;
  } catch { return false; } finally { await page.draw(recipe); }
}
const text = (key: string) => (large.raw.get(key) ?? small.raw.get(key)) as string | undefined;
const rows = (prefix = guests) => readShelf(text(prefix + "library") ?? null).rows;
const edits = (who = "guest") => [...large.raw].filter(([k]) => k.startsWith("forge-edits:" + who + ":")).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => JSON.parse(v as string).edit as EditRecord);
const spot = (e: EditRecord) => (((e.steps[0]![3] as { pointsMm: number[][] }).pointsMm[0]![0]! + 20000) / 4000);
const madeOf = (row: { root: string; world: string }, prefix = guests) => JSON.parse(text(prefix + row.root + ":" + row.world) ?? "{}").made;
async function press(page: Page, id: string, value?: string) { await page.press(id, value); await still(page); }
/** A world that was begun and saved on this visit. */
async function saved(...these: number[]) {
  const page = await visit();
  await still(page);
  await draw(page, hills(...these));
  await press(page, "fg-as", "Hills");
  expect(page.warned).toEqual([]);
  return page;
}
beforeEach(async () => { writes = true; large.refuse = () => false; large.written = () => {}; const page = await open(empty, true); await page.until(() => false, 100); signer.guest = false; small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

test("the first save makes the names with an edit in them, and every change after it is one edit, there when the page closes", async () => {
  const page = await saved(1, 2), [row] = rows(), made = madeOf(row!);
  expect(edits()).toEqual([]);
  // Two strokes and the edit that they are.
  expect(made.authors.map((a: unknown[]) => a.slice(1))).toEqual([[3, 0, "You"]]);
  for (const n of [3, 4]) expect(await draw(page, hills(...[1, 2, 3, 4].slice(0, n)))).toBe(true);
  expect(edits().map((e) => [e.steps.length, e.on === edits()[0]!.on, e.prev! > 0])).toEqual([[1, true, true], [1, true, true]]);
  expect(text("forge:last")).toBe(await stateRoot(hills(1, 2, 3, 4)));
  // Nobody pressed Save. The version is still the one it was, and the world opens with both.
  expect(rows()).toHaveLength(1);
  expect(spots(await openHills())).toEqual([1, 2, 3, 4]);
}, 60_000);

test("a world without names that nobody changes is saved as it is, and gets them with the first change", async () => {
  writes = false;
  await saved(1);
  expect(large.raw.size).toBe(0);
  writes = true;
  let page = await openHills();
  await press(page, "fg-save");
  expect(rows().every((r) => !madeOf(r))).toBe(true);
  expect(await draw(page, hills(1, 2))).toBe(true);
  // Nothing is kept yet for an edit to stand on. The drawing has it.
  expect([edits(), text("forge:last")]).toEqual([[], await stateRoot(hills(1, 2))]);
  await press(page, "fg-save");
  const made = madeOf(rows()[0]!);
  expect(made.authors.map((a: unknown[]) => a.slice(1))).toEqual([[1, 0, "Here before"], [2, 0, "You"]]);
  await draw(page, hills(1, 2, 3));
  expect(edits()).toHaveLength(1);
  page = await openHills();
  expect(spots(page)).toEqual([1, 2, 3]);
}, 60_000);

test("Undo and Redo are edits, and what comes back has the name it had", async () => {
  const page = await saved(1);
  await draw(page, hills(1, 2));
  await draw(page, hills(1));
  expect(spots(await openHills())).toEqual([1]);
  // The page it was drawn on is still open.
  await draw(page, hills(1, 2));
  const [add, cut, back] = edits();
  expect([add!.steps[0]!.slice(0, 2), cut!.steps[0]!.slice(0, 2), back!.steps[0]!.slice(0, 2)]).toEqual([["add", "stroke"], ["cut", "stroke"], ["add", "stroke"]]);
  expect(new Set([add, cut, back].map((e) => e!.steps[0]![2])).size).toBe(1);
  expect(spots(await openHills())).toEqual([1, 2]);
}, 60_000);

test("a save has all edits in it, and the next ones stand on it", async () => {
  const page = await saved(1);
  await draw(page, hills(1, 2));
  await press(page, "fg-save");
  await draw(page, hills(1, 2, 3));
  const [a, b] = edits(), made = madeOf(rows().find((r) => r.count === 2)!);
  expect([a!.on !== b!.on, made.from.includes(a!.on), holds(made)[a!.by]! >= Number(a!.n.split("-")[1])]).toEqual([true, true, true]);
  const again = await openHills();
  expect(spots(again)).toEqual([1, 2, 3]);
  // The next visit begins with a version that has the last drawing in it. Its edits go on from that one, under a new tag.
  await draw(again, hills(1, 2, 3, 4));
  const last = edits().find((e) => e.by !== a!.by)!;
  expect([last.on === b!.on, last.prev, last.knew]).toEqual([false, 0, undefined]);
  expect(spots(await openHills())).toEqual([1, 2, 3, 4]);
}, 60_000);

test("an agent's change is an edit of its own", async () => {
  const page = await saved(1), builder = { name: "Claude", kind: "agent" };
  await draw(page, hills(1, 2), builder);
  await draw(page, hills(1, 2, 3));
  await draw(page, hills(1, 2, 3, 4), builder);
  const by = edits().sort((a, b) => a.t! - b.t!);
  expect(by.map((e) => e.who!.name)).toEqual(["Claude", "You", "Claude"]);
  expect([by[0]!.by === by[2]!.by, by[2]!.knew]).toEqual([true, { [by[1]!.by]: Number(by[1]!.n.split("-")[1]) }]);
  expect(spots(await openHills())).toEqual([1, 2, 3, 4]);
}, 60_000);

/** Who made each hill, by the names saved with the world. */
async function makers(row = rows()[0]!) {
  const made = madeOf(row), { namesIn } = await import("../src/lasting-table.js"), by = new Map((made.authors as [string, number, number, string][]).map(([tag, , kind, name]) => [tag, (kind ? "agent " : "") + name]));
  return namesIn(made).stroke.map((n) => by.get(n.split("-")[0]!));
}
test("a world that was never saved: what an agent builds in it is the agent's from the first save on, and the rest is the person's", async () => {
  const page = await visit(), builder = { name: "Claude", kind: "agent" };
  await still(page);
  await draw(page, hills(1));
  await draw(page, hills(1, 2), builder);
  await draw(page, hills(1, 2, 3));
  await draw(page, hills(1, 2, 3, 4), builder);
  // Taken out and brought back, as by Undo and Redo, it is still theirs.
  await draw(page, hills(1, 2, 3));
  await draw(page, hills(1, 2, 3, 4));
  expect(edits()).toEqual([]);
  await press(page, "fg-as", "Hills");
  expect(page.warned).toEqual([]);
  expect(await makers()).toEqual(["You", "agent Claude", "You", "agent Claude"]);
  // The edits after it go on with the same names.
  await draw(page, hills(1, 2, 3, 4, 5), builder);
  await press(page, "fg-save");
  expect(await makers()).toEqual(["You", "agent Claude", "You", "agent Claude", "agent Claude"]);
  expect(new Set(madeOf(rows()[0]!).authors.map((a: string[]) => a[3])).size).toBe(madeOf(rows()[0]!).authors.length);
}, 60_000);

test("a world saved before there were names: an agent's work in it is the agent's, and what stood there isn't", async () => {
  writes = false;
  await saved(1, 2);
  writes = true;
  const page = await openHills();
  await draw(page, hills(1, 2, 3), { name: "Claude", kind: "agent" });
  await draw(page, hills(1, 2, 3, 4));
  await press(page, "fg-save");
  const all = await makers();
  expect([all[2], all.filter((n) => n === "agent Claude").length, all[3]]).toEqual(["agent Claude", 1, "You"]);
}, 60_000);

test("another world opened meanwhile: nothing of the first one's agent is in its names", async () => {
  await saved(1);
  const page = await visit();
  await still(page);
  await draw(page, hills(6), { name: "Claude", kind: "agent" });
  await page.openWorld("Hills");
  await still(page);
  await draw(page, hills(1, 2));
  await press(page, "fg-save");
  expect(madeOf(rows().find((r) => r.name === "Hills")!).authors.map((a: string[]) => a[3])).not.toContain("Claude");
}, 60_000);

test("a full device: the change stays on the page, nothing older goes, and the next that has room takes it along", async () => {
  const page = await saved(1);
  await draw(page, hills(1, 2));
  const before = [new Map(small.raw), new Map(large.raw)];
  large.refuse = () => true;
  expect([await draw(page, hills(1, 2, 3)), await draw(page, hills(1, 2, 3, 4))]).toEqual([false, false]);
  expect([small.raw, large.raw]).toEqual(before);
  large.refuse = () => false;
  // Closed now, it opens with what was kept.
  expect(spots(await openHills())).toEqual([1, 2]);
  expect(await draw(page, hills(1, 2, 3, 4, 5))).toBe(true);
  expect(edits()).toHaveLength(4);
  expect(spots(await openHills())).toEqual([1, 2, 3, 4, 5]);
}, 60_000);

test("a table that can't be made stops the save, and the edits and the drawing stay", async () => {
  const page = await saved(1), { Lasting } = await import("../src/stream-state.js");
  await draw(page, hills(1, 2));
  const kept = [rows(), edits().length];
  vi.spyOn(Lasting.prototype, "table").mockImplementation(() => { throw Error("not today"); });
  await page.press("fg-save");
  await still(page);
  expect(page.warned).toEqual(["Device save failed. Download a world copy."]);
  expect([rows(), edits().length, text("forge:last")]).toEqual([...kept, await stateRoot(hills(1, 2))]);
  vi.restoreAllMocks();
  await draw(page, hills(1, 2, 3));
  expect(spots(await openHills())).toEqual([1, 2, 3]);
}, 60_000);

test("two tabs of one world: what is drawn in both is there, also when one of them saves meanwhile", async () => {
  await saved(1);
  const one = await openHills(), two = await openHills();
  await draw(one, hills(1, 2));
  await draw(two, hills(1, 3));
  await draw(one, hills(1, 2, 4));
  expect(new Set(edits().map((e) => e.by)).size).toBe(2);
  await press(one, "fg-save");
  await draw(two, hills(1, 3, 5));
  const three = await openHills();
  expect(spots(three)).toEqual([1, 2, 3, 4, 5]);
}, 60_000);

test("a page that opens between two tabs goes on from both, and knows of the edits it shows", async () => {
  await saved(1);
  const one = await openHills(), two = await openHills();
  await draw(two, hills(1, 3));
  await draw(one, hills(1, 2));
  // The last drawing was the one tab's, and is a version by now. The other's edit was put onto it, so what is done here comes after that.
  const three = await openHills(), theirs = edits().find((e) => spot(e) === 3)!;
  expect(spots(three)).toEqual([1, 2, 3]);
  await draw(three, normalize({ ...three.f.recipe(), edits: [...three.f.recipe().edits, { ...hills(6).edits[0]!, id: 9 }] }));
  expect(edits().find((e) => spot(e) === 6)).toMatchObject({ knew: { [theirs.by]: Number(theirs.n.split("-")[1]) }, t: theirs.t! + 1 });
  expect(spots(await openHills())).toEqual([1, 2, 3, 6]);
  // The one tab saves without knowing of any of it: that is another way on, and both are kept, each as a world.
  await draw(one, hills(1, 2, 4));
  await press(one, "fg-save");
  const last = await visit();
  await last.openWorld("Hills");
  expect(await last.until(() => last.said.some((s) => s.startsWith("Kept as two worlds"))), JSON.stringify(last.said)).toBe(true);
  expect(new Set(rows().map((r) => r.world)).size).toBe(2);
}, 60_000);

test("signed in: edits that only this device has are not called saved in the account", async () => {
  const page = await visit(false);
  await page.until(() => /in your account/.test(page.line()));
  await draw(page, hills(1));
  await page.press("fg-as", "Hills");
  const line = (p: Page) => p.f.keeping.said().line;
  expect(await page.until(() => line(page) === "In your account"), JSON.stringify([page.said, page.warned])).toBe(true);
  const one = await openHills(false), two = await openHills(false);
  await draw(two, hills(1, 3));
  await draw(one, hills(1, 2));
  expect(edits(pubkey)).toHaveLength(2);
  const three = await openHills(false);
  expect(spots(three)).toEqual([1, 2, 3]);
  expect(await three.until(() => line(three) === "New changes only on this device", 3000), line(three)).toBe(true);
}, 60_000);

test("a guest who signs in: the edits come along, and from the save on they are the account's", async () => {
  const page = await saved(1);
  await draw(page, hills(1, 2));
  page.signIn();
  expect(await page.until(() => /in your account/.test(page.line())), page.line()).toBe(true);
  await still(page);
  expect(await draw(page, hills(1, 2, 3))).toBe(true);
  // Nobody has saved it in the account yet: the drawing is kept there, and no edit without a version.
  expect([text(mine + "last"), edits(pubkey)]).toEqual([await stateRoot(hills(1, 2, 3)), []]);
  await page.press("fg-save");
  expect(await page.until(() => page.f.prefix === mine && rows(mine).some((r) => r.count === 3)), JSON.stringify([page.said, page.warned])).toBe(true);
  await still(page);
  const made = madeOf(rows(mine).find((r) => r.count === 3)!, mine);
  for (const e of edits()) expect(holds(made)[e.by]).toBeGreaterThanOrEqual(Number(e.n.split("-")[1]));
  const guest = edits().length;
  await draw(page, hills(1, 2, 3, 4));
  expect([edits().length, edits(pubkey).length]).toEqual([guest, 1]);
  expect(spots(await openHills(false))).toEqual([1, 2, 3, 4]);
}, 60_000);

test("nothing of the world is copied or hashed for a change", async () => {
  const page = await saved(1), digest = vi.spyOn(crypto.subtle, "digest"), stringify = vi.spyOn(JSON, "stringify");
  const recipe = hills(1, 2), beside = (stringify.mockClear(), digest.mockClear(), page.f.beside(recipe));
  expect(digest).not.toHaveBeenCalled();
  expect(beside.entries).toHaveLength(1);
  expect(Math.max(...stringify.mock.results.map((r) => String(r.value).length))).toBeLessThan(700);
}, 60_000);

test("closed at any moment of a change or a save, the world opens with everything that was finished", async () => {
  const page = await saved(1), states: { small: Map<string, string>; large: Map<string, unknown>; done: number; begun: number }[] = [];
  let done = 1, begun = 1;
  const look = () => void states.push({ small: new Map(small.raw), large: new Map(large.raw), done, begun }), set = small.store.setItem;
  large.written = look;
  small.store.setItem = (k, v) => { set(k, v); look(); };
  try {
    for (const step of ["draw", "draw", "save", "draw"]) {
      if (step === "save") await press(page, "fg-save");
      else { begun++; expect(await draw(page, hills(...Array.from({ length: begun }, (_, i) => i + 1)))).toBe(true); done = begun; }
    }
  } finally { small.store.setItem = set; large.written = () => {}; }
  expect(states.length).toBeGreaterThan(4);
  const seen = new Set<string>();
  for (const s of states) {
    const key = JSON.stringify([[...s.small], [...s.large], s.done]);
    if (seen.has(key)) continue;
    seen.add(key);
    small.raw.clear(); large.raw.clear();
    for (const [k, v] of s.small) small.raw.set(k, v);
    for (const [k, v] of s.large) large.raw.set(k, v);
    // The drawing and its edit: both or neither.
    const held = spots(await openHills()).length;
    expect([s.done, s.begun]).toContain(held);
    expect(edits().length ? text("forge:last") : "").toBe(edits().length ? await stateRoot(hills(...Array.from({ length: held }, (_, i) => i + 1))) : "");
  }
}, 120_000);

test("while edits aren't written, this device's storage is what it is without any of this", async () => {
  writes = false;
  const { device } = await import("../src/device.js");
  expect((await import("../src/streamed.js")).streamed.open).toBe(false);
  const page = await saved(1, 2), asked = vi.spyOn(device, "write");
  for (const recipe of [hills(1, 2, 3), hills(1, 2), hills(1, 2, 3)]) {
    expect(page.f.beside(recipe)).toBeUndefined();
    await draw(page, recipe);
  }
  await press(page, "fg-save");
  await draw(page, hills(1, 2, 3, 4));
  expect(large.raw.size).toBe(0);
  expect([...small.raw.keys()].filter((k) => k.startsWith("forge-edits:") || /:[0-9a-f]{24}$/.test(k))).toEqual([]);
  expect(asked.mock.calls.flatMap(([, all]) => all.map(([k]) => k)).every((k) => k.startsWith("forge:"))).toBe(true);
  expect([...small.raw.values()].some((v) => v.includes('"made"') || v.includes('"knew"'))).toBe(false);
}, 60_000);
