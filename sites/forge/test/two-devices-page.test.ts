// My Worlds while another device of the same account saves, names and deletes.
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer, slotOf } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { id, living, thumbnail } = await import("../src/library.js");
const prefix = "forge:user:" + pubkey + ":", empty = newRecipe(1), list = "forge-library-v1";
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
let date = 0;
const world = async (n: number, of = id(), parent: string | null = null, name = "Harbor") => { const recipe = strokes(n); return { recipe, info: { world: of, root: await stateRoot(recipe), name, seed: recipe.seed, parent, count: n, date: (date += 1000), thumb: thumbnail([]) } }; };
type World = Awaited<ReturnType<typeof world>>;
/** Another device of the account: it has nothing but what the account shows it. */
const other = async () => { const { Cloud } = await import("../src/cloud.js"), c = new Cloud(signer as any); c.waits = [0, 1, 1, 1]; return c; };
const save = async (w: World) => { const c = await other(); return c.save(w as any, await c.index()); };
const now = async () => { const c = await other(), rows = await c.index(); return living(rows, c.marks).map((r) => r.count).sort(); };
const undone = "Harbor was changed on another device while it was being deleted, so it's still here.";

// The page of the test before lets go of the account first: it would still compare its list with this one's.
beforeEach(async () => { await open(empty, true); signer.guest = false; small.raw.clear(); large.raw.clear(); account.reset(); date = Date.now() - 900_000; vi.spyOn(console, "warn").mockImplementation(() => {}); });
/** The page has Harbor in its list, and the person has pressed "Delete world…". */
async function asked(first: World) {
  await save(first);
  const page = await open(empty);
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.press("fg-tile-0");
  await page.press("fg-delete");
  expect(page.label("fg-delete-ask")).toMatch(/^Delete Harbor\?/);
  return page;
}

test("saved on another device since the question: nothing is deleted, and it is asked again", async () => {
  const first = await world(1), page = await asked(first);
  await save(await world(2, first.info.world, first.info.root));
  const writes = account.signed.length;
  await page.press("fg-delete-yes");
  expect(page.label("fg-delete-ask")).toBe("Harbor was changed on another device since you asked. Delete it anyway?");
  expect([account.signed.length, await now()]).toEqual([writes, [1, 2]]);
  await page.press("fg-delete-yes");
  expect(await now()).toEqual([]);
  expect(page.said.at(-1)).toMatch(/^Deleted Harbor/);
}, 30_000);

for (const then of ["delete", "keep"] as const) test("a save crosses the deletion: it says so, and " + then + " is one press", async () => {
  const first = await world(1), page = await asked(first), second = await world(2, first.info.world, first.info.root), keep = signer.save;
  // The other device's list goes out while this one's waits for its signature.
  let once = false;
  signer.save = async (slot: string, data: string) => {
    const e = await keep(slot, data);
    if (slot === list && !once) { once = true; signer.save = keep; const c = await other(); await c.save(second as any, [], [first.info.root]).catch(() => {}); }
    return e;
  };
  await page.press("fg-delete-yes");
  signer.save = keep;
  expect(once).toBe(true);
  expect(await now()).toEqual([1, 2]);
  expect(page.label("fg-undone-line")).toBe(undone);
  expect(page.said).toContain(undone);
  const rows = page.all();
  expect(rows.slice(rows.indexOf(undone), rows.indexOf(undone) + 3)).toEqual([undone, "Keep it", "Delete it"]);
  await page.press("fg-undone-" + then);
  expect(await now()).toEqual(then === "keep" ? [1, 2] : []);
  expect(page.label("fg-undone-line")).toBe("");
}, 30_000);

test("BitRelay and the others don't answer: nothing was deleted, and it says so", async () => {
  const page = await asked(await world(1)), writes = account.signed.length;
  account.silent = () => true;
  await page.press("fg-delete-yes");
  expect(page.warned.at(-1)).toBe("BitRelay can't be reached. Nothing was deleted. Try again later.");
  account.silent = () => false;
  expect([account.signed.length, await now()]).toEqual([writes, [1]]);
}, 40_000);

