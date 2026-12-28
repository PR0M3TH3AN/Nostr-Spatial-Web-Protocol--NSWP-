// A world that saves itself, on a page of My Worlds itself (worlds-page.ts) with the switch on: what goes out without a press,
// what the person reads, and what becomes of their work when something goes wrong. The account and the folder are made up, and
// minutes are parts of a second here; how often it sends is counted in stream-pace.test.ts, with the real ones.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, folder, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { readShelf } = await import("../src/library.js");
type Recipe = ReturnType<typeof newRecipe>;
type Page = Awaited<ReturnType<typeof open>>;

const empty = newRecipe(1), mine = "forge:user:" + pubkey + ":";
/** The ground with these strokes. Each number is one of its own. */
const hills = (...these: number[]): Recipe => normalize({ ...newRecipe(11), edits: these.map((n, i) => ({ id: i + 1, op: "add" as const, radiusMm: 3000, pointsMm: [[n * 4000 - 20000, 4000, -6000]] })) });
const spots = (r: Recipe) => (r.edits as { pointsMm: number[][] }[]).map((e) => (e.pointsMm[0]![0]! + 20000) / 4000).sort((a, b) => a - b);
const text = (key: string) => (large.raw.get(key) ?? small.raw.get(key)) as string | undefined;
const rows = () => readShelf(text(mine + "library") ?? null).rows;
const kept = () => [...large.raw.keys()].filter((k) => String(k).startsWith("forge-edits:" + pubkey));
const versions = () => account.signed.filter((s) => /^fg-[vh]-/.test(s)), records = () => account.signed.filter((s) => s.startsWith("fg-e-"));
const said = (page: Page) => page.f.keeping.said() as { line: string; more: string; presses: string[]; since?: string; where?: string };

let writes = true;
/** A page opens. `quick`: a minute takes 20 ms. */
async function visit(quick = true) {
  const page = await open(empty);
  (await import("../src/streamed.js")).streamed.open = writes;
  const { PACE } = await import("../src/stream-pace.js");
  if (quick) Object.assign(PACE, { record: 40, recordSmall: 60, version: 200, versionQuiet: 60_000, gather: 20, first: 60, most: 50 });
  await page.until(() => !/…$/.test(page.line()));
  return page;
}
/** A finished change, as the Forge takes it up (forge.ts). */
async function draw(page: Page, recipe: Recipe) {
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js");
  const beside = page.f.beside?.(recipe), root = await stateRoot(recipe);
  await writeDrawing(device, page.f.prefix, root, recipeText(recipe), Date.now(), page.f.goesOnFrom?.(), beside?.entries);
  await page.draw(recipe);
  beside?.kept();
}
/** The page is closed. What it hadn't sent stays on its device. */
async function close() { signer.state = "locked"; account.answer = undefined; const page = await open(empty, true); await page.until(() => false, 60); signer.guest = false; }
/** Another device of theirs: it has nothing but the account and the folder. */
async function elsewhere() { await close(); small.raw.clear(); large.raw.clear(); return visit(); }
async function shows(page: Page, want: number[], name?: string) {
  if (name !== undefined) await page.openWorld(name);
  expect(await page.until(() => JSON.stringify(spots(page.f.recipe())) === JSON.stringify(want)), JSON.stringify([spots(page.f.recipe()), page.said, page.warned, page.line()])).toBe(true);
}
const named = () => rows()[0]!.name;
const all = async (page: Page) => expect(await page.until(() => said(page).line === "In your account" && !/follow/.test(said(page).more)), JSON.stringify([said(page), page.warned, page.said])).toBe(true);
beforeEach(async () => {
  writes = true;
  large.refuse = () => false;
  await close();
  small.raw.clear();
  large.raw.clear();
  account.reset();
  folder.reset();
  folder.yes = true;
  vi.spyOn(console, "warn").mockImplementation((...a) => { if (process.env.LOUD) console.log(...a); });
});
afterEach(() => { vi.restoreAllMocks(); });

test("nobody presses anything: a new world is one file, then small records, and another device opens all of it", async () => {
  const page = await visit();
  await draw(page, hills(1, 2));
  await all(page);
  expect([folder.puts.length, versions()]).toEqual([1, []]);
  const name = named();
  await draw(page, hills(1, 2, 3));
  expect(await page.until(() => records().length > 0)).toBe(true);
  await all(page);
  expect([page.warned, page.said.filter((s) => /sav/i.test(s))]).toEqual([[], []]);
  expect(folder.asked).not.toContain("ask");
  const other = await elsewhere();
  await shows(other, [1, 2, 3], name);
  expect(other.warned).toEqual([]);
}, 60_000);

