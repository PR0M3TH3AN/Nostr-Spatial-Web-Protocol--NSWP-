// The panel's own list of saves that wait for the account. One leaves it only when it is in the account, was deleted, or was
// read and is damaged. Everything here goes through My Worlds itself (worlds-page.ts), not through a copy of its lines.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore(), how = { it: "refused" as "open" | "refused" };
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => {
  if (how.it === "open") return large.indexedDB.open();
  const req: Record<string, any> = { error: new DOMException("refused", "InvalidStateError") };
  setTimeout(() => req.onerror?.(), 0);
  return req;
} });
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { id, thumbnail } = await import("../src/library.js"), { inAccount, lastingWorld } = await import("../../../trials/forge-lasting.mjs" as string);
const prefix = "forge:user:" + pubkey + ":", empty = newRecipe(1);
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
let date = Date.now() - 900_000;
const world = async (n: number, name = "Little", of = id(), parent: string | null = null) => { const recipe = strokes(n); return { recipe, info: { world: of, root: await stateRoot(recipe), name, seed: recipe.seed, parent, date: (date += 1000), thumb: thumbnail([]), count: n } }; };
type World = Awaited<ReturnType<typeof world>>;
/** As the visit before left it: the drawings, the list, and the notes of what has to be sent, all in the small store. */
function left(worlds: World[], sending: World[] = worlds, over: string[] = []) {
  for (const w of worlds) small.raw.set(prefix + w.info.root, recipeText(w.recipe));
  small.raw.set(prefix + "library", JSON.stringify({ format: "forge-library/1", rows: worlds.map((w) => w.info) }));
  if (sending.length) small.raw.set(prefix + "sending", JSON.stringify(sending.map((w) => ({ info: w.info, over, ids: [] }))));
}
const waiting = () => (JSON.parse(small.raw.get(prefix + "sending") ?? "[]") as { info: { world: string; root: string } }[]).map((s) => s.info.world);
const head = (w: World) => JSON.parse(account.read("fg-h-" + w.info.world) ?? "null")?.root;
/** `lastingWorld` in the account, as an owner's other device left it. */
const inside = (w: object, how: object) => inAccount({ write: account.write, read: (slot: string) => { const data = account.read(slot); return data && { data }; } }, w, how);

beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); how.it = "refused"; vi.spyOn(console, "warn").mockImplementation(() => {}); });

for (const it of ["refused", "open"] as const) test("a save that waited goes on after a reload, large store " + it, async () => {
  how.it = it;
  const w = await world(2);
  left([w]);
  const page = await open(empty);
  expect(await page.until(() => !waiting().length)).toBe(true);
  expect(head(w)).toBe(w.info.root);
  expect(page.warned).toEqual([]);
}, 30_000);

test("a save over a version whose world only shows up at the second look: it gets there, and is never dropped", async () => {
  how.it = "open";
  const one = await world(1), two = await world(2, "Little", one.info.world, one.info.root), three = await world(3, "Little", one.info.world, one.info.root);
  // The second got as far as the world's own save; the list has the first.
  const { Cloud } = await import("../src/cloud.js"), cloud = () => { const c = new Cloud(signer as any); c.waits = [0, 1, 1, 1]; return c; };
  const rows = await cloud().save(one, []), list = account.read("forge-library-v1")!;
  await cloud().save(two, rows);
  account.write("forge-library-v1", list);
  account.signed.length = account.asked.length = 0;
  const slot = "fg-h-" + one.info.world;
  let hidden = 0;
  // Not seen until the account was asked for the first version.
  account.hide = (s, f) => s === slot && !account.asked.some((a) => a.ids) && !!f["#d"] && !!++hidden;
  left([three], [three], [two.info.root]);
  const page = await open(empty);
  const kept: boolean[] = [];
  expect(await page.until(() => { kept.push(waiting().includes(one.info.world) || head(three) === three.info.root); return head(three) === three.info.root && !waiting().length; }, 25_000)).toBe(true);
  expect(hidden).toBeGreaterThan(0);
  expect(kept.every(Boolean)).toBe(true);
}, 40_000);