test("a save over a world deleted elsewhere brings it back with its older versions, and says so", async () => {
  const first = await world(1), second = await world(2, first.info.world, first.info.root);
  await save(first);
  await save(second);
  const page = await open(empty);
  await page.openWorld("Harbor");
  const c = await other();
  await c.remove(first.info.world, await c.index());
  expect(await now()).toEqual([]);
  await page.draw(strokes(3));
  await page.press("fg-save");
  expect(await page.until(() => page.said.some((s) => /brought it back/.test(s)))).toBe(true);
  const line = "You deleted Harbor on another device. This save brought it back, with 2 earlier versions.";
  expect(page.said).toContain(line);
  expect(await now()).toEqual([1, 2, 3]);
  expect(page.all()).toEqual(expect.arrayContaining([line, "Delete it again", "Keep it"]));
  await page.press("fg-undone-delete");
  expect([await now(), page.label("fg-undone-line")]).toEqual([[], ""]);
}, 40_000);

test("the same, when this page already knows of the deletion, and that device's clock is an hour ahead", async () => {
  const first = await world(1);
  await save(first);
  const page = await open(empty);
  await page.openWorld("Harbor");
  const c = await other(), real = Date.now;
  const rows = await c.index();
  Date.now = () => real() + 3600_000;
  try { await c.remove(first.info.world, rows); } finally { Date.now = real; }
  await page.press("fg-refresh");
  await page.draw(strokes(3));
  await page.press("fg-save");
  expect(await page.until(() => account.read("fg-h-" + first.info.world)?.includes(page.root()))).toBe(true);
  await page.until(() => !small.raw.get(prefix + "sending") || small.raw.get(prefix + "sending") === "[]");
  expect(await now()).toEqual([1, 3]);
}, 40_000);

test("a version saved here and written over by another device's list is back after the page opens again, without a word", async () => {
  const first = await world(1);
  await save(first);
  let page = await open(empty);
  await page.openWorld("Harbor");
  const old = account.read(list)!;
  await page.draw(strokes(3));
  await page.press("fg-save");
  // Through, tidied up and noted.
  expect(await page.until(() => small.raw.get(prefix + "saved-here")?.includes(first.info.world) && page.said.some((s) => /^Saved( to|\.)/.test(s)))).toBe(true);
  account.write(list, old);
  expect(await now()).toEqual([1]);
  page = await open(empty);
  expect(await page.until(() => account.read(list) !== old)).toBe(true);
  expect(await now()).toEqual([1, 3]);
  expect([page.warned, page.said.join(" ")]).toEqual([[], expect.not.stringMatching(/back|deleted|another device/)]);
  expect([...small.raw.keys()].filter((k) => k.endsWith("saved-here"))).toEqual([prefix + "saved-here"]);
}, 40_000);

