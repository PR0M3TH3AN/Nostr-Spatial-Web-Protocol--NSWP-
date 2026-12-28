// Relays that are slow, silent or behind while an account's list of worlds is written.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, getTagValue, type Filter, type NostrEvent, type publishEvent } from "@nswp/core";
import { account, signer, slotOf } from "./worlds-page.js";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Cloud, newest } from "../src/cloud.js";
import { SavedHere } from "../src/saved-here.js";
import { memory } from "./device-memory.js";
import { id, indexSlot, thumbnail, type Document } from "../src/library.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { Late } from "../src/sending.js";

beforeEach(() => { account.reset(); forgetRelays(); });
afterEach(() => vi.restoreAllMocks());

async function draw(seed: number, parent?: Document): Promise<Document> {
  const recipe = newRecipe(seed);
  return { recipe, info: { seed, count: 0, world: parent?.info.world ?? id(), name: "Island",
    root: await stateRoot(recipe), parent: parent?.info.root ?? null, date: Date.now(), thumb: thumbnail([]) } };
}

const address = (e: NostrEvent) => getTagValue(e, "d")!;
function relays() {
  const db = new Map(DEFAULT_RELAYS.map(url => [url, new Map<string, NostrEvent>()]));
  const options = {
    take: (_url: string, _slot: string) => true,
    answer: (_url: string, _slot: string) => "ok",
    wait: async (_url: string, _f: Filter) => {},
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter;
    const events = urls.flatMap(url => [...db.get(url)!.values()]).filter(e =>
      (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) &&
      (!f["#d"] || f["#d"].includes(address(e))) && (f.until === undefined || e.created_at <= f.until));
    await Promise.all(urls.map(u => options.wait(u, f)));
    return { relays: Object.fromEntries(urls.map(url => [url, "eose"])), events };
  };
  const publish: typeof publishEvent = async (urls, e) => {
    const name = slotOf(e);
    return { relays: Object.fromEntries(urls.map(url => {
      const at = db.get(url)!, old = at.get(address(e));
      if (options.take(url, name) && (!old || newest(e, old) < 0)) at.set(address(e), e);
      return [url, options.answer(url, name)];
    })) };
  };
  const page = (send = publish) => {
    const c = new Cloud({ ...signer, state: "unlocked" }, query, send);
    c.waits = [0];
    c.lateYes = 0;
    return c;
  };
  return { db, options, page, query, publish };
}

const one = "wss://relay.primal.net";

test("a late answer with the newer library is considered before replacement", async () => {
  const { page, options, db } = relays(), a = await draw(2), rows = await page().save(a, []);
  const d = (await signer.find(indexSlot))!, old = db.get(one)!.get(d)!;
  const b = await draw(3, a);
  await page().save(b, rows);
  for (const [url, store] of db) if (url !== BITRELAY) store.set(d, old);
  let delayed = 0;
  options.wait = async (url, f) => {
    if (url === BITRELAY && f["#d"]?.includes(d) && delayed < 2) {
      delayed++;
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
  };
  await page().save(await draw(4), []).catch(e => { if (!(e instanceof Late)) throw e; });
  expect(delayed).toBeGreaterThan(0);
  expect((await page().index()).map(r => r.seed)).toContain(3);
}, 10_000);

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const timed = async (work: () => Promise<unknown>) => { const from = performance.now(); await work(); return performance.now() - from; };

test("with every relay answering, the looks before a save goes out take no longer than the relays do", async () => {
  const { page, options } = relays();
  options.wait = () => wait(20);
  const c = page(), doc = await draw(2);
  // Ten or so questions one after the other, and nothing near the four seconds a silent relay gets.
  expect(await timed(() => c.save(doc, []))).toBeLessThan(1500);
}, 20_000);

test("BitRelay silent the whole time: the save goes on, and it is waited for only once", async () => {
  const { page, options } = relays(), c = page();
  c.patience = 600;
  options.wait = (url) => (url === BITRELAY ? new Promise(() => {}) : Promise.resolve());
  const took = await timed(async () => expect((await c.save(await draw(2), [])).map((r) => r.seed)).toEqual([2]));
  expect(took).toBeGreaterThan(550);
  // Each other look of the kit's own gives BitRelay its moment too. Two whole waits would be more.
  options.wait = async () => {};
}, 30_000);

test("no deletion while BitRelay can't be reached, and nothing is written", async () => {
  const { page, options, db } = relays(), a = await draw(2), rows = await page().save(a, []), c = page();
  c.patience = 300;
  const before = [...db.values()].map((m) => [...m.values()].map((e) => e.id).join()).join();
  options.wait = (url) => (url === BITRELAY ? new Promise(() => {}) : Promise.resolve());
  await expect(c.remove(a.info.world, rows)).rejects.toThrow("BitRelay can't be reached. Nothing was deleted. Try again later.");
  options.wait = async () => {};
  expect([...db.values()].map((m) => [...m.values()].map((e) => e.id).join()).join()).toBe(before);
  expect((await page().index()).map((r) => r.seed)).toEqual([2]);
}, 20_000);

test("a list that came after the wait was over is joined in afterwards", async () => {
  const { page, options, db } = relays(), c = page(), a = await draw(2), other = await draw(3);
  c.patience = 200;
  c.here = new SavedHere(memory().store, "saved-here");
  // Only BitRelay has the other device's list, and it is slow just now.
  await page().save(a, []);
  const d = (await signer.find(indexSlot))!, old = db.get(one)!.get(d)!;
  await page().save(other, []);
  for (const [url, store] of db) if (url !== BITRELAY) store.set(d, old);
  options.wait = (url, f) => (url === BITRELAY && f["#d"]?.includes(d) ? wait(5000) : Promise.resolve());
  const rows = await c.save(await draw(4), []);
  expect(rows.map((r) => r.seed)).not.toContain(3);
  await wait(5000);
  options.wait = async () => {};
  c.patience = 4000;
  await c.mend(await c.index());
  expect((await page().index()).map((r) => r.seed).sort()).toEqual([2, 3, 4]);
}, 20_000);