test("while something newer waits, it says when it was saved and that the rest follows", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  Object.assign((await import("../src/stream-pace.js")).PACE, { gather: 60_000 });
  await draw(page, hills(1, 2));
  expect(said(page).line).toBe("In your account");
  expect(said(page).more).toMatch(/^Saved at .+\. Newer changes follow by themselves\.$/);
  expect(said(page).presses).toEqual(["keep-this"]);
}, 60_000);

test("without the folder nothing goes before their first press, and after it the changes go by themselves", async () => {
  folder.yes = false;
  folder.says = "no";
  const page = await visit();
  await draw(page, hills(1));
  await page.until(() => false, 600);
  expect(account.signed).toEqual([]);
  expect([said(page).line, said(page).presses]).toEqual(["Only on this device", ["save"]]);
  await page.f.keeping.press("save");
  expect(await page.until(() => /^In your account/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  expect(folder.asked.filter((a) => a === "ask")).toHaveLength(1);
  const name = named(), n = versions().length;
  await draw(page, hills(1, 2));
  expect(await page.until(() => records().length > 0), JSON.stringify([said(page), page.warned])).toBe(true);
  expect([versions().length, folder.puts]).toEqual([n, []]);
  // They said no: no press asks again.
  await draw(page, hills(1, 2, 3));
  await page.press("fg-save");
  await page.until(() => false, 300);
  expect(folder.asked.filter((a) => a === "ask")).toHaveLength(1);
  await shows(await elsewhere(), [1, 2, 3], name);
}, 60_000);

test("a yes at the first press: that save is one file already", async () => {
  folder.yes = false;
  const page = await visit();
  await draw(page, hills(1, 2));
  await page.press("fg-save");
  await all(page);
  expect([folder.asked.filter((a) => a === "ask").length, folder.puts.length, versions()]).toEqual([1, 1, []]);
}, 60_000);

test("BitLogin gives no signature: it isn't asked again until Save is pressed, and all of it is on this device meanwhile", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  account.refuse = (slot) => slot.startsWith("fg-e-");
  await draw(page, hills(1, 2));
  expect(await page.until(() => said(page).line === "Safe on this device"), JSON.stringify(said(page))).toBe(true);
  expect(said(page)).toMatchObject({ more: "Press Save to go on.", presses: ["save"] });
  const asks = account.asks.length;
  await draw(page, hills(1, 2, 3));
  await page.until(() => false, 800);
  expect(account.asks.length).toBe(asks);
  expect(kept().length).toBe(2);
  account.refuse = () => false;
  const name = named();
  await page.f.keeping.press("save");
  await all(page);
  await shows(await elsewhere(), [1, 2, 3], name);
}, 60_000);

test("the folder doesn't answer: safe on this device, and the next visit sends it without a press", async () => {
  folder.instead = (what) => (what.startsWith("put:") ? { is: "unknown" } : undefined);
  const page = await visit();
  await draw(page, hills(1, 2));
  expect(await page.until(() => said(page).line === "Safe on this device"), JSON.stringify([said(page), page.warned])).toBe(true);
  expect(said(page).more).toBe("It goes on when the connection is back.");
  expect([folder.puts.length, page.warned]).toEqual([0, []]);
  const name = named();
  await close();
  folder.instead = () => undefined;
  const next = await visit();
  expect(await next.until(() => folder.puts.length === 1, 20_000), next.line()).toBe(true);
  await shows(await elsewhere(), [1, 2], name);
}, 90_000);

test("the day's files are used up: it says when it goes on", async () => {
  folder.instead = (what) => (what.startsWith("put:") ? { is: "refused", why: "too-many-today", after: 7200 } : undefined);
  const page = await visit();
  await draw(page, hills(1));
  expect(await page.until(() => said(page).line === "Safe on this device"), JSON.stringify(said(page))).toBe(true);
  expect(said(page).more).toMatch(/^It goes on at .+\.$/);
  const n = folder.asked.filter((a) => a.startsWith("put:")).length;
  await page.until(() => false, 800);
  expect(folder.asked.filter((a) => a.startsWith("put:")).length).toBe(n);
}, 60_000);

test("storage full: it says so, with the press that helps, and in a headset with words alone", async () => {
  folder.instead = (what) => (what.startsWith("put:") ? { is: "refused", why: "full", room: { used: 5e6, of: 5e6 } } : undefined);
  const page = await visit();
  await draw(page, hills(1));
  expect(await page.until(() => said(page).line === "Safe on this device"), JSON.stringify(said(page))).toBe(true);
  expect([said(page).more.startsWith("Your storage is full."), said(page).presses]).toEqual([true, ["make-room", "save"]]);
  page.f.inXR = true;
  expect(said(page).presses).toEqual(["save"]);
  expect(text(mine + "last")).toBe(await stateRoot(hills(1)));
}, 60_000);

test("closed halfway, with strokes that went nowhere yet: they open here at once, and go up by themselves", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const name = named();
  Object.assign((await import("../src/stream-pace.js")).PACE, { gather: 60_000 });
  await draw(page, hills(1, 2));
  await draw(page, hills(1, 2, 3));
  expect(records()).toEqual([]);
  await close();
  const next = await visit();
  await shows(next, [1, 2, 3], name);
  expect(await next.until(() => records().length > 0), JSON.stringify(said(next))).toBe(true);
  await shows(await elsewhere(), [1, 2, 3], name);
}, 60_000);