/** The browser's own locks, as far as the Forge asks for them: one at a time, the others in line. `began`: somebody has one. */
function locks(began: () => void) {
  let line: Promise<unknown> = Promise.resolve(), waiting = 0;
  return { request(_name: string, how: { ifAvailable?: boolean; signal?: AbortSignal }, work: (lock: unknown) => Promise<unknown>) {
    if (how.ifAvailable && waiting) return work(null);
    waiting++;
    const mine = line.then(() => { how.signal?.throwIfAborted(); began(); return work({}); }).finally(() => { waiting--; });
    line = mine.catch(() => {});
    return mine;
  } };
}
test("Save pressed while the account is being compared goes first, and the comparison is made up for later", async () => {
  const first = await world(1);
  await save(first);
  let page = await open(empty);
  await page.openWorld("Harbor");
  const old = account.read(list)!;
  await page.draw(strokes(3));
  await page.press("fg-save");
  expect(await page.until(() => small.raw.get(prefix + "saved-here")?.includes(first.info.world) && page.said.some((s) => /^Saved( to|\.)/.test(s)))).toBe(true);
  account.write(list, old);
  // From here on the relays take their time, as soon as the page compares.
  let go = () => {}, began = false;
  vi.stubGlobal("navigator", { locks: locks(() => { if (!began) { began = true; account.answer = new Promise<void>((r) => (go = r)); } }) });
  try {
    page = await open(empty);
    expect(await page.until(() => began)).toBe(true);
    await page.draw(strokes(4));
    const writes = account.signed.length;
    void page.press("fg-as", "Dunes");
    await page.until(() => false, 1500);
    expect(account.signed.length).toBe(writes);
    account.answer = undefined;
    go();
    const at = Date.now();
    expect(await page.until(() => account.signed.length > writes, 5000)).toBe(true);
    expect(Date.now() - at).toBeLessThan(1000);
    // The new version, and not what the comparison would have written.
    expect(account.signed[writes]).toMatch(/^fg-v-/);
    expect(await page.until(() => page.said.some((s) => /^Saved( to|\.)/.test(s)))).toBe(true);
    // And what the comparison had found missing is back after it.
    let there: number[] = [];
    for (let n = 0; n < 40 && there.length < 3; n++) { there = await now(); await page.until(() => false, 100); }
    expect(there).toEqual([1, 3, 4]);
  } finally {
    go();
    account.answer = undefined;
    vi.stubGlobal("navigator", {});
  }
}, 60_000);

test("somebody else signs in while a pressed save stands in line: theirs doesn't wait for it, and doesn't count as pressed", async () => {
  const theirs = "b".repeat(64), at = "forge:user:" + theirs + ":", w = await world(2), asked: [string, boolean][] = [];
  small.raw.set(at + w.info.root, recipeText(w.recipe));
  small.raw.set(at + "library", JSON.stringify({ format: "forge-library/1", rows: [w.info] }));
  small.raw.set(at + "sending", JSON.stringify([{ info: w.info, over: [], ids: [] }]));
  // The first account's line doesn't move: another page saves there.
  const never = new Promise<never>(() => {});
  let busy = false;
  vi.stubGlobal("navigator", { locks: { request: (name: string, how: { ifAvailable?: boolean }, work: (lock: unknown) => Promise<unknown>) => {
    asked.push([name.slice(-64), !!how.ifAvailable]);
    return name.endsWith(pubkey) && busy ? (how.ifAvailable ? work(null) : never) : work({});
  } } });
  try {
    const page = await open(empty);
    expect(await page.until(() => /in your account/.test(page.line()) && asked.length)).toBe(true);
    busy = true;
    await page.draw(strokes(3));
    void page.press("fg-as", "Harbor");
    expect(await page.until(() => asked.some(([of, once]) => of === pubkey && !once))).toBe(true);
    // Something of nobody's is on screen by now: then the page stays as it is when the account changes, and doesn't begin anew.
    await page.f.load(empty, "forge:");
    signer.pubkey = theirs;
    page.signIn();
    const tries = () => asked.filter(([of]) => of === theirs);
    asked.length = account.asks.length = 0;
    // Its list is read, and then its save goes by itself.
    expect(await page.until(() => account.asks.length, 12_000), JSON.stringify([asked, page.line(), page.warned])).toBe(true);
    expect(account.asks[0]).toMatch(/^fg-v-/);
    expect(tries().every(([, once]) => once)).toBe(true);
  } finally {
    vi.stubGlobal("navigator", {});
  }
}, 40_000);