test("whatever goes wrong on the way, the save waits, and says why once", async () => {
  how.it = "open";
  const w = await world(2), other = await world(3, "Other");
  account.lost = (slot) => slot.startsWith("fg-v-");
  left([w, other]);
  const page = await open(empty);
  expect(await page.until(() => page.warned.length >= 2, 25_000)).toBe(true);
  expect(waiting().sort()).toEqual([w.info.world, other.info.world].sort());
  expect(page.warned.join(" | ")).toMatch(/isn't in your account yet\. BitLogin could not locate this save/);
  expect(page.line()).toMatch(/Safe on this device/);
}, 40_000);

/** Real work under way that the made-up clock doesn't know of: hashing. And a real pause for the rest (packing, stores, imports). */
const realPause = globalThis.setTimeout, digest = crypto.subtle.digest.bind(crypto.subtle), slower = { ms: 0 };
let working = 0;
vi.spyOn(crypto.subtle, "digest").mockImplementation(async (...of) => {
  working++;
  try {
    if (slower.ms) await new Promise((r) => realPause(r, slower.ms));
    return await digest(...of);
  } finally { working--; }
});
const worked = async () => { do await new Promise((r) => realPause(r, 1)); while (working); };
/**
 * So much made-up time, in steps. Between two of them the clock stands still until the real work is done: on a busy computer a
 * made-up minute was over before the first save was packed. What was waited for (`ok`) may come after the last step, for ten
 * seconds of real time with the clock standing: then only the computer was slow.
 */
const pass = async (ms: number, ok?: () => unknown) => {
  for (const end = Date.now() + ms; Date.now() < end && !ok?.(); ) { await vi.advanceTimersByTimeAsync(Math.min(ok ? 500 : 5000, end - Date.now())); await worked(); }
  for (let left = 2000; ok && !ok() && left > 0; left--) await new Promise((r) => realPause(r, 5));
  return !!ok?.();
};
const clocked = () => vi.useFakeTimers({ now: Date.now(), toFake: ["Date", "setTimeout", "clearTimeout"] });
afterEach(() => { vi.useRealTimers(); slower.ms = 0; });

for (const it of ["said no", "didn't answer in time"] as const) test("BitLogin " + it + ": it is asked once in half an hour, says so once, and both saves go with the next press on Save", async () => {
  how.it = "open";
  const w = await world(2), other = await world(3, "Other");
  let allowed = false;
  account.refuse = () => !allowed;
  left([w, other]);
  clocked();
  const page = await open(empty), save = signer.save;
  if (it !== "said no") signer.save = async (slot, data) => { if (!allowed) await new Promise((r) => setTimeout(r, 8000)); return save(slot, data); };
  expect(await pass(60_000, () => page.warned.length)).toBe(true);
  page.online();
  await pass(30 * 60_000);
  page.online();
  await pass(60_000);
  expect(account.asks).toHaveLength(1);
  expect(page.warned).toHaveLength(1);
  expect(page.warned[0]).toMatch(/^Safe on this device\. (Little|Other) isn't in your account yet: BitLogin didn't sign it\. It goes there with your next save, or when you press Save\.$/);
  expect(waiting().sort()).toEqual([w.info.world, other.info.world].sort());
  expect(page.line()).toMatch(/BitLogin didn't sign it/);
  // Another world is saved, and BitLogin signs now: all three get there.
  allowed = true;
  await page.draw(strokes(5));
  page.press("fg-save");
  expect(await pass(60_000, () => waiting().length === 3)).toBe(true);
  expect(await pass(10 * 60_000, () => !waiting().length)).toBe(true);
  expect([head(w), head(other)]).toEqual([w.info.root, other.info.root]);
  // The list on this device hears of the last one a moment after its note is gone.
  expect(await pass(10_000, () => JSON.parse(small.raw.get(prefix + "library")!).rows.filter((r: { event?: string }) => r.event).length === 3)).toBe(true);
}, 60_000);

test("a no, and then \"Save them to your account\": asked again, once for each press; and once when the Forge is opened the next time", async () => {
  how.it = "open";
  const w = await world(2), other = await world(3, "Other");
  let allowed = false;
  account.refuse = () => !allowed;
  left([w, other]);
  clocked();
  const page = await open(empty);
  await pass(60_000, () => page.warned.length);
  expect(page.label("fg-behind-save")).toBe("Save them to your account");
  page.press("fg-behind-save");
  await pass(10 * 60_000);
  expect([account.asks.length, page.warned.length]).toEqual([2, 2]);
  const next = await open(empty);
  await pass(10 * 60_000);
  expect([account.asks.length, next.warned.length]).toEqual([3, 1]);
  allowed = true;
  next.press("fg-behind-save");
  expect(await pass(10 * 60_000, () => !waiting().length)).toBe(true);
  expect([head(w), head(other)]).toEqual([w.info.root, other.info.root]);
  expect(await pass(10_000, () => !next.label("fg-behind-save"))).toBe(true);
}, 60_000);

for (const it of ["counted here", "said by BitLogin"] as const) test("BitLogin's own limit, " + it + ": it goes on by itself", async () => {
  how.it = "open";
  const all = await Promise.all([1, 2, 3, 4].map((n) => world(n, "World " + n))), took: number[] = it === "counted here" ? [] : Array(6).fill(Date.now());
  // As BitLogin counts: six in any minute. The first six of the second case were for something this page knows nothing of.
  account.refuse = () => { const now = Date.now(); took.splice(0, took.length, ...took.filter((t) => now - t < 60_000)); account.slow = false; if (took.length < 6) { took.push(now); return false; } account.slow = it !== "counted here"; return true; };
  left(all);
  clocked();
  const page = await open(empty);
  expect(await pass(20 * 60_000, () => !waiting().length)).toBe(true);
  expect(all.map(head)).toEqual(all.map((w) => w.info.root));
  expect(account.asks.length).toBeGreaterThan(account.signed.length);
  expect(page.warned).toEqual([]);
}, 60_000);

for (const ms of [0, 20]) test("a Save pressed while BitLogin has still to answer for another one has its own try" + (ms ? ", on a slow computer" : ""), async () => {
  how.it = "open";
  slower.ms = ms;
  const w = await world(2);
  let answer!: () => void;
  const asked = new Promise<void>((r) => (answer = r)), save = signer.save;
  left([w]);
  clocked();
  const page = await open(empty);
  let first = true;
  signer.save = async (slot, data) => { if (!first) return save(slot, data); first = false; account.asks.push(slot); await asked; return null; };
  expect(await pass(60_000, () => account.asks.length)).toBe(true);
  await page.draw(strokes(5));
  page.press("fg-save");
  expect(await pass(5_000, () => waiting().length === 2)).toBe(true);
  answer();
  expect(await pass(60_000, () => !waiting().length)).toBe(true);
  expect(head(w)).toBe(w.info.root);
}, 60_000);

test("the save got there, and what is tidied up after it wasn't signed: the next world doesn't ask by itself", async () => {
  how.it = "open";
  const w = await world(2), other = await world(3, "Other");
  left([w, other]);
  clocked();
  const page = await open(empty), after = (await import("../src/cloud.js")).Cloud;
  vi.spyOn(after.prototype, "tidy").mockImplementation(async function (this: any) { account.refuse = () => true; await this.put("fg-v-" + "a".repeat(24), "-").catch(() => {}); });
  expect(await pass(60_000, () => waiting().length === 1)).toBe(true);
  await pass(5_000);
  const asked = account.asks.length;
  await pass(30 * 60_000);
  expect(account.asks).toHaveLength(asked);
  expect(waiting()).toHaveLength(1);
  expect(page.label("fg-behind-save")).toBe("Save it to your account");
}, 60_000);

test("one that was read and is damaged leaves the list, and one that is nowhere on this device", async () => {
  how.it = "open";
  const w = await world(2), gone = await world(3, "Gone");
  left([w, gone]);
  small.raw.set(prefix + w.info.root, recipeText(strokes(4)));
  small.raw.delete(prefix + gone.info.root);
  await open(empty).then((page) => page.until(() => !waiting().length));
  expect(waiting()).toEqual([]);
  expect(account.signed).toEqual([]);
}, 30_000);

test("the version before had a table and a piece of it is gone: the save waits, names Save As, and goes on once it is whole", async () => {
  how.it = "open";
  const before = await lastingWorld("Torn"), event = await inside(before, { edits: "none", torn: true }), next = await world(2, "Torn", before.info.world, before.info.root);
  left([next]);
  const page = await open(empty);
  expect(await page.until(() => page.warned.length)).toBe(true);
  expect(page.warned[0]).toMatch(/^Torn isn't in your account yet\. A part of its last version is missing.*Save As/);
  expect(waiting()).toEqual([before.info.world]);
  expect(JSON.parse(account.read("fg-h-" + before.info.world)!).event).toBe(event);
}, 30_000);

test("the large store is refused for good: a world of today opens at once and says nothing, also while no relay answers", async () => {
  const w = await world(2), sent = { ...w, info: { ...w.info, event: "e".repeat(64), address: "f".repeat(64) } } as World;
  left([sent], []);
  account.silent = () => true;
  const page = await open(empty);
  await page.until(() => /unavailable/.test(page.line()), 40_000);
  account.asked.length = 0;
  const from = performance.now();
  await page.openWorld("Little");
  expect(page.root()).toBe(w.info.root);
  // A look at relays that don't answer takes far longer.
  expect(performance.now() - from).toBeLessThan(1500);
  expect(page.said.at(-1)).toBe("Opened Little");
}, 60_000);

test("the same, and the account shows that it has a table: nothing moves, and the next save has it", async () => {
  const before = await lastingWorld("Named"), event = await inside(before, { edits: "none" }), w = { recipe: before.version, info: { ...before.info, event, address: "f".repeat(64) } } as World;
  left([w], []);
  const page = await open(empty);
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
  await page.openWorld("Named");
  expect(page.said.at(-1)).toBe("Opened Named");
  const own = prefix + w.info.root + ":" + w.info.world;
  expect(await page.until(() => small.raw.has(own))).toBe(true);
  expect(JSON.parse(small.raw.get(own)!).made).toEqual(before.made);
  expect(page.root()).toBe(w.info.root);
  await page.draw(before.whole);
  await page.press("fg-save");
  expect(await page.until(() => JSON.parse(account.read("fg-h-" + w.info.world)!).root === before.wholeRoot)).toBe(true);
  const { Cloud } = await import("../src/cloud.js");
  const got = await new Cloud(signer as any).exact(JSON.parse(account.read("fg-h-" + w.info.world)!).event);
  expect(got.made!.from.length).toBeGreaterThan(0);
  expect(got.made!.authors.map((a) => a[3])).toContain("Here before");
}, 60_000);

test("a world opened while its save is just reaching the account: the next save goes through, and nobody hears of another device", async () => {
  how.it = "open";
  const w = await world(1, "Island"), more = strokes(2);
  const page = await open(empty), load = page.f.load;
  // Opening takes until the save is through.
  page.f.load = async (...a: unknown[]) => { await page.until(() => page.said.some((s) => /^Saved to your account/.test(s))); return load(...a); };
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()) && page.label("fg-save"));
  await page.draw(w.recipe);
  await page.press("fg-save");
  await page.press("fg-tile-0");
  expect(page.label("fg-meta")).toMatch(/^Saving to your account · /);
  await page.press("fg-open");
  const its = [...account.db.values()].length, of = JSON.parse(small.raw.get(prefix + "library") ?? "null")?.rows[0].world;
  expect(its).toBeGreaterThan(0);
  await page.draw(more);
  await page.press("fg-save");
  const root = await stateRoot(more);
  expect(await page.until(() => JSON.parse(account.read("fg-h-" + of) ?? "null")?.root === root)).toBe(true);
  expect(page.warned).toEqual([]);
}, 40_000);
