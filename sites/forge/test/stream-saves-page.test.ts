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
type Studio = NonNullable<Recipe["studio"]>;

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
  if (quick) Object.assign(PACE, { record: 40, recordSmall: 60, version: 200, versionQuiet: 60_000, gather: 20, first: 60, most: 50, pause: 15 });
  await page.until(() => !/…$/.test(page.line()));
  return page;
}
/** A finished change, as the Forge takes it up (forge.ts): it is on screen, and then written down. In between it isn't ready, so nothing is saved from half of it. */
async function draw(page: Page, recipe: Recipe) {
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js"), root = await stateRoot(recipe), f = page.f as { ready: boolean }, ready = f.ready;
  f.ready = false;
  await page.draw(recipe);
  f.ready = ready;
  const beside = page.f.beside?.(recipe);
  await writeDrawing(device, page.f.prefix, root, recipeText(recipe), Date.now(), page.f.goesOnFrom?.(), beside?.entries);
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
const all = async (page: Page) => expect(await page.until(() => /^All saved/.test(said(page).line)), JSON.stringify([said(page), page.warned, page.said])).toBe(true);
// The first one reads all of the Forge: that alone takes over ten seconds on a busy computer.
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
}, 60_000);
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

test("while something newer waits, it says up to when it is saved and that the rest follows", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  Object.assign((await import("../src/stream-pace.js")).PACE, { gather: 60_000, pause: 60_000 });
  await draw(page, hills(1, 2));
  expect(said(page).line).toMatch(/^Saved to .+ · newest strokes follow$/);
  expect(said(page).presses).toEqual(["keep-this"]);
}, 60_000);

/** The pause after a stroke, as the bar looks for it (kept-bar.ts). */
const rests = (page: Page) => { page.f.begun ??= Date.now(); return page.f.keeping.untold() ? page.f.keeping.tell() as string : ""; };
test("the question comes in a pause, without a press of Save, and once; a yes sends this world up as one file", async () => {
  folder.yes = false;
  const page = await visit();
  expect(page.f.keeping.untold()).toBe(false);
  await draw(page, hills(1, 2));
  expect(rests(page)).toMatch(/^.+ is only on this device\. Let it save by itself\?$/);
  expect(rests(page)).toBe("");
  expect([said(page).presses, account.signed, folder.asked.filter((a) => a === "ask")]).toEqual([["by-itself", "not-now"], [], []]);
  await page.f.keeping.press("by-itself");
  await all(page);
  expect([folder.asked.filter((a) => a === "ask").length, folder.puts.length, versions()]).toEqual([1, 1, []]);
}, 60_000);

test("Not now: nothing goes by itself, a real Save stays, and that world isn't asked again; another one is", async () => {
  folder.yes = false;
  let page = await visit();
  await draw(page, hills(1));
  await page.f.keeping.press("save");
  expect(await page.until(() => /^In your account/.test(said(page).line)), JSON.stringify([said(page), page.warned])).toBe(true);
  await draw(page, hills(1, 2));
  expect(rests(page)).toMatch(/^The newest strokes of .+ are only on this device\. Let it save by itself\?$/);
  await page.f.keeping.press("not-now");
  expect([said(page).line, said(page).presses]).toEqual(["New changes only on this device", ["save", "by-itself"]]);
  const n = account.signed.length, name = named();
  await page.until(() => false, 800);
  expect([account.signed.length, folder.puts, folder.asked.includes("ask")]).toEqual([n, [], false]);
  await close();
  page = await visit();
  await shows(page, [1, 2], name);
  expect(rests(page)).toBe("");
  expect(page.label("fg-save")).toMatch(/^Save/);
}, 60_000);

test("a no to BitLogin's question counts for all worlds, and Save by itself asks it again", async () => {
  folder.yes = false;
  folder.says = "no";
  const page = await visit();
  await draw(page, hills(1));
  await page.f.keeping.press("by-itself");
  expect(await page.until(() => said(page).presses.join() === "save,by-itself"), JSON.stringify(said(page))).toBe(true);
  expect([rests(page), account.signed]).toEqual(["", []]);
  folder.says = "yes";
  await page.f.keeping.press("by-itself");
  await all(page);
}, 60_000);