/** A tablet that was put away with a save of Harbor still waiting. Since then Harbor was deleted on another device. */
async function tablet(known = false) {
  const first = await world(1), second = await world(2, first.info.world, first.info.root);
  await save(first);
  small.raw.set(prefix + second.info.root, recipeText(second.recipe));
  small.raw.set(prefix + "library", JSON.stringify({ format: "forge-library/1", rows: [second.info] }));
  small.raw.set(prefix + "sending", JSON.stringify([{ info: second.info, over: [], ids: [] }]));
  const c = await other();
  await c.remove(first.info.world, await c.index());
  expect(await now()).toEqual([]);
  if (known) small.raw.set(prefix + "library", JSON.stringify({ format: "forge-library/1", rows: [second.info], marks: c.marks }));
  return { first, second };
}
for (const known of [false, true]) test("a save that waited since before the deletion never undoes it by itself" + (known ? ", also when this device knows of it" : ""), async () => {
  const { second } = await tablet(known), page = await open(empty);
  await page.until(() => !small.raw.get(prefix + "sending") || small.raw.get(prefix + "sending") === "[]", 12_000);
  expect(await now()).toEqual([]);
  expect(small.raw.has(prefix + second.info.root)).toBe(true);
  await page.until(() => page.label("fg-since-line"), 3000);
  expect(page.label("fg-since-line")).toBe("Harbor was deleted on another device. Bring it back?");
}, 40_000);

/** The page stays open: Harbor was read, a save of it found no relay that took it, and then it was deleted elsewhere. */
async function stayedOpen(press = strokes(3)) {
  const first = await world(1);
  await save(first);
  const page = await open(empty);
  await page.openWorld("Harbor");
  account.says = () => "timeout";
  await page.draw(press);
  await page.press("fg-save");
  await page.until(() => /tries again|goes on by itself|Goes on/.test(page.line()), 15_000);
  account.says = () => "ok";
  const c = await other();
  await c.remove(first.info.world, await c.index());
  expect(await now()).toEqual([]);
  return { page, first };
}
test("the same on a page that stayed open and never heard of the deletion", async () => {
  const { page } = await stayedOpen(), root = page.root();
  page.online();
  await page.until(() => small.raw.get(prefix + "sending") === undefined || small.raw.get(prefix + "sending") === "[]", 12_000);
  expect(await now()).toEqual([]);
  expect(small.raw.has(prefix + root)).toBe(true);
  await page.until(() => page.label("fg-since-line"), 3000);
  expect(page.label("fg-since-line")).toBe("Harbor was deleted on another device. Bring it back?");
}, 40_000);