test("another device saved meanwhile: nothing goes over it, and both end up in one world", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const name = named(), { world } = rows()[0]!, { Files } = await import("../src/stream-own.js"), { Lasting } = await import("../src/stream-state.js"), { stampOf } = await import("../src/lasting-table.js"), { writeVersion } = await import("../src/stream-parts.js");
  const its = new Files(() => folder.own), was = await its.open((await its.newest(world))!), names = await Lasting.open(was.recipe, was.made, { name: "Ada", kind: "person" }, true), theirs = hills(1, 7), edit = names.change(theirs, await stampOf(was.recipe, was.made))!;
  await folder.put(world, name, await writeVersion(theirs, names.table(theirs), [edit], undefined, { info: { name, date: Date.now(), thumb: rows()[0]!.thumb, parent: rows()[0]!.root } }));
  await draw(page, hills(1, 2));
  await page.f.keeping.press("save");
  await shows(page, [1, 2, 7]);
  await all(page);
  await shows(await elsewhere(), [1, 2, 7], name);
}, 60_000);

test("deleted on another device: no save by itself brings it back", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const { world, name } = rows()[0]!, { Cloud } = await import("../src/cloud.js"), n = folder.puts.length;
  await new Cloud(signer as never).decide({ world, at: Date.now() + 1000, name });
  Object.assign((await import("../src/stream-pace.js")).PACE, { versionQuiet: 100, version: 100 });
  await draw(page, hills(1, 2));
  await page.until(() => false, 1500);
  expect(folder.puts.length).toBe(n);
  expect(spots(page.f.recipe())).toEqual([1, 2]);
}, 60_000);

test("Keep this version gives it a name in their files", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  expect(page.label("fg-save")).toBe("Keep this version");
  await page.press("fg-save");
  const v = folder.worlds.get(rows()[0]!.world)!.versions;
  expect(await page.until(() => v[0]!.checkpoint)).toBeTruthy();
  expect([v.length, page.warned]).toEqual([1, []]);
  // With something newer, that becomes a version first.
  await draw(page, hills(1, 2));
  await page.press("fg-save");
  expect(await page.until(() => folder.worlds.get(rows()[0]!.world)!.versions[0]!.checkpoint && folder.puts.length === 2), JSON.stringify([page.said, page.warned])).toBe(true);
}, 60_000);

test("My Worlds doesn't fill with what saved itself", async () => {
  const page = await visit();
  Object.assign((await import("../src/stream-pace.js")).PACE, { version: 1, versionQuiet: 1, record: 60_000 });
  for (let n = 1; n <= 12; n++) {
    await draw(page, hills(...Array.from({ length: n }, (_, i) => i)));
    expect(await page.until(() => folder.puts.length === n), JSON.stringify([n, folder.puts.length, said(page), page.warned])).toBe(true);
    await all(page);
  }
  expect(rows().length).toBeLessThanOrEqual(9);
  expect(folder.worlds.get(rows()[0]!.world)!.versions).toHaveLength(12);
}, 90_000);

test("signed in, and never pressed Save: once it is told, beside the world's name", async () => {
  folder.yes = false;
  const page = await visit();
  await draw(page, hills(1));
  expect(page.f.keeping.untold()).toBe(false);
  page.f.begun = Date.now() - 10 * 60_000;
  expect(page.f.keeping.untold()).toBe(true);
  expect(page.f.keeping.tell()).toBe("Only on this device so far. Press Save, and it's in your account too.");
  expect(page.f.keeping.untold()).toBe(false);
}, 60_000);

test("shut, as it is until it has been tried: nothing goes out without a press, and nothing new is said or asked", async () => {
  writes = false;
  const page = await visit();
  await draw(page, hills(1));
  await page.until(() => false, 600);
  expect([account.signed, folder.puts]).toEqual([[], []]);
  await page.press("fg-save");
  expect(await page.until(() => /^In your account/.test(said(page).line)), JSON.stringify(said(page))).toBe(true);
  await draw(page, hills(1, 2));
  await page.until(() => false, 600);
  expect([records(), folder.puts, kept()]).toEqual([[], [], []]);
  expect(folder.asked).not.toContain("ask");
  expect(small.raw.get(mine + "by-itself")).toBeUndefined();
  expect(page.label("fg-save")).toMatch(/^Save to account/);
}, 60_000);