test("a headset that can't show the question says where the yes can be given, and never opens it", async () => {
  folder.yes = false;
  folder.shows = false;
  const page = await visit();
  page.f.inXR = true;
  await draw(page, hills(1));
  expect(rests(page)).toBe("Say yes once on your phone or computer, and your worlds save by themselves here too.");
  expect([rests(page), said(page).presses, folder.asked.includes("ask")]).toEqual(["", ["save"], false]);
  // Said on the phone meanwhile: it goes on here by itself.
  folder.yes = true;
  await draw(page, hills(1, 2));
  expect(await page.until(() => said(page).line === "All saved"), JSON.stringify(said(page))).toBe(true);
}, 60_000);

test("the page is hidden before the pause is over: the newest goes at once", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const name = named();
  Object.assign((await import("../src/stream-pace.js")).PACE, { gather: 60_000, pause: 60_000 });
  await draw(page, hills(1, 2));
  await page.until(() => false, 200);
  expect(records()).toEqual([]);
  page.leaves();
  expect(await page.until(() => records().length === 1), JSON.stringify(said(page))).toBe(true);
  await shows(await elsewhere(), [1, 2], name);
}, 60_000);

test("BitLogin gives no signature: it isn't asked again until they press, and all of it is on this device meanwhile", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  account.refuse = (slot) => slot.startsWith("fg-e-");
  await draw(page, hills(1, 2));
  expect(await page.until(() => said(page).line === "Kept on this device"), JSON.stringify(said(page))).toBe(true);
  expect(said(page)).toMatchObject({ more: "Sign in to go on saving.", presses: ["go-on"] });
  // It needs them, so it speaks up, once.
  expect([rests(page), rests(page)]).toEqual(["Kept on this device. Sign in to go on saving.", ""]);
  const asks = account.asks.length;
  await draw(page, hills(1, 2, 3));
  await page.until(() => false, 800);
  expect(account.asks.length).toBe(asks);
  expect(kept().length).toBe(2);
  account.refuse = () => false;
  const name = named();
  await page.f.keeping.press("go-on");
  await all(page);
  await shows(await elsewhere(), [1, 2, 3], name);
}, 60_000);

test("the folder doesn't answer: kept on this device, and the next visit sends it without a press", async () => {
  folder.instead = (what) => (what.startsWith("put:") ? { is: "unknown" } : undefined);
  const page = await visit();
  await draw(page, hills(1, 2));
  expect(await page.until(() => said(page).line === "Kept on this device"), JSON.stringify([said(page), page.warned])).toBe(true);
  expect(said(page).more).toBe("Your account can't be reached just now. Keep building, it saves by itself.");
  expect([folder.puts.length, page.warned]).toEqual([0, []]);
  const name = named();
  await close();
  folder.instead = () => undefined;
  const next = await visit();
  expect(await next.until(() => folder.puts.length === 1, 20_000), next.line()).toBe(true);
  await shows(await elsewhere(), [1, 2], name);
}, 90_000);

test("closed while its file was on its way: the next visit sends it, and then says that all of it is saved", async () => {
  // Opened before the file has arrived there, and after it.
  for (const first of [true, false]) {
    small.raw.clear(); large.raw.clear(); account.reset(); folder.reset(); folder.yes = true;
    folder.instead = (what) => (what.startsWith("put:") ? { is: "unknown" } : undefined);
    const page = await visit();
    await draw(page, hills(1));
    await draw(page, hills(1, 2));
    expect(await page.until(() => said(page).line === "Kept on this device"), JSON.stringify([said(page), page.warned])).toBe(true);
    const name = named();
    await close();
    if (!first) folder.instead = () => undefined;
    const next = await visit();
    if (!first) expect(await next.until(() => folder.puts.length === 1, 20_000), next.line()).toBe(true);
    await shows(next, [1, 2], name);
    folder.instead = () => undefined;
    if (first) next.online();
    expect(await next.until(() => folder.puts.length === 1, 20_000), next.line()).toBe(true);
    expect(await next.until(() => /^All saved/.test(said(next).line), 20_000), JSON.stringify([first, said(next), Object.fromEntries([...small.raw].filter(([k]) => String(k).endsWith("by-itself")))])).toBe(true);
    expect(folder.puts.length).toBe(1);
    await close();
  }
}, 120_000);