const question = "Harbor was deleted on another device. Bring it back?";
for (const what of ["when Claude is done", "on the way back to before Claude"]) test("a version kept by itself " + what + " never brings back what was deleted meanwhile, without asking", async () => {
  const first = await world(1);
  await save(first);
  const page = await open(empty);
  await page.openWorld("Harbor");
  page.f.exchange = async (r: any) => { await page.draw(r); return true; };
  await page.f.keepAside("Claude");
  const c = await other();
  await c.remove(first.info.world, await c.index());
  await page.draw(strokes(3));
  const root = page.root();
  if (what.startsWith("when")) await page.f.keepAfter(); else expect(await page.f.goBack()).toBe(true);
  expect(await page.until(() => page.label("fg-since-line") === question, 15_000)).toBe(true);
  expect(await now()).toEqual([]);
  // A row beside Claude that says "Save" or "Try again" isn't the answer to that.
  page.f.saveNow();
  expect(page.said.at(-1)).toBe(question + " My Worlds has both answers.");
  await page.until(() => false, 500);
  expect([page.label("fg-since-line"), await now()]).toEqual([question, []]);
  // What was built is on the device all the same, and one press brings it back.
  expect(small.raw.has(prefix + root)).toBe(true);
  await page.press("fg-since-back");
  expect(await page.until(() => page.said.some((s) => /brought it back/.test(s)), 15_000)).toBe(true);
  expect(await now()).toEqual([1, 3]);
}, 60_000);
for (const then of ["back", "leave"] as const) test("asked about it, also on the next visit, and " + (then === "back" ? "Bring it back does" : "Leave it deleted stays"), async () => {
  const { page: old } = await stayedOpen();
  old.online();
  expect(await old.until(() => old.label("fg-since-line") === question)).toBe(true);
  expect(old.said.filter((s) => s === question)).toHaveLength(1);
  // Once on the panel, and its answer is the bright button.
  expect([old.line(), old.bright()[0], old.bright().filter((b) => b.startsWith("Save"))]).toEqual(["", "Bring it back", []]);
  // This very world is on screen: the two answers are all there is, and one of them says what becomes of it.
  expect(old.all().filter((s) => /^Save to account/.test(s))).toEqual([]);
  expect(old.detail("fg-since-leave")).toBe("What's on screen stays, as a new world.");
  const page = await open(empty);
  expect(await page.until(() => page.label("fg-since-line") === question)).toBe(true);
  expect(page.all()).toEqual(expect.arrayContaining([question, "Bring it back", "Leave it deleted"]));
  await page.press("fg-since-" + then);
  // The same hand once more: nothing that stands there now counts.
  for (const id of ["fg-since-back", "fg-since-leave", "fg-undone-keep", "fg-undone-delete"]) void page.again(id);
  expect(page.label("fg-since-line")).toBe("");
  if (then === "back") {
    expect(await page.until(() => page.said.some((s) => /brought it back/.test(s)))).toBe(true);
    expect([page.label("fg-undone-line"), page.line()]).toEqual([expect.stringMatching(/brought it back/), ""]);
    expect(await now()).toEqual([1, 3]);
  } else {
    await page.until(() => false, 5000);
    expect(await now()).toEqual([]);
    expect(page.said.join()).not.toMatch(/Saved/);
  }
  const next = await open(empty);
  await next.until(() => false, 1500);
  expect(next.label("fg-since-line")).toBe("");
}, 60_000);

test("deleted while a pressed save was on its way: it asks", async () => {
  const first = await world(1);
  await save(first);
  const page = await open(empty), keep = signer.save, mine = signer;
  await page.openWorld("Harbor");
  // The deletion comes between the pieces of the save and the world's own record.
  mine.save = async (slot: string, data: string) => {
    if (slot.startsWith("fg-h-")) { mine.save = keep; const c = await other(); await c.remove(first.info.world, await c.index()); }
    return keep(slot, data);
  };
  await page.draw(strokes(3));
  await page.press("fg-save");
  expect(await page.until(() => page.label("fg-since-line") === question)).toBe(true);
  expect(await now()).toEqual([]);
  // Pressed again, now that it is known: that brings it back, and the question is over.
  await page.press("fg-save");
  expect(page.label("fg-since-line")).toBe("");
  expect(await page.until(() => page.said.some((s) => /brought it back/.test(s)))).toBe(true);
  expect(await now()).toEqual([1, 3]);
}, 60_000);

test("Save pressed while the save before it is on its way: it follows at once, nothing is compared in between, and it says Saved only then", async () => {
  await save(await world(1));
  const page = await open(empty), { save: sign } = signer, did: string[] = [];
  await page.openWorld("Harbor");
  await page.until(() => /in your account/.test(page.line()), 5000);
  let again: Promise<unknown> | undefined;
  // The page's own: every page here has its modules for itself.
  const { Cloud } = await import("../src/cloud.js"), mend = Cloud.prototype.mend;
  Cloud.prototype.mend = function (rows) { did.push("compares"); return mend.call(this, rows); };
  signer.save = async (slot, data) => {
    if (!again) { await page.draw(strokes(3)); again = Promise.resolve(page.press("fg-save")); await again; }
    did.push("signs " + slot);
    return sign(slot, data);
  };
  await page.draw(strokes(2));
  await page.press("fg-save");
  expect(await page.until(() => page.said.some((s) => /^Saved to your account/.test(s)))).toBe(true);
  signer.save = sign;
  // Both are there, and it was said once: between the two the newer one stands as what it is, on its way.
  expect(await now()).toEqual([1, 2, 3]);
  const next = "Safe on this device. It goes to your account next.";
  expect(page.said.slice(page.said.indexOf(next)).map((s) => s.replace(/ · .*/, ""))).toEqual([next, next, "Saved to your account"]);
  // The comparing comes once, behind both.
  expect(await page.until(() => did.includes("compares"))).toBe(true);
  expect(did.filter((d) => d === "signs " + list || d === "compares")).toEqual(["signs " + list, "signs " + list, "compares"]);
}, 40_000);

