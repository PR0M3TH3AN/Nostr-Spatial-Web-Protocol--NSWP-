// The panel's own list of saves that wait for the account. One leaves it only when it is in the account, was deleted, or was
// read and is damaged. Everything here goes through My Worlds itself (worlds-page.ts), not through a copy of its lines.
import { beforeEach, expect, test, vi } from "vitest";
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
  account.signed.length = 0;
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
  account.refuse = (slot) => slot.startsWith("fg-v-") && !small.raw.has("allowed");
  left([w, other]);
  const page = await open(empty);
  expect(await page.until(() => page.warned.length >= 2, 25_000)).toBe(true);
  expect(waiting().sort()).toEqual([w.info.world, other.info.world].sort());
  expect(page.warned.join(" | ")).toMatch(/isn't in your account yet\. Account save unavailable/);
  expect(page.line()).toMatch(/Safe on this device/);
}, 40_000);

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
  await page.until(() => /account revisions/.test(page.line()));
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
