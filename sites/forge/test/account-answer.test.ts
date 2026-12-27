import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getTagValue } from "@nswp/core";
import { account, open, signer, slotOf } from "./worlds-page.js";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { Cloud } from "../src/cloud.js";
import { id, indexSlot, slot, thumbnail, type Document } from "../src/library.js";
import { Late, Unsent } from "../src/sending.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";

/* What is said of the account goes by what the account shows, not by what this device remembers. */
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
const bare = newRecipe(1);
beforeEach(() => {
  account.reset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const large = largeStore();
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("indexedDB", large.indexedDB);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
});
// A page left behind has no account any more, so what it still had under way ends here and not in the next test.
afterEach(async () => {
  signer.state = "locked";
  await new Promise((r) => setTimeout(r, 100));
  vi.restoreAllMocks();
});
type Page = Awaited<ReturnType<typeof open>>;
const line = (page: Page) => page.f.keeping.said().line as string;
const listed = async (page: Page) => expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line())), page.line()).toBe(true);
/** Island is saved, the tab is closed, and `then` happens to the account. Island is opened again from this device. */
async function later(then: () => void) {
  const first = await open(bare);
  await listed(first);
  await first.draw(strokes(2));
  await first.press("fg-as", "Island");
  expect(await first.until(() => line(first) === "In your account"), first.said.join(" | ")).toBe(true);
  then();
  const page = await open(bare);
  await page.until(() => !/…$/.test(page.line()));
  await page.openWorld("Island");
  expect(page.root()).toBe(first.root());
  return page;
}

test("the account's list doesn't have it any more: said so, and one press puts it back", async () => {
  const page = await later(() => account.db.clear());
  expect(page.f.keeping.said()).toMatchObject({ line: "Not found in your account", presses: ["save"], warn: false });
  page.f.keeping.press("save");
  expect(await page.until(() => line(page) === "In your account"), [...page.said, ...page.warned].join(" | ")).toBe(true);
  const [row] = await new Cloud(signer).index();
  expect((await new Cloud(signer).exact(row!.event!)).info.root).toBe(page.root());
}, 40_000);

test("the account doesn't answer: that is said, and never that the version isn't there", async () => {
  const page = await later(() => { account.silent = () => true; }), seen = new Set<string>();
  expect(await page.until(() => (seen.add(line(page)), line(page) === "Your account can't be reached"), 40_000), [...seen].join(" | ")).toBe(true);
  expect(page.f.keeping.said()).toMatchObject({ presses: ["ask-again"], warn: false });
  expect([...seen].some((s) => /Not found|Not complete/.test(s))).toBe(false);
  account.silent = () => false;
  page.f.keeping.press("ask-again");
  expect(await page.until(() => line(page) === "In your account"), page.line()).toBe(true);
}, 90_000);

test("the list has it, but a piece of it is gone: said once it was read, and saving makes it whole", async () => {
  const page = await later(() => { for (const [d, e] of account.db) if (slotOf(e).startsWith("fg-v-")) account.db.delete(d); });
  expect(await page.until(() => line(page) === "Not complete in your account"), line(page)).toBe(true);
  expect(page.f.keeping.said().presses).toEqual(["save"]);
  page.f.keeping.press("save");
  expect(await page.until(() => line(page) === "In your account"), [...page.said, ...page.warned].join(" | ")).toBe(true);
  const [row] = await new Cloud(signer).index();
  expect((await new Cloud(signer).exact(row!.event!)).info.root).toBe(page.root());
}, 40_000);

test("a relay that is behind takes nothing back of what was just saved", async () => {
  const page = await open(bare);
  await listed(page);
  await page.draw(strokes(1));
  await page.press("fg-as", "Island");
  expect(await page.until(() => line(page) === "In your account")).toBe(true);
  const d = (await signer.find(indexSlot))!, old = account.db.get(d)!;
  await page.draw(strokes(2));
  await page.press("fg-save");
  expect(await page.until(() => page.said.filter((s) => s.startsWith("Saved")).length === 2 && line(page) === "In your account"), page.said.join(" | ")).toBe(true);
  account.db.set(d, old);
  await page.press("fg-refresh");
  await listed(page);
  expect(line(page)).toBe("In your account");
}, 40_000);

/* The account alone, without the page. */
async function drawing(seed: number, parent?: Document): Promise<Document> {
  const recipe = newRecipe(seed);
  return { recipe, info: { seed, count: 0, name: "Island", date: Date.now() + seed, thumb: thumbnail([]), root: await stateRoot(recipe), parent: parent?.info.root ?? null, world: parent?.info.world ?? id() } };
}
function cloud(before?: (name: string) => void) {
  signer.state = "unlocked";
  const c = new Cloud({ ...signer, state: "unlocked", async save(name, data) { before?.(name); return signer.save(name, data); } });
  c.waits = [0];
  c.lateYes = 0;
  return c;
}

test("a save is only confirmed once it can be opened again, and goes on where it was", async () => {
  const doc = await drawing(2), store = memory().store;
  let loses = true;
  const c = cloud((name) => { if (loses && name === indexSlot) for (const [d, e] of account.db) if (slotOf(e).endsWith("-1")) account.db.delete(d); });
  c.most.chars = 300;
  c.unsent = new Unsent(store, "sending");
  await expect(c.save(doc, [])).rejects.toBeInstanceOf(Late);
  expect(c.unsent.of(doc.info.world)?.info.root).toBe(doc.info.root);
  loses = false;
  const [row] = await c.save(doc, []);
  expect(await cloud().exact(row!.event!)).toEqual(doc);
  expect(c.unsent.of(doc.info.world)).toBeUndefined();
});

test("bringing a world back can stop before the list, and still brings its whole history the next time", async () => {
  const a = await drawing(2), b = await drawing(3, a), world = a.info.world, rows = await cloud().save(b, await cloud().save(a, []));
  await cloud().remove(world, rows);
  const first = cloud((name) => { if (name === indexSlot) first.stop(); });
  await expect(first.restore(world)).rejects.toBeInstanceOf(Late);
  expect((await cloud().restore(world)).map((r) => r.seed)).toEqual([3, 2]);
  // The next save writes over what was kept for it.
  await cloud().save(await drawing(4, b), await cloud().index());
  expect(JSON.parse(account.read(slot(world))!).rows).toBeUndefined();
});

test("a slower relay with a newer list is still heard", async () => {
  const a = await drawing(2), rows = await cloud().save(a, []), d = (await signer.find(indexSlot))!, old = account.db.get(d)!;
  await cloud().save(await drawing(3, a), rows);
  const now = account.db.get(d)!, heard: [number[], number][] = [];
  expect(getTagValue(now, "d")).toBe(d);
  const c = new Cloud({ ...signer, state: "unlocked" }, (async (urls: string[], f: { "#d"?: string[] }) => {
    const slow = urls.some((u) => u.includes("bitblocks"));
    if (slow && f["#d"]?.includes(d)) await new Promise((r) => setTimeout(r, 1500));
    return { relays: Object.fromEntries(urls.map((u) => [u, "eose"])), events: !f["#d"]?.includes(d) ? [] : [slow ? now : old] };
  }) as never);
  c.heard = (list, at) => void heard.push([list.map((r) => r.seed), at]);
  expect((await c.index()).map((r) => r.seed)).toEqual([2]);
  await vi.waitFor(() => expect(heard).toEqual([[[2], old.created_at], [[3, 2], now.created_at]]), 5000);
}, 15_000);