test("another world saved while this one is on its way: this one is said to be there, and the other by its name to be next", async () => {
  await save(await world(1));
  const page = await open(empty), sign = signer.save;
  await page.openWorld("Harbor");
  await page.until(() => /in your account/.test(page.line()), 5000);
  let again: Promise<unknown> | undefined;
  signer.save = async (slot, data) => {
    if (!again) { await page.draw(strokes(3)); again = Promise.resolve(page.press("fg-as", "Mill")); await again; }
    return sign(slot, data);
  };
  await page.draw(strokes(2));
  await page.press("fg-save");
  expect(await page.until(() => page.said.some((s) => /^Saved to your account · Mill/.test(s)))).toBe(true);
  signer.save = sign;
  expect(page.said.filter((s) => /^Saved/.test(s)).map((s) => s.split(" · ")[1])).toEqual(["Harbor. Mill goes next.", "Mill"]);
}, 40_000);

test("a list the account shows again is opened only once, over every save of this page", async () => {
  // These relays keep the older lists too, as several do that differ from each other.
  const every = new Map<string, any>(), set = account.db.set, values = account.db.values, opened: string[] = [];
  account.db.set = ((d: string, e: any) => (every.set(e.id, e), set.call(account.db, d, e))) as any;
  account.db.values = (() => [...every.values()].values()) as any;
  try {
    const first = await world(1);
    await save(first);
    for (const name of ["Mill", "Quay", "Ferry"]) await save(await world(2, undefined, null, name));
    const page = await open(empty), look = signer.open;
    signer.open = async (e) => { if (slotOf(e) === list) opened.push(e.id); return look(e); };
    await page.openWorld("Harbor");
    for (const n of [3, 4]) {
      await page.draw(strokes(n));
      await page.press("fg-save");
      expect(await page.until(() => page.said.filter((s) => /^Saved/.test(s)).length === n - 2)).toBe(true);
    }
    // Four from before, and the one each save has written.
    expect(opened.length).toBeGreaterThan(3);
    expect(opened).toHaveLength(new Set(opened).size);
    expect(await now()).toEqual([1, 2, 2, 2, 3, 4]);
  } finally { account.db.set = set; account.db.values = values; }
}, 60_000);

/** Harbor is open here, with one stroke, and is in the account. */
async function harborOpen() {
  const first = await world(1);
  await save(first);
  const page = await open(empty), line = () => { const s = page.f.keeping.said()!; return [s.line, s.more, s.presses.join(" ")]; };
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.openWorld("Harbor");
  expect(await page.until(() => page.root() === first.info.root)).toBe(true);
  return { first, page, line };
}
/** What another device of the account opens: how many strokes the newest version has. */
const opensThere = async () => { const c = await other(), rows = await c.index(); return living(rows, c.marks).filter((r) => r.name === "Harbor").sort((a, b) => b.date - a.date)[0]!.count; };
const older = ["An older version is open", expect.stringMatching(/^Your other devices open the one from .+\. Save this one, and they open it too\.$/), "save"];
/** The same with a second save on top, by this page. */
async function savedTwice() {
  const it = await harborOpen();
  await it.page.draw(strokes(2));
  it.page.f.saveNow();
  expect(await it.page.until(() => it.line()[0] === "In your account")).toBe(true);
  return it;
}

