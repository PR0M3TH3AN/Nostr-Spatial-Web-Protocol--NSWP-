// What a Forge that only reads edits owes to a world that has them: the last drawing finds its world again, and a world that is
// shut for edits that don't go onto it has a way back. A page of My Worlds itself (worlds-page.ts); the edits are the trials'.
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { id, Library, living, readShelf } = await import("../src/library.js");
const { holds, stampOf, covers } = await import("../src/lasting-table.js"), { otherSide } = await import("../src/stream-open.js"), { Lasting } = await import("../src/stream-state.js"), { studio } = await import("../src/voxel/studio.js");
const { drawnFrom, writeDrawing } = await import("../src/day-names.js"), { stateOf } = await import("../src/drafts.js"), { readSlotHead, editsSlot } = await import("../src/stream-edits.js");
const { deviceEntries, inAccount, lastingWorld } = await import("../../../trials/forge-lasting.mjs" as string);
import type { Recipe } from "../src/voxel/recipe.js";

const empty = newRecipe(1), mine = "forge:user:" + pubkey + ":", list = "forge-library-v1";
const hills = (n: number): Recipe => normalize({ ...newRecipe(11), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "add" as const, radiusMm: 3000, pointsMm: [[(i - 1.5) * 8000, 4000, -6000]] })) });
type Page = Awaited<ReturnType<typeof open>>;
// The page of the test before lets go first, and this one has looked at an empty device: else it would find the drawing, too.
beforeEach(async () => { const page = await open(empty, true); await page.until(() => false, 150); signer.guest = false; small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

const kept = { write: account.write, read: (slot: string) => { const data = account.read(slot); return data && { data }; } };
/** The world on this device, as an earlier visit left it. */
function onDevice(w: any, how: { edits?: string; who?: string | null } = {}) {
  const e = deviceEntries(w, how);
  small.raw.set(e.prefix + "library", JSON.stringify({ format: "forge-library/1", rows: [e.row] }));
  for (const [k, v] of [e.body, ...e.edits]) large.raw.set(k, v);
}
const text = (key: string) => (large.raw.get(key) ?? small.raw.get(key)) as string | undefined;
const rowsOf = (prefix: string) => readShelf(text(prefix + "library") ?? null).rows;
/** What the Forge itself writes with every state (forge.ts), which the made-up one doesn't. */
async function written(page: Page, prefix: string, recipe = page.f.recipe() as Recipe, drawn = false) {
  const root = await stateRoot(recipe), was = text(prefix + "begun") ?? null;
  await writeDrawing({ getItem: (k) => text(k) ?? null, async write(_, all) { for (const [k, v] of all) { large.raw.delete(k); small.raw.set(k, v); } } }, prefix, root, recipeText(recipe), drawn ? Date.now() : undefined, drawn ? page.f.goesOnFrom() : drawnFrom(was, root));
}
/** The worker that reads every kept state, which the made-up page goes without. */
function reads(prefix: string) {
  vi.stubGlobal("Worker", class {
    onmessage?: (e: { data: unknown }) => void;
    postMessage({ drafts }: { drafts: { roots: string[]; texts: Record<string, string> } }) { setTimeout(() => this.onmessage?.({ data: drafts.roots.map((r) => [r, stateOf(r, drafts.texts[r] ?? text(prefix + r) ?? "", 99)]) })); }
    terminate() {}
  });
}
async function opened(name: string, guest: boolean, strokes: number) {
  const page = await open(empty, guest);
  await page.openWorld(name);
  expect(await page.until(() => page.f.strokes === strokes), JSON.stringify([page.said, page.warned, page.line()])).toBe(true);
  await page.until(() => !/…$/.test(page.line()));
  return page;
}

for (const who of [null, pubkey]) test("a world opened with its edits and left as it is stays that one world" + (who ? ", signed in" : ""), async () => {
  const w = await lastingWorld("Hills"), prefix = who ? mine : "forge:";
  onDevice(w, { who });
  const page = await opened("Hills", !who, 4);
  await written(page, prefix);
  const again = await open(empty, !who);
  await again.until(() => again.label("fg-tile-0").startsWith("Hills ·"));
  await again.until(() => false, 200);
  expect(rowsOf(prefix).map((r) => [r.world, r.root])).toEqual([[w.info.world, w.info.root]]);
  // "Resume last draft" is that world, by name, and with what came since.
  await again.press("fg-draft");
  expect(await again.until(() => again.f.strokes === 4)).toBe(true);
  expect(await again.until(() => again.said.at(-1) === "Opened Hills")).toBe(true);
  // Another one was open since: the state with the edits is still no drawing of theirs.
  const other = await lastingWorld("Valley");
  large.raw.delete(prefix + "last");
  small.raw.set(prefix + "last", other.info.root);
  // One they did draw, beside it: the list of those is really read.
  const loose = normalize({ ...newRecipe(77), edits: hills(3).edits });
  small.raw.set(prefix + await stateRoot(loose), recipeText(loose));
  const third = await open(empty, !who);
  await third.until(() => third.label("fg-tile-0").startsWith("Hills ·"));
  reads(prefix);
  await third.press("fg-refresh");
  expect(await third.until(() => third.label("fg-loose"))).toBe(true);
  expect([third.label("fg-loose"), rowsOf(prefix).length]).toEqual(["Not saved yet · 1", 1]);
}, 60_000);

test("a drawing on a world with edits that nobody saved comes back as a version of it, with its names, and with nothing twice", async () => {
  const w = await lastingWorld("Hills");
  onDevice(w, { who: null });
  const page = await opened("Hills", true, 4);
  await page.draw(hills(5));
  await written(page, "forge:", hills(5), true);
  await open(empty, true);
  const root = await stateRoot(hills(5)), five = () => rowsOf("forge:").find((r) => r.root === root);
  const again = await open(empty, true);
  expect(await again.until(five)).toBe(true);
  expect(five()).toMatchObject({ world: w.info.world, name: "Hills" });
  const { made } = JSON.parse(text("forge:" + root + ":" + w.info.world)!), upTo = Object.fromEntries(w.edits.map((e: any) => [e.by, Number(e.n.split("-")[1])]));
  expect(covers(holds(made), upTo)).toBe(true);
  expect(made.from).toContain(w.on);
  await again.openWorld("Hills");
  expect(await again.until(() => again.f.strokes === 5)).toBe(true);
}, 60_000);

test("edits that came after the drawing was begun are not taken for ones it threw away", async () => {
  const w = await lastingWorld("Hills");
  onDevice(w, { who: null, edits: "none" });
  const page = await opened("Hills", true, 1), own = normalize({ ...hills(1), edits: [...hills(1).edits, { id: 9, op: "dig" as const, radiusMm: 2000, pointsMm: [[20000, 0, 20000]] as [number, number, number][] }] });
  await page.draw(own);
  await written(page, "forge:", own, true);
  for (const [k, v] of deviceEntries(w, { who: null }).edits) large.raw.set(k, v);
  const again = await open(empty, true);
  expect(await again.until(() => rowsOf("forge:").length === 2)).toBe(true);
  await again.openWorld("Hills");
  // The one before, the drawing's own, and the three.
  expect(await again.until(() => again.f.strokes === 5), String(again.f.strokes)).toBe(true);
}, 60_000);

test("a drawing on edits this device doesn't have is a world of its own", async () => {
  const w = await lastingWorld("Hills"), root = await stateRoot(hills(5));
  onDevice(w, { edits: "none" });
  await writeDrawing({ getItem: () => null, async write(_, all) { for (const [k, v] of all) small.raw.set(k, v); } }, "forge:", root, recipeText(hills(5)), Date.now(),
    { world: w.info.world, root: w.info.root, parent: null, at: Date.now(), knew: { [w.edits[0].by]: 99 } });
  const page = await open(empty, true);
  expect(await page.until(() => rowsOf("forge:").length === 2), JSON.stringify(rowsOf("forge:").map((r) => [r.world, r.name]))).toBe(true);
  expect(new Set(rowsOf("forge:").map((r) => r.world)).size).toBe(2);
}, 60_000);

test("?resume=1 looks for edits, too", async () => {
  const w = await lastingWorld("Hills");
  onDevice(w, { edits: "none" });
  small.raw.set("forge:last", w.info.root);
  for (const [k, v] of deviceEntries(w, {}).edits) large.raw.set(k, v);
  const page = await open(w.version, true, false, "?resume=1");
  await page.draw(w.version);
  page.f.prefix = "forge:";
  expect(await page.until(() => page.f.strokes === 4 && page.said.length), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(page.said).toEqual(["Opened Hills"]);
}, 60_000);

test("a guest's world comes into the account with the edits beside it", async () => {
  const w = await lastingWorld("Hills"), { bringOver } = await import("../src/guest-worlds.js"), { device } = await import("../src/device.js");
  onDevice(w, {});
  await device.prepare("forge:");
  const from = new Library(device, null), to = new Library(device, pubkey), it = from.list()[0]!, info = await bringOver(from, to, it, [], []);
  expect(info).toMatchObject({ world: w.info.world, root: w.wholeRoot, parent: w.info.root, count: 4 });
  expect((await to.get(info))!.made!.from).toContain(w.on);
  expect(to.list().map((r) => r.root).sort()).toEqual([w.info.root, w.wholeRoot].sort());
  // The guest's own stays as it was.
  expect([from.list().length, deviceEntries(w, {}).edits.every(([k]: [string]) => large.raw.has(k))]).toEqual([1, true]);
}, 60_000);

/** The version, and one stroke that is in none of the edits. */
const dug = () => normalize({ ...hills(1), edits: [...hills(1).edits, { id: 2, op: "dig" as const, radiusMm: 2000, pointsMm: [[20000, 0, 20000]] as [number, number, number][] }] });
/** A Forge from before has saved over the version: its own has no names, and the edits are still beside it. */
async function savedOver() {
  const w = await lastingWorld("Hills"), recipe = dug();
  await inAccount(kept, w);
  const over = { ...w, version: recipe, info: { ...w.info, root: await stateRoot(recipe), parent: w.info.root, count: 2, date: w.info.date + 60_000 } };
  await inAccount(kept, over, { edits: "none", table: false });
  account.signed.length = 0;
  return { w, over };
}
const said = (page: Page) => page.f.keeping.said();
const choose = async (page: Page, p: string) => { await page.until(() => false, 520); expect(page.f.keeping.press(p)).not.toBe(false); };
const head = (w: any) => JSON.parse(account.read("fg-h-" + w.info.world)!);
const saves = () => account.signed.filter((s) => s.startsWith("fg-v-") || s.startsWith("fg-h-") || s === list);
const cloud = async () => { const { Cloud } = await import("../src/cloud.js"), c = new Cloud(signer as any); c.waits = [0, 1, 1, 1]; return c; };
async function asked(w: any) {
  const page = await opened("Hills", false, 2);
  expect(await page.until(() => said(page)?.line === "Changed on two devices"), JSON.stringify([said(page), page.said, page.warned])).toBe(true);
  expect(said(page).two.map((s: any) => s.small)).toEqual(["the last saved version", "with the changes made beside it"]);
  return page;
}
const upTo = (w: any) => readSlotHead(account.read(editsSlot(w.info.world))!).upTo;

test("an older Forge saved over a world with edits: both sides are there, and nothing is saved over either before somebody chose", async () => {
  const { w } = await savedOver(), page = await asked(w);
  await page.draw(normalize({ ...page.f.recipe(), edits: [...page.f.recipe().edits, { id: 8, op: "dig", radiusMm: 2000, pointsMm: [[-20000, 0, 20000]] }] }));
  await page.press("fg-save");
  await page.until(() => false, 500);
  expect(saves()).toEqual([]);
  expect(page.warned.at(-1)).toBe("This world was changed in two places. Both are kept. Choose which one goes on.");
  expect(rowsOf(mine).some((r) => r.world === w.info.world && r.root === w.wholeRoot)).toBe(true);
}, 60_000);

test("the older Forge's version goes on: the next save knows of the edits, and the world is open for good", async () => {
  const { w } = await savedOver();
  let page = await asked(w);
  await choose(page, "go-on-this");
  await page.until(() => page.said.some((s) => /^Going on/.test(s)));
  expect(page.said.at(-1)).toBe("Going on with this one. The other is in My Worlds, Hills, Earlier versions, on this device only.");
  // Nothing drawn yet, and the page opens again: it isn't asked a second time.
  page = await opened("Hills", false, 2);
  await page.until(() => false, 1500);
  expect(said(page)?.line).not.toBe("Changed on two devices");
  const next = normalize({ ...page.f.recipe(), edits: [...page.f.recipe().edits, { id: 8, op: "dig", radiusMm: 2000, pointsMm: [[-20000, 0, 20000]] }] }), root = await stateRoot(next);
  await page.draw(next);
  await page.press("fg-save");
  expect(await page.until(() => head(w).root === root), JSON.stringify([page.said, page.warned])).toBe(true);
  const doc = await (await cloud()).exact(head(w).event);
  expect(doc.recipe).toEqual(next);
  expect(covers(holds(doc.made), upTo(w))).toBe(true);
  // Another device has nothing to ask any more.
  small.raw.clear();
  large.raw.clear();
  page = await opened("Hills", false, 3);
  await page.until(() => false, 1000);
  expect([page.said.at(-1), page.warned]).toEqual(["Opened Hills", []]);
}, 90_000);

test("the edits go on: they are saved over the older Forge's version, which stays among the versions", async () => {
  const { w, over } = await savedOver(), before = account.read(list), page = await asked(w);
  await choose(page, "see-other");
  expect(await page.until(() => page.f.strokes === 4)).toBe(true);
  await page.until(() => !/…$/.test(page.line()));
  await choose(page, "go-on-this");
  expect(await page.until(() => head(w).root === w.wholeRoot), JSON.stringify([page.said, page.warned])).toBe(true);
  // The list is written after the world's own save.
  expect(await page.until(() => account.read(list) !== before)).toBe(true);
  const c = await cloud(), rows = living(await c.index(), c.marks).filter((r) => r.world === w.info.world), doc = await c.exact(head(w).event);
  expect(rows.map((r) => r.root)).toEqual(expect.arrayContaining([w.info.root, over.info.root, w.wholeRoot]));
  expect(covers(holds(doc.made), upTo(w))).toBe(true);
}, 90_000);

test("both are kept as two worlds, and it isn't asked again", async () => {
  const { w, over } = await savedOver();
  let page = await asked(w);
  await choose(page, "keep-both");
  const c = await cloud();
  expect(await page.until(() => page.said.some((s) => /^Kept as two worlds/.test(s)))).toBe(true);
  await page.until(() => false, 1500);
  const rows = living(await c.index(), c.marks);
  expect(rows.filter((r) => r.root === w.wholeRoot).map((r) => r.world)).toEqual([expect.not.stringMatching(w.info.world)]);
  expect(head(w).root).toBe(over.info.root);
  page = await opened("Hills", false, 2);
  await page.until(() => false, 1500);
  expect(said(page)?.line).not.toBe("Changed on two devices");
}, 90_000);

test("without an account the other side becomes a world of its own, once", async () => {
  const w = await lastingWorld("Hills"), over = dug(), root = await stateRoot(over);
  onDevice(w, {});
  small.raw.set("forge:library", JSON.stringify({ format: "forge-library/1", rows: [{ ...w.info, root, parent: w.info.root, count: 2, date: w.info.date + 1000 }, deviceEntries(w, {}).row] }));
  small.raw.set("forge:" + root, recipeText(over));
  for (let n = 0; n < 2; n++) {
    const page = await opened("Hills", true, 2);
    expect(await page.until(() => rowsOf("forge:").some((r) => r.root === w.wholeRoot && r.world !== w.info.world))).toBe(true);
    await page.until(() => false, 300);
    expect(rowsOf("forge:").filter((r) => r.root === w.wholeRoot)).toHaveLength(1);
  }
}, 60_000);

test("two devices' edits that are too much together: each is a side of its own, and going on with one knows the other's", async () => {
  const lamp = (x: number) => ({ x: x * 1000, y: 2500, z: 0, color: 0xffeecc, range: 8000, power: 20 }), lit = (...at: number[]) => normalize({ ...newRecipe(5), studio: { ...studio(), lights: at.map(lamp) } });
  const most = (() => { for (let n = 1; ; n++) try { lit(...Array.from({ length: n + 1 }, (_, i) => i)); } catch { return n; } })();
  const start = lit(0), first = await Lasting.open(start, undefined, { name: "Robin", kind: "person" }, true, id()), made = first.table(start), on = await stampOf(start, made), each = Math.ceil(most / 2);
  const left = Array.from({ length: each }, (_, i) => i + 1), right = left.map((x) => -x), one = await Lasting.open(start, made, { name: "One", kind: "person" }, true), two = await Lasting.open(start, made, { name: "Two", kind: "person" }, true);
  const ours = [one.change(lit(0, ...left), on)!], theirs = [two.change(lit(0, ...right), on)!], base = { recipe: start, made }, shown = { recipe: lit(0, ...left), made: one.table(lit(0, ...left)) };
  const got = (await otherSide(shown, ours, theirs, (async function* () { yield base; })()))!;
  expect(got.side.recipe.studio!.lights).toHaveLength(1 + each);
  expect(got.side.recipe.studio!.lights.every((l) => l.x <= 0)).toBe(true);
  const next = got.names.table(shown.recipe);
  expect([holds(next)[ours[0]!.by], holds(next)[theirs[0]!.by]]).toEqual([holds(shown.made)[ours[0]!.by], Number(theirs[0]!.n.split("-")[1])]);
}, 60_000);

test("a version with names that is too large for the account stays here, and never goes without them", async () => {
  const w = await lastingWorld("Hills"), c = await cloud(), { privateFile, fileOf, pack } = await import("../src/library.js"), doc = { info: w.info, recipe: w.version, made: w.made };
  const [with_, without] = [(await pack(privateFile(doc))).length, (await pack(fileOf(doc))).length];
  expect(with_).toBeGreaterThan(without);
  c.most = { parts: 1, chars: without };
  await expect(c.save(doc, [])).rejects.toThrow("Too large for your account. Save to Files keeps it.");
  expect(account.signed).toEqual([]);
});