test("the day's files are used up: it says when it goes on", async () => {
  folder.instead = (what) => (what.startsWith("put:") ? { is: "refused", why: "too-many-today", after: 7200 } : undefined);
  const page = await visit();
  await draw(page, hills(1));
  expect(await page.until(() => said(page).line === "Kept on this device"), JSON.stringify(said(page))).toBe(true);
  expect(said(page).more).toMatch(/^Keep building\. Saving goes on at .+, or when you next open the Forge\.$/);
  const n = folder.asked.filter((a) => a.startsWith("put:")).length;
  await page.until(() => false, 800);
  expect(folder.asked.filter((a) => a.startsWith("put:")).length).toBe(n);
}, 60_000);

test("today's automatic saves are used up: said once by itself, with the time, and a press still saves", async () => {
  const page = await visit(), { PACE } = await import("../src/stream-pace.js");
  await draw(page, hills(1));
  await all(page);
  // Neither a record nor a file goes by itself any more today.
  Object.assign(PACE, { daily: 0, dailySmall: 0 });
  folder.today = { used: 179, of: 180 };
  await page.f.keeping.press("save");
  await draw(page, hills(1, 2));
  expect(await page.until(() => /^Today's automatic saves are used up/.test(said(page).more)), JSON.stringify([said(page), folder.today])).toBe(true);
  expect(said(page)).toMatchObject({ line: "Kept on this device", presses: ["save"] });
  expect(rests(page)).toMatch(/^Kept on this device\. Today's automatic saves are used up\. They go on at .+\. Save still works\.$/);
  expect(rests(page)).toBe("");
  const n = folder.puts.length;
  await page.f.keeping.press("save");
  expect(await page.until(() => folder.puts.length > n), JSON.stringify(said(page))).toBe(true);
}, 60_000);
test("storage full: it says so, with the press that helps, and in a headset with words alone", async () => {
  folder.instead = (what) => (what.startsWith("put:") ? { is: "refused", why: "full", room: { used: 5e6, of: 5e6 } } : undefined);
  const page = await visit();
  await draw(page, hills(1));
  expect(await page.until(() => said(page).line === "Kept on this device"), JSON.stringify(said(page))).toBe(true);
  expect([said(page).more.startsWith("Your storage is full, so other devices"), said(page).presses]).toEqual([true, ["make-room", "save"]]);
  page.f.inXR = true;
  expect(said(page).presses).toEqual(["save"]);
  expect(text(mine + "last")).toBe(await stateRoot(hills(1)));
}, 60_000);

test("closed halfway, with strokes that went nowhere yet: they open here at once, and go up by themselves", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const name = named();
  Object.assign((await import("../src/stream-pace.js")).PACE, { gather: 60_000, pause: 60_000 });
  await draw(page, hills(1, 2));
  await draw(page, hills(1, 2, 3));
  expect(records()).toEqual([]);
  await close();
  const next = await visit();
  await shows(next, [1, 2, 3], name);
  // As a record or as a version, whichever is due first.
  await all(next);
  expect(records().length + folder.puts.length).toBeGreaterThan(1);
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
  // It is said once it stands, and can be taken back.
  await page.until(() => said(page).presses.includes("undo-joined"));
  expect([said(page).line, said(page).presses]).toEqual(["Put together from both devices", ["undo-joined"]]);
  page.f.exchange = async (r: Recipe) => { await draw(page, r); return true; };
  await page.f.keeping.press("undo-joined");
  await shows(page, [1, 2]);
  const both = rows().find((r) => r.count === 3)!;
  expect(both).toBeTruthy();
  await draw(page, hills(1, 2, 7));
  await all(page);
  await shows(await elsewhere(), [1, 2, 7], name);
}, 60_000);

/** Another device of theirs saves the open world with a stroke of its own. */
async function theirsToo() {
  const name = named(), { world } = rows()[0]!, { Files } = await import("../src/stream-own.js"), { Lasting } = await import("../src/stream-state.js"), { stampOf } = await import("../src/lasting-table.js"), { writeVersion } = await import("../src/stream-parts.js");
  const its = new Files(() => folder.own), was = await its.open((await its.newest(world))!), names = await Lasting.open(was.recipe, was.made, { name: "Ada", kind: "person" }, true), theirs = hills(1, 7), edit = names.change(theirs, await stampOf(was.recipe, was.made))!;
  await folder.put(world, name, await writeVersion(theirs, names.table(theirs), [edit], undefined, { info: { name, date: Date.now(), thumb: rows()[0]!.thumb, parent: rows()[0]!.root } }));
}
/** In a headset, with a stroke from here, and theirs waiting for a press. */
async function waits() {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  await theirsToo();
  page.f.inXR = true;
  await draw(page, hills(1, 2));
  await page.f.keeping.press("save");
  expect(await page.until(() => said(page).presses[0] === "show-newer"), JSON.stringify([said(page), page.said])).toBe(true);
  return page;
}
test("in a headset the other device's strokes wait for a press, also after drawing on, and then both are there", async () => {
  const page = await waits();
  expect(said(page)).toMatchObject({ line: "Newer strokes from your other device are here", presses: ["show-newer", "later"] });
  // Nothing opens under them, and they build on.
  await draw(page, hills(1, 2, 3));
  await page.until(() => false, 1500);
  expect([spots(page.f.recipe()), said(page).presses[0]]).toEqual([[1, 2, 3], "show-newer"]);
  expect(page.said.filter((w) => w.startsWith("Newer strokes")).length).toBe(1);
  expect(page.said.join()).not.toContain("Open it again");
  await page.f.keeping.press("show-newer");
  await shows(page, [1, 2, 3, 7]);
  expect(await page.until(() => said(page).line === "Put together from both devices"), JSON.stringify(said(page))).toBe(true);
}, 60_000);

/** Another device of theirs puts a lamp there: a record beside the version, as it saves by itself. Nothing of it is on this device. */
const theirLamp = (x: number) => theirs((s) => ({ ...s, lights: [...s.lights, { x, y: 6000, z: 0, color: 0xffffff, power: 40, range: 5000 } as unknown as Studio["lights"][number]] }));
/** `first`: it comes before all that was done since the version. */
async function theirs(does: (s: Studio) => Studio, first = false) {
  const { world } = rows()[0]!, { Files } = await import("../src/stream-own.js"), { Lasting } = await import("../src/stream-state.js"), { packEdits, readEdits } = await import("../src/stream-edits.js"), { studio } = await import("../src/voxel/studio.js");
  const its = new Files(() => folder.own), was = await its.open((await its.newest(world))!), names = await Lasting.open(was.recipe, was.made, { name: "Ada", kind: "person" }, true);
  const made = names.change(normalize({ ...was.recipe, studio: does(was.recipe.studio ?? studio()) }), names.on)!, edit = first ? { ...made, t: 0 } : made, slot = "fg-e-" + world, had = account.read(slot);
  account.write(slot, await packEdits(names.on, [...(had ? (await readEdits(had)).edits : []), edit]));
}
const lamps = (page: Page) => ((page.f.recipe() as Recipe).studio?.lights ?? []).map((l) => l.x);
test("both make the last effect there is room for: whose found none is told so, once", async () => {
  const { original } = await import("../src/catalog.js"), { empty: look } = await import("../src/effect-editor.js"), { studio } = await import("../src/voxel/studio.js");
  const many = (last?: string) => [...Array.from({ length: 23 }, (_, i) => "E" + i), ...(last ? [last] : [])].map((name, i) => ({ ...look, id: i + 1, name })), painted = (s: Studio, last?: string) => ({ ...s, paint: { ...original, effects: { own: many(last) } } }) as Studio;
  const page = await visit(), about = () => page.said.filter((s) => /no room/.test(s));
  await draw(page, normalize({ ...hills(1), studio: painted(studio()) }));
  await all(page);
  let landed = 0;
  page.f.takeIn = async (next: Recipe, swap: () => unknown) => { if (!swap()) return "The world changed meanwhile."; await draw(page, next); landed++; };
  await theirs((s) => painted(s, "Theirs"), true);
  await draw(page, normalize({ ...hills(1), studio: painted(studio(), "Embers") }));
  expect(await page.until(() => landed === 1), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  expect(page.f.recipe().studio.paint.effects.own.map((e: { name: string }) => e.name).slice(22)).toEqual(["E22", "Theirs"]);
  expect(await page.until(() => about().length > 0)).toBe(true);
  expect(about()).toEqual(['A world holds 24 effects of its own, and your other device had made one, too. There was no room for "Embers": where you placed it, the ready-made one nearest to it plays.']);
  await all(page);
  await theirLamp(3000);
  await draw(page, normalize({ ...page.f.recipe(), edits: hills(1, 2).edits }));
  expect(await page.until(() => landed === 2), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  expect(about()).toHaveLength(1);
}, 60_000);

test("what another device placed lands in the open world: nothing opens again, nothing waits for a press, and it isn't sent back", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const name = named();
  page.f.inXR = true;
  const opened = vi.spyOn(page.f, "load");
  let landed = 0, refuse = false;
  // The Forge's own part (arrive.test.ts): it stands, and is written like any drawing.
  page.f.takeIn = async (next: Recipe, swap: () => unknown) => {
    if (refuse) return "The person is in the middle of a change.";
    if (!swap()) return "The world changed meanwhile.";
    await draw(page, next);
    landed++;
  };
  await theirLamp(3000);
  await draw(page, hills(1, 2));
  expect(await page.until(() => landed === 1), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  await all(page);
  expect([lamps(page), spots(page.f.recipe()), opened.mock.calls.length, said(page).presses.includes("show-newer")]).toEqual([[3000], [1, 2], 0, false]);
  // The line says whose it is, and one press takes it back.
  await page.until(() => said(page).presses.includes("take-back"));
  expect(said(page)).toMatchObject({ since: "New from your other device", called: { "take-back": "Take back what your other device did" } });
  expect(said(page).presses).toContain("take-back");
  expect(said(page).more).toContain("Take back 1 change by your other device.");
  // It came from there: this device has nothing of its own to send for it.
  const sent = records().length + versions().length + folder.puts.length;
  await page.until(() => false, 600);
  expect(records().length + versions().length + folder.puts.length).toBe(sent);
  // It can't come in now: then it waits for the press, as before.
  refuse = true;
  await theirLamp(5000);
  await draw(page, normalize({ ...page.f.recipe(), edits: hills(1, 2, 3).edits }));
  expect(await page.until(() => said(page).presses[0] === "show-newer"), JSON.stringify([said(page), page.said])).toBe(true);
  expect(lamps(page)).toEqual([3000]);
  page.f.inXR = false;
  const other = await elsewhere();
  await other.openWorld(name);
  expect(await other.until(() => lamps(other).length === 2), JSON.stringify([lamps(other), other.said])).toBe(true);
  expect(spots(other.f.recipe())).toEqual([1, 2, 3]);
}, 60_000);

test("one press takes back what another device did: gone everywhere, and not offered in a game or once it is gone", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  const name = named();
  page.f.inXR = true;
  const opened = vi.spyOn(page.f, "load");
  let landed = 0, refuse = false;
  // The Forge's own part (arrive.test.ts): it stands, and is written like any drawing.
  page.f.takeIn = async (next: Recipe, swap: () => unknown) => {
    if (refuse) return "The person is in the middle of a change.";
    if (!swap()) return "The world changed meanwhile.";
    await draw(page, next);
    landed++;
  };
  await theirLamp(3000);
  await draw(page, hills(1, 2));
  expect(await page.until(() => landed === 1), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  await all(page);
  expect([lamps(page), spots(page.f.recipe()), opened.mock.calls.length, said(page).presses.includes("show-newer")]).toEqual([[3000], [1, 2], 0, false]);
  // The line says whose it is, and one press takes it back.
  await page.until(() => said(page).presses.includes("take-back"));
  expect(said(page)).toMatchObject({ since: "New from your other device", called: { "take-back": "Take back what your other device did" } });
  expect(said(page).presses).toContain("take-back");
  expect(said(page).more).toContain("Take back 1 change by your other device.");
  page.f.playing = true;
  expect(said(page).presses).not.toContain("take-back");
  page.f.playing = false;
  page.f.putBack = (studio: object) => draw(page, normalize({ ...page.f.recipe(), studio } as never));
  page.f.keeping.press("take-back");
  expect(await page.until(() => lamps(page).length === 0), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  await page.until(() => page.said.some((w: string) => w.startsWith("Taken back")));
  expect(page.said).toContain("Taken back what your other device did. Undo brings it back.");
  expect([said(page).presses.filter((p) => p === "take-back" || p === "older"), said(page).since]).toEqual([[], undefined]);
  await all(page);
  const other = await elsewhere();
  await other.openWorld(name);
  expect(await other.until(() => spots(other.f.recipe()).length === 2), JSON.stringify(other.said)).toBe(true);
  expect(lamps(other)).toEqual([]);
}, 60_000);

test("saved as a version with the world open: the earlier versions take the place of taking it back, at once and in the same world", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  page.f.inXR = true;
  page.f.takeIn = async (next: Recipe, swap: () => unknown) => { if (!swap()) return "The world changed meanwhile."; await draw(page, next); };
  // A computer so slow that only one piece fits between two pictures: the answer comes all the same.
  let slow = 0;
  const now = performance.now.bind(performance), clock = vi.spyOn(performance, "now").mockImplementation(() => now() + (slow += 50));
  await theirLamp(3000);
  await draw(page, hills(1, 2));
  expect(await page.until(() => lamps(page).length === 1), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  expect(await page.until(() => said(page).presses.includes("take-back")), JSON.stringify([said(page), page.said])).toBe(true);
  clock.mockRestore();
  const world = page.f.world(), before = rows().length;
  await page.f.keeping.press("save");
  expect(await page.until(() => rows().length > before), JSON.stringify([said(page), page.said])).toBe(true);
  expect(page.f.world()).toBe(world);
  expect(await page.until(() => said(page).presses.includes("older"), 3000), JSON.stringify([said(page), page.said])).toBe(true);
  expect(said(page).presses).not.toContain("take-back");
  expect(said(page).more).toContain("What your other device did is part of a saved version now. Earlier versions have the world as it was.");
}, 60_000);

test("a version is made before the device wrote down what an agent just built: it is the agent's in it", async () => {
  const page = await visit(), f = page.f;
  await draw(page, hills(1));
  await all(page);
  const { studio } = await import("../src/voxel/studio.js"), { Library } = await import("../src/library.js"), { device } = await import("../src/device.js"), { Lasting } = await import("../src/stream-state.js");
  const built = normalize({ ...f.recipe(), studio: { ...studio(), lights: [{ x: 3000, y: 6000, z: 0, color: 0xffffff, power: 40, range: 5000 }] } } as never), beside = f.beside;
  await page.draw(built);
  // Forge.tellBuilt: what stands already, told once.
  let told = 0;
  f.tellBuilt = () => { if (!told++) beside(built, { name: "Claude", kind: "agent" }); };
  await f.keeping.press("save");
  expect(await page.until(() => rows()[0]?.root === page.root()), JSON.stringify([said(page), page.said])).toBe(true);
  const { recipe, made } = (await new Library(device, pubkey).get(rows()[0]!))!, l = await Lasting.open(recipe, made, { name: "Ada", kind: "person" });
  expect(l.names.authors.get(l.names.of(recipe.studio!.lights[0]!)!.split("-")[0]!)).toEqual({ name: "Claude", kind: "agent" });
}, 60_000);

test("ground another device changed under somebody in a headset: it counts at once, and one line with one press says that it waits there", async () => {
  const page = await visit(), f = page.f;
  await draw(page, hills(1));
  await all(page);
  f.inXR = true;
  const opened = vi.spyOn(f, "load"), name = named();
  // The Forge's own part (ground-arrives.test.ts): all of it is the open world, and a spot of it isn't on screen.
  let landed = 0, shown: Recipe = f.recipe(), pressed = 0;
  f.recipe = () => shown;
  f.takeIn = async (next: Recipe, swap: () => unknown) => {
    if (!swap()) return "The world changed meanwhile.";
    await draw(page, next);
    landed++;
    f.groundWaits = "Your other device changed the ground here";
  };
  f.show = async () => { pressed++; shown = f.world(); f.groundWaits = undefined; };
  await theirLamp(3000);
  await draw(page, hills(1, 2));
  expect(await page.until(() => landed === 1), JSON.stringify([landed, page.warned, said(page), page.said])).toBe(true);
  expect([lamps(page), said(page).line, said(page).presses]).toEqual([[], "Your other device changed the ground here", ["show-ground"]]);
  // A save has it in it, though it isn't on screen. (`all` reads the line this one stands in.)
  const line = f.groundWaits;
  f.groundWaits = undefined;
  await all(page);
  f.groundWaits = line;
  const other = await elsewhere();
  await other.openWorld(name);
  expect(await other.until(() => lamps(other).length === 1 && spots(other.f.recipe()).length === 2), JSON.stringify([lamps(other), other.said])).toBe(true);
  await page.f.keeping.press("show-ground");
  expect([pressed, lamps(page), said(page).presses.includes("show-ground"), opened.mock.calls.length]).toEqual([1, [3000], false, 0]);
}, 60_000);

test("Show them now: a slow opening offers nothing twice, a failed one offers it again, and who walks is told when", async () => {
  const page = await waits(), load = page.f.load, offers: string[] = [];
  // It can't be opened: the offer comes back, and nothing here has changed.
  page.f.load = async () => { throw Error("No room for it."); };
  await page.f.keeping.press("show-newer");
  expect(said(page)).toMatchObject({ line: "Opening the newer strokes", presses: [] });
  expect(await page.until(() => said(page).presses[0] === "show-newer"), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  expect(spots(page.f.recipe())).toEqual([1, 2]);
  // They walk: it stays put until they are back.
  page.f.load = async (...a: unknown[]) => { await new Promise((r) => setTimeout(r, 300)); return load(...a); };
  page.f.playing = true;
  await page.f.keeping.press("show-newer");
  expect(said(page)).toMatchObject({ more: "They open when you are back in the editor.", presses: [] });
  await page.until(() => false, 1500);
  expect(spots(page.f.recipe())).toEqual([1, 2]);
  page.f.playing = false;
  await page.until(() => (offers.push(...said(page).presses), said(page).line === "Put together from both devices"));
  expect([said(page).line, offers.includes("show-newer"), spots(page.f.recipe())]).toEqual(["Put together from both devices", false, [1, 2, 7]]);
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

test("Name this version gives it a name in their files", async () => {
  const page = await visit();
  await draw(page, hills(1));
  await all(page);
  expect(page.label("fg-save")).toBe("Name this version");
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

test("a stroke waits until they step aside: the rest is saved all the same, and with the tab closed the next visit has the stroke", async () => {
  const page = await visit(), f = page.f as { ready: boolean; unfinished?: boolean; waitsAside?: boolean };
  // Forge.waitsAside: a change isn't over yet, and what is there may be saved without it.
  Object.assign(f, { ready: false, unfinished: true, waitsAside: true });
  await draw(page, hills(1));
  await all(page);
  await draw(page, hills(1, 2));
  expect(await page.until(() => records().length > 0)).toBe(true);
  await all(page);
  const name = named();
  // Forge.keepAlso: the drawing with the stroke that waits, as the one that is open.
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js"), waits = hills(1, 2, 3);
  await writeDrawing(device, page.f.prefix, await stateRoot(waits), recipeText(waits), Date.now(), page.f.goesOnFrom?.());
  await close();
  const next = await visit();
  expect(await next.until(() => next.label("fg-tile-0") === name + " · New changes only on this device"), next.label("fg-tile-0")).toBe(true);
  await shows(next, [1, 2, 3], name);
  await all(next);
  await shows(await elsewhere(), [1, 2, 3], name);
}, 60_000);

test("shut, as it is until it has been tried: nothing goes out without a press, and nothing new is said or asked", async () => {
  writes = false;
  const page = await visit();
  await draw(page, hills(1));
  expect(rests(page)).toBe("");
  page.leaves();
  await page.until(() => false, 600);
  expect([account.signed, folder.puts, said(page).presses]).toEqual([[], [], ["save"]]);
  await page.press("fg-save");
  expect(await page.until(() => /^In your account/.test(said(page).line)), JSON.stringify(said(page))).toBe(true);
  await draw(page, hills(1, 2));
  await page.until(() => false, 600);
  expect([records(), folder.puts, kept()]).toEqual([[], [], []]);
  expect(folder.asked).not.toContain("ask");
  expect(small.raw.get(mine + "by-itself")).toBeUndefined();
  expect(page.label("fg-save")).toMatch(/^Save to account/);
}, 60_000);