test("Undo to an earlier version: the line says what the other devices open, and Redo needs no save", async () => {
  const { page, line } = await savedTwice(), sent = account.signed.length;
  await page.draw(strokes(1));
  expect(line()).toEqual(older);
  await page.draw(strokes(2));
  expect(line()[0]).toBe("In your account");
  expect([account.signed.length, await opensThere()]).toEqual([sent, 2]);
}, 60_000);

test("Save pressed on the earlier one: the other devices open it, as the newest version of the same world", async () => {
  const { page, first, line } = await savedTwice(), c = await other(), before = living(await c.index(), c.marks);
  await page.draw(strokes(1));
  page.f.keeping.press("save");
  expect(await page.until(() => line()[0] === "In your account"), JSON.stringify(line())).toBe(true);
  expect(await opensThere()).toBe(1);
  const d = await other(), after = living(await d.index(), d.marks);
  expect(after.map((r) => [r.world, r.name])).toEqual(after.map(() => [first.info.world, "Harbor"]));
  // The same drawing twice is one version, with the time of the last save. The later one stays, too.
  expect([before.length, after.map((r) => r.count).sort()]).toEqual([2, [1, 2]]);
  expect(after.find((r) => r.count === 1)!.date).toBeGreaterThan(before.find((r) => r.count === 2)!.date);
}, 60_000);

test("an earlier version from My Worlds comes as a copy with its own name: it says so, and nothing is saved by itself", async () => {
  const { page, first, line } = await savedTwice(), sent = account.signed.length;
  await page.press("fg-tile-" + [0, 1, 2, 3].find((i) => page.label("fg-tile-" + i).startsWith("Harbor ·")));
  await page.press("fg-history");
  const at = [0, 1, 2, 3].find((i) => /^Harbor ·/.test(page.label("fg-tile-" + i)) && !/on screen now/.test(page.label("fg-tile-" + i)));
  expect(at, JSON.stringify(page.all())).toBeDefined();
  await page.press("fg-tile-" + at);
  expect([page.label("fg-open"), page.label("fg-copy")]).toEqual(["", "Restore as a copy"]);
  await page.press("fg-copy");
  expect(await page.until(() => page.root() === first.info.root && page.f.keeping.said()!.name === "Harbor copy")).toBe(true);
  expect(line()[0]).toBe("Only in this browser so far");
  expect([account.signed.length, await opensThere()]).toEqual([sent, 2]);
}, 60_000);

for (const says of ["nothing", "only the earlier one"] as const) test("the account shows " + says + " on this visit: no word about the other devices", async () => {
  // This device remembers both. On the next visit the relays give no list, or one from before the second save.
  const first = await world(1), second = await world(2, first.info.world, first.info.root);
  await save(first);
  const before = new Map(account.db);
  await save(second);
  let page = await open(empty);
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.openWorld("Harbor");
  await page.until(() => page.root() === second.info.root);
  const now = new Map(account.db);
  if (says === "nothing") account.silent = () => true;
  else for (const [k, v] of before) if (now.get(k) !== v) account.db.set(k, v);
  page = await open(empty);
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.openWorld("Harbor");
  await page.draw(strokes(1));
  await page.until(() => !/…$/.test(page.line()));
  expect(page.f.keeping.said()!.line).toBe(says === "nothing" ? "Your account can't be reached" : "In your account");
  expect(page.f.keeping.said()!.more).not.toMatch(/open the one from/);
  // Nor is it sent once more by itself, where the account shows this one.
  if (says !== "nothing") expect(page.f.saveState().kept).toBe("account");
}, 60_000);

for (const many of [2, 3]) test("the newest of " + many + " versions lacks a part in the account: the other devices open the one before it", async () => {
  const first = await world(1);
  let last = first, before = new Map<string, unknown>();
  await save(first);
  for (let n = 2; n <= many; n++) { before = new Map(account.db); await save(last = await world(n, first.info.world, last.info.root)); }
  let page = await open(empty);
  const line = () => { const s = page.f.keeping.said()!; return [s.line, s.more, s.presses.join(" ")]; };
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.openWorld("Harbor");
  await page.until(() => page.root() === last.info.root);
  for (const [d, e] of account.db) if (slotOf(e).startsWith("fg-v-") && before.get(d) !== e) account.db.delete(d);
  page = await open(empty);
  await page.until(() => page.label("fg-tile-0").startsWith("Harbor ·"));
  await page.openWorld("Harbor");
  expect(await page.until(() => line()[0] === "Not complete in your account"), JSON.stringify(line())).toBe(true);
  await page.draw(strokes(1));
  if (many === 2) expect([line()[0], page.f.saveState().kept]).toEqual(["In your account", "account"]);
  else expect([line(), page.f.saveState().kept]).toEqual([older, "device"]);
}, 60_000);

test("what an agent built is taken back: the account goes along by itself, and so does bringing it back", async () => {
  const { page, line } = await harborOpen();
  for (const [strokesNow, before] of [[2, "account"], [1, "device"], [2, "device"]] as const) {
    await page.draw(strokes(strokesNow));
    // The same drawing is an earlier version there already: that isn't the one their other devices open.
    if (before === "device") expect([page.f.saveState().kept, await opensThere() === strokesNow]).toEqual(["device", false]);
    await page.f.keepAfter();
    expect(await page.until(() => page.f.saveState().kept === "account" && line()[0] === "In your account"), JSON.stringify([line(), page.said.slice(-3)])).toBe(true);
    expect(await opensThere()).toBe(strokesNow);
  }
  // Nothing to do: nothing is sent.
  const sent = account.signed.length;
  await page.f.keepAfter();
  expect(account.signed.length).toBe(sent);
}, 60_000);

test("saved on another device meanwhile: nothing goes over that one by itself", async () => {
  const { page, first, line } = await harborOpen();
  await save(await world(3, first.info.world, first.info.root));
  await page.press("fg-refresh");
  expect(await page.until(() => line()[0] === "Newer on another device"), JSON.stringify(line())).toBe(true);
  const sent = account.signed.length;
  await page.f.keepAfter();
  expect([account.signed.length, await opensThere()]).toEqual([sent, 3]);
}, 60_000);

test("the copy from before an agent isn't counted as a world that still has to go to the account, until they build on it", async () => {
  const { page } = await harborOpen();
  await page.f.keepAside("Claude");
  expect([page.label("fg-behind-line"), page.label("fg-behind-save")]).toEqual(["", ""]);
  // It has a place of its own in the list, and says there what it is.
  expect(await page.until(() => page.all().some((l: string) => l.startsWith("Harbor before Claude ·")))).toBe(true);
  await page.press("fg-tile-" + [0, 1, 2, 3].find((i) => page.label("fg-tile-" + i).startsWith("Harbor before Claude")));
  expect(page.label("fg-meta")).toContain("The copy from before Claude is only in this browser.");
  await page.press("fg-open");
  expect(await page.until(() => page.f.keeping.said()!.name === "Harbor before Claude"), page.f.keeping.said()!.name).toBe(true);
  await page.draw(strokes(4));
  page.f.saveNow();
  expect(await page.until(() => page.f.keeping.said()!.line === "In your account"), JSON.stringify([page.f.keeping.said(), page.f.saveState(), page.said.slice(-3)])).toBe(true);
  expect(page.f.saveState().kept).toBe("account");
  // An agent may build in it, too: the way back is a copy of its own.
  await page.f.keepAside("Claude");
  expect(await page.until(() => page.all().some((l: string) => /^Harbor be.* before Claude ·/.test(l))), JSON.stringify(page.all())).toBe(true);
}, 60_000);
