import { afterEach, describe, expect, test, vi } from "vitest";
import { finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent } from "@nswp/core";
import { Cloud, storageSize, type Going } from "../src/cloud.js";
import { id, MAX_BYTES, pack, thumbnail, unpack, type Document, type Entry } from "../src/library.js";
import { Full, Late, nextUp, notSent, overtaken, readStayed, Round, saysFull, Signings, stayedHere, unconfirmed, Unsent, versionOf } from "../src/sending.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

const origin = "https://forge.bitblocks.network", key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key);
const conversationKey = getConversationKey(key, pubkey), at = (slot: string) => saveAddress(conversationKey, origin, slot);
let clock = 1800000000;
afterEach(() => vi.useRealTimers());

/** An account whose relay can lose or hide some of what it is sent; the browser's storage lives on from page to page. */
function setup() {
  const db = new Map<string, NostrEvent>(), kept = new Map<string, string>(), signed: string[] = [];
  const net = { db, signed, sent: 0, lose: (_: string) => false, hide: (_: string) => false, refuse: () => false, answer: "error: slow" };
  const say = (urls: string[], s: string) => ({ relays: Object.fromEntries(urls.map((u) => [u, s])) });
  const slotOf = (e: NostrEvent) => openSave(e, { conversationKey, world: origin, pubkey })!.slot;
  const signer = {
    state: "unlocked" as const, pubkey, guest: false, device: false, sign: async () => null,
    find: async (slot: string) => at(slot),
    open: async (e: NostrEvent) => openSave(e, { conversationKey, world: origin, pubkey }),
    save: async (slot: string, data: string) => {
      if (net.refuse()) return null;
      signed.push(slot);
      return finalizeEvent(sealSave({ conversationKey, world: origin, slot, data, now: ++clock })!, key);
    },
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter;
    return { ...say(urls, "eose"), events: [...db.values()].filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) &&
      (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)) && !net.hide(slotOf(e))) };
  };
  const publish = async (urls: string[], e: NostrEvent) => {
    net.sent++;
    if (net.lose(slotOf(e))) return say(urls, net.answer);
    db.set(getTagValue(e, "d")!, e);
    return say(urls, "ok");
  };
  const unsent = new Unsent({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }, "sending");
  /** A page opened anew. */
  const page = () => {
    const c = new Cloud(signer, query, publish);
    c.waits = [0, 1, 1, 1];
    c.lateYes = 20;
    c.unsent = unsent;
    c.signings = new Signings({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) }, "signed");
    return c;
  };
  return { net, page, unsent, signer, query, publish };
}
/** A world of about this many pieces: seeds don't pack, so many plants at odd places do it. */
async function world(plants: number, from?: Document, seed = 1): Promise<Document> {
  const recipe = newRecipe(seed), s = (recipe.studio = studio());
  let n = seed * 7919;
  const next = () => (n = (n * 48271) % 2147483647);
  s.plants = Array.from({ length: plants }, () => ({ kind: "grass" as const, x: (next() % 60000) - 30000, z: (next() % 60000) - 30000, scale: 80 + (next() % 40) }));
  const doc = { recipe: normalize(recipe), info: { world: from?.info.world ?? id(), root: await stateRoot(recipe), name: "Large", seed, parent: from?.info.root ?? null, date: ++clock * 1000, thumb: thumbnail([]), count: 0 } };
  return doc;
}
const howMany = async (doc: Document) => (await storageSize(doc)).parts;
const pieces = (signed: string[]) => signed.filter((s) => s.startsWith("fg-v-"));

test("the worlds here are as large as they say", async () => {
  expect(await Promise.all([10, 4000, 8000].map(async (n) => howMany(await world(n))))).toEqual([1, 2, 4]);
});

test("a piece no relay took is sent again by itself, and signed only once", async () => {
  const { net, page } = setup(), doc = await world(4000);
  let lost = 0;
  net.lose = (slot) => /-1$/.test(slot) && ++lost < 3;
  const rows = await page().save(doc, []);
  expect(lost).toBe(3);
  expect(pieces(net.signed).filter((s) => s.endsWith("-1"))).toHaveLength(1);
  expect(await page().exact(rows[0]!.event!)).toEqual(doc);
});

test("a save cut off in the middle goes on, on a new page too, and keeps what had arrived", async () => {
  const { net, page, unsent } = setup(), doc = await world(8000);
  net.lose = (slot) => /-2$/.test(slot);
  await expect(page().save(doc, [])).rejects.toBeInstanceOf(Late);
  const before = pieces(net.signed).length, first = net.signed.find((s) => s.endsWith("-1"))!;
  expect(unsent.of(doc.info.world)!.ids.filter(Boolean)).toHaveLength(1);
  net.lose = () => false;
  // Pressed again later: the same drawing under a later date.
  const told: Going[] = [], again = page();
  again.told = (g) => told.push(g);
  // What had arrived before gets no late yes any more: nobody waits for one.
  again.lateYes = 5000;
  const from = performance.now(), rows = await again.save({ ...doc, info: { ...doc.info, date: doc.info.date + 60000 } }, []);
  expect(performance.now() - from).toBeLessThan(3000);
  expect(again.thin!.length).toBeGreaterThan(0);
  expect(net.signed.filter((s) => s === first)).toHaveLength(1);
  expect(pieces(net.signed).length).toBeLessThan(before + 4);
  expect(told[0]!.done).toBe(0);
  expect(told.at(-1)).toEqual({ done: told[0]!.of, of: told[0]!.of });
  expect((await page().exact(rows[0]!.event!)).recipe).toEqual(doc.recipe);
  expect(unsent.all()).toEqual([]);
});

test("a changed drawing never uses the pieces of the one before", async () => {
  const { net, page } = setup(), doc = await world(4000);
  net.lose = (slot) => /^fg-v-[0-9a-f]{24}$/.test(slot);
  await expect(page().save(doc, [])).rejects.toBeInstanceOf(Late);
  net.lose = () => false;
  const next = { ...await world(4000, undefined, 2) };
  next.info = { ...next.info, world: doc.info.world };
  const rows = await page().save(next, []);
  expect(await page().exact(rows[0]!.event!)).toEqual(next);
});

test("cut off after the world's own save: the next version is taken, and the one before stands in the list", async () => {
  const { net, page } = setup(), first = await world(10), rows = await page().save(first, []);
  const second = await world(12, first, 2);
  net.lose = (slot) => slot === "forge-library-v1";
  await expect(page().save(second, rows)).rejects.toBeInstanceOf(Late);
  net.lose = () => false;
  // Kept here only, as far as this device knows; then drawn on.
  const local: Entry[] = [{ ...second.info }, ...rows], third = await world(14, first, 3), over = unconfirmed(local, local[0]);
  expect(over).toEqual([second.info.root]);
  const all = await page().save(third, local, over);
  expect(all.map((r) => r.root)).toEqual([third.info.root, second.info.root, first.info.root]);
  expect(await page().exact(all[1]!.event!)).toEqual(second);
});

test("the same press again after that writes the list and no piece", async () => {
  const { net, page } = setup(), doc = await world(10);
  net.lose = (slot) => slot === "forge-library-v1";
  await expect(page().save(doc, [])).rejects.toBeInstanceOf(Late);
  net.lose = () => false;
  net.signed.length = 0;
  const rows = await page().save(doc, []);
  expect(net.signed).toEqual(["forge-library-v1"]);
  expect(rows[0]!.root).toBe(doc.info.root);
});

test("another device's newer version still stops it", async () => {
  const { page } = setup(), first = await world(10), rows = await page().save(first, []);
  await page().save(await world(12, first, 2), rows);
  await expect(page().save(await world(14, first, 3), rows, [])).rejects.toThrow(/Another device|Newer version/);
});

test("more presses than BitLogin takes in a minute: it waits and goes on", async () => {
  vi.useFakeTimers({ now: Date.now(), toFake: ["Date", "setTimeout"] });
  const { net, page } = setup(), took: number[] = [];
  // As the signer counts: six in any minute.
  net.refuse = () => { const now = Date.now(); if (took.filter((t) => now - t < 60000).length >= 6) return true; took.push(now); return false; };
  const doc = await world(4000), a = page(), one = a.save(doc, []);
  await vi.runAllTimersAsync();
  const rows = await one, told: Going[] = [], b = page(), doc2 = await world(4000, doc, 2);
  b.told = (g) => told.push(g);
  const two = b.save(doc2, rows);
  let over = false;
  two.then(() => (over = true), () => (over = true));
  while (!over) { await vi.advanceTimersByTimeAsync(told.at(-1)?.wait ? 1000 : 1); await new Promise((r) => setImmediate(r)); }
  expect((await two)[0]!.root).toBe(doc2.info.root);
  expect(told.some((g) => (g.wait ?? 0) > 0 && g.wait! <= 62)).toBe(true);
});

test("refused for another reason, nobody waits", async () => {
  const { net, page } = setup();
  net.refuse = () => true;
  await expect(page().save(await world(10), [])).rejects.toThrow(/unavailable/);
});

test("damaged notes of unfinished saves are left out", () => {
  const store = new Map([["k", JSON.stringify([{ info: {} }, 3, null])]]);
  const u = new Unsent({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) }, "k");
  expect(u.all()).toEqual([]);
  store.set("k", "{");
  expect(u.all()).toEqual([]);
});

/** As many plants as a world can hold: more pieces than an account took before. */
const large = (from?: Document, seed = 1) => world(16384, from, seed);

test("a large world, cut off at the sixth piece: the save before stays whole on every device, and only what is missing is sent", async () => {
  const { net, page, unsent } = setup(), first = await large(), size = (await howMany(first))!;
  expect(size).toBeGreaterThan(6);
  const rows = await page().save(first, []), second = await large(first, 2);
  net.lose = (slot) => /-6$/.test(slot);
  await expect(page().save(second, rows)).rejects.toBeInstanceOf(Late);
  expect(unsent.of(first.info.world)!.ids.filter(Boolean)).toHaveLength(5);
  // Another device sees the one before, all of it, and nothing of this one.
  const other = await page().index();
  expect(other.map((r) => r.root)).toEqual([first.info.root]);
  expect(await page().exact(other[0]!.event!)).toEqual(first);
  net.lose = () => false;
  net.signed.length = 0;
  net.sent = 0;
  const all = await page().save(second, rows);
  // The sixth was signed before and only lost: it is sent again as it is. Then the first piece, the world's own save and the list.
  expect(pieces(net.signed)).toHaveLength(size - 6);
  expect(net.sent).toBe(size - 5 + 2);
  expect(await page().exact(all[0]!.event!)).toEqual(second);
});

test("BitLogin's hour is full: it says when it goes on, on a new page too, and then sends only the rest", async () => {
  vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
  const { net, page, unsent } = setup(), took: number[] = [];
  net.refuse = () => { const now = Date.now(); if (took.filter((t) => now - t < 3600_000).length >= 60) return true; took.push(now); return false; };
  const start = Date.now(), log = page().signings!;
  for (let i = 0; i < 57; i++) { took.push(start - 600_000 + i); log.add(start - 600_000 + i); }
  const doc = await large(), size = (await howMany(doc))!, late = await page().save(doc, []).catch((e) => e);
  expect(late).toBeInstanceOf(Late);
  expect(late.after - start).toBeGreaterThan(2990_000);
  expect(late.after - start).toBeLessThan(3010_000);
  expect(unsent.of(doc.info.world)!.ids.filter(Boolean)).toHaveLength(3);
  expect(((await page().save(doc, []).catch((e) => e)) as Late).after).toBe(late.after);
  vi.setSystemTime(late.after);
  net.signed.length = 0;
  const rows = await page().save(doc, []);
  expect(pieces(net.signed)).toHaveLength(size - 3);
  expect(rows[0]!.root).toBe(doc.info.root);
});

test("stopped for something else: it ends at once, and goes on where it was", async () => {
  const { net, page } = setup(), doc = await world(8000), one = page();
  one.told = (g) => { if (g.done === 2) one.stop(); };
  await expect(one.save(doc, [])).rejects.toBeInstanceOf(Late);
  const before = [...net.signed];
  const rows = await page().save(doc, []);
  expect(net.signed.filter((s) => before.includes(s))).toEqual(before);
  expect(rows[0]!.root).toBe(doc.info.root);
});

test("saved again while the one before is on its way: that one is finished, then the new one", async () => {
  const { page, unsent } = setup(), first = await world(4000), second = await world(4000, undefined, 2);
  second.info = { ...second.info, world: first.info.world };
  const { world: w, root } = first.info, next = { info: second.info, over: [root] };
  unsent.want({ info: first.info, over: [] });
  const c = page();
  // Pressed once the first piece is there.
  c.told = (g) => { if (g.done === 1) unsent.want(next, root); };
  const rows = await c.save(first, []);
  expect(rows[0]!.root).toBe(root);
  expect(unsent.of(w)).toMatchObject({ ...next, ids: [] });
  const all = await page().save(second, rows, unsent.of(w)!.over);
  expect(all.map((r) => r.root)).toEqual([second.info.root, root]);
  expect(unsent.all()).toEqual([]);
  // The world was deleted: neither goes on.
  unsent.want({ info: first.info, over: [] });
  unsent.want(next, root);
  unsent.drop(w, true);
  expect(unsent.all()).toEqual([]);
  // None is on its way: the newer one takes its place.
  unsent.want({ info: first.info, over: [] });
  unsent.want(next);
  expect(unsent.all().map((s) => [s.info.root, s.then])).toEqual([[second.info.root, undefined]]);
});

test("a world is written in up to 48 pieces and read again, and no more", async () => {
  const { net, page } = setup(), doc = await world(8000), c = page(), length = (await storageSize(doc)).encoded;
  c.most = { parts: 47, chars: Math.ceil(length / 48) };
  await expect(c.save(doc, [])).rejects.toThrow("Too large for your account");
  c.most.parts = 48;
  // Asked for a few at a time: a relay answers only so many questions at once.
  const rows = await c.save(doc, []);
  expect(pieces(net.signed)).toHaveLength(48);
  expect(await page().exact(rows[0]!.event!)).toEqual(doc);
  c.most = { parts: 60, chars: Math.ceil(length / 49) };
  const more = await world(8000, doc, 2);
  c.most.chars = Math.ceil((await storageSize(more)).encoded / 49);
  net.signed.length = 0;
  c.signings = undefined;
  // One piece too many: nothing could open it, so it isn't called saved.
  await expect(c.save(more, rows)).rejects.toThrow("Your relays don't show all of this save yet.");
  const next = await page().index();
  expect(next[0]!.root).toBe(more.info.root);
  await expect(page().exact(next[0]!.event!)).rejects.toThrow("not an editable Forge revision");
});

test("a world of the full file size can be unpacked where nothing in it packs", async () => {
  const noise = new Uint8Array(MAX_BYTES);
  for (let i = 0; i < noise.length; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536));
  // As eroded land and pictures stand in a world's file.
  const text = Uint8Array.from(noise, (n) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charCodeAt(n & 63)), packed = await pack(text);
  expect(packed.length).toBeGreaterThan(MAX_BYTES);
  expect(Math.ceil(packed.length / 30500)).toBeLessThanOrEqual(48);
  expect(Buffer.compare(await unpack(packed), text)).toBe(0);
});

test("no room in the account: it says so at once and asks again in an hour, and one relay with room is enough", async () => {
  const { net, page, unsent } = setup(), doc = await world(4000);
  net.answer = "rejected: restricted: your 5 MB on BitRelay is full. Delete old records at https://relay.test/account";
  net.lose = () => true;
  const got = await page().save(doc, []).then(() => null, (e: unknown) => e as Late);
  expect(got).toBeInstanceOf(Full);
  expect(got!.after! - Date.now()).toBeGreaterThan(3500_000);
  expect(unsent.of(doc.info.world)).toBeTruthy();
  net.lose = () => false;
  expect((await page().save(doc, []))[0]!.root).toBe(doc.info.root);
  expect(["restricted: storage-full", "restricted: the relay is full; we're adding room", "blocked: quota exceeded"].every(saysFull)).toBe(true);
  expect(["ok", "error: slow", "rate-limited: too many notes", "restricted: sign in first", "error: not sent"].some(saysFull)).toBe(false);
});

test("an old note never wins over a newer save, and what was kept without a press is no save", async () => {
  const { unsent } = setup(), first = await world(3), w = first.info.world;
  const later = (from: Document, n: number, more: object = {}) => ({ ...from.info, root: String(n).repeat(64), parent: from.info.root, date: from.info.date + n * 1000, ...more });
  unsent.want({ info: first.info, over: [] });
  const note = () => unsent.of(w)!;
  expect(overtaken(note(), [first.info, { ...later(first, 1), world: id() }])).toBe(false);
  // Saved here while the note couldn't be written, or on another device.
  expect(overtaken(note(), [first.info, later(first, 1)])).toBe(true);
  expect(overtaken(note(), [later(first, 1, { event: "e".repeat(64), address: "a".repeat(64) })])).toBe(true);
  // Kept by itself when another world was opened: the save before it still goes, also after its first pieces were noted.
  unsent.draft(w, "1".repeat(64));
  unsent.put({ info: first.info, over: [], ids: [null, "e".repeat(64)], base: "fg-v-" + id(), sum: "f".repeat(64) });
  expect(overtaken(note(), [first.info, later(first, 1)])).toBe(false);
  expect(overtaken(note(), [first.info, later(first, 1), later(first, 2)])).toBe(true);
  // The one it was made from came from a device whose clock is ahead.
  unsent.want({ info: { ...first.info, parent: "7".repeat(64) }, over: [] });
  unsent.drop(w);
  unsent.want({ info: { ...first.info, parent: "7".repeat(64) }, over: [] });
  const ahead = [later(first, 7, { event: "e".repeat(64), address: "a".repeat(64) }), later(first, 6)];
  expect(overtaken(note(), ahead)).toBe(false);
  expect(overtaken(note(), [...ahead, later(first, 8)])).toBe(true);
  // One saved while the other was on its way.
  unsent.drop(w);
  unsent.want({ info: first.info, over: [] });
  unsent.want({ info: later(first, 3), over: [] }, first.info.root);
  expect([overtaken(note(), [first.info, later(first, 2), later(first, 3)]), overtaken(note(), [later(first, 4)])]).toEqual([false, true]);
});

test("a save that stayed here is told while it is only here and the account has a newer one", async () => {
  const [a, b] = await Promise.all([1, 2].map(async (n) => (await world(n, undefined, n)).info)), sent = { event: "e".repeat(64), address: "a".repeat(64) };
  const newer = { ...a!, root: "1".repeat(64), date: a!.date + 5000, ...sent }, told = [[a!.world, a!.root], [b!.world, b!.root]] as [string, string][];
  // b: the account has nothing of that world, so it isn't one that stayed behind another.
  expect(stayedHere(told, [a!, b!], [a!, b!, newer])).toEqual([a]);
  // In the account after all, deleted, or its drawing no longer listed here.
  expect(stayedHere(told, [a!], [{ ...a!, ...sent }, newer])).toEqual([]);
  expect([stayedHere(told, [a!], []), stayedHere(told, [], [newer])]).toEqual([[], []]);
  expect(readStayed(JSON.stringify([...told, ["x", 1], null]))).toEqual(told);
  expect([readStayed(null), readStayed("{"), readStayed("{}")]).toEqual([[], [], []]);
});

test("a device that keeps nothing says so", async () => {
  const doc = await world(3), closed = new Unsent({ getItem: () => null, setItem: () => { throw Error("full"); }, removeItem: () => {} }, "sending");
  expect([closed.want({ info: doc.info, over: [] }), setup().unsent.want({ info: doc.info, over: [] })]).toEqual([false, true]);
});

test("worlds whose newest version never got to the account are found, one each", async () => {
  const { unsent } = setup(), [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(async (n) => (await world(n, undefined, n)).info));
  const sent = { event: "e".repeat(64), address: "a".repeat(64) }, older = { ...a!, root: "1".repeat(64), date: a!.date - 5000 };
  // a: twice here, never sent. b: newer in the account. c: on its way. d: known from elsewhere only.
  const here = [a!, older, b!, c!], all = [...here, { ...b!, root: "2".repeat(64), date: b!.date + 5000, ...sent }, d!];
  unsent.want({ info: c!, over: [] });
  expect(notSent(here, all, unsent.all())).toEqual([a]);
  expect(notSent(here, all, [])).toEqual([c, a]);
});

describe("several worlds with one press", () => {
  const world = (i: number) => i.toString(16).padStart(24, "0"), root = (i: number) => i.toString(16).padStart(64, "0");
  const rows = Array.from({ length: 20 }, (_, i) => ({ world: world(i + 1), root: root(i >> 1), name: "World " + (i + 1), date: 1000 + i, thumb: "A".repeat(192), seed: 1, count: 1, parent: null }));
  const noted = () => {
    const m = new Map<string, string>(), list = new Unsent({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }, "sending");
    for (const r of notSent(rows, rows, [])) list.want({ info: r, over: [] });
    return list;
  };

  test("sends all twenty, the newest first", () => {
    const list = noted(), order: string[] = [];
    for (let next; (next = nextUp(list.all(), new Map()).next); list.drop(next.info.world)) order.push(next.info.name);
    expect(order).toEqual(rows.map((r) => r.name).reverse());
  });
  test("lets the others go on where one has no room, and comes back to it", () => {
    const list = noted(), full = new Map([[versionOf(rows[19]), 5000], [versionOf(rows[17]), 4000]]);
    expect(nextUp(list.all(), full, 1).next?.info.name).toBe("World 19");
    list.drop(world(19));
    expect(nextUp(list.all(), full, 1).next?.info.name).toBe("World 17");
    for (let i = 1; i <= 17; i++) list.drop(world(i));
    expect(nextUp(list.all(), full, 1)).toEqual({ at: 4000 });
    expect(nextUp(list.all(), full, 4000).next?.info.name).toBe("World 18");
    expect(nextUp([], full, 1)).toEqual({});
  });
  test("says how many got in, and names the others", () => {
    const round = new Round(rows);
    for (let i = 20; i > 8; i--) expect(round.heard(world(i), "in")).toBe(true);
    expect(round.heard(world(99), "in")).toBe(false);
    expect([round.count, round.over]).toEqual(["12 of 20 worlds are in your account.", false]);
    round.heard(world(8), "public");
    for (const i of [7, 6, 5, 4]) round.heard(world(i), "full");
    round.heard(world(3), "failed");
    round.heard(world(2), "gone");
    round.heard(world(1), "in");
    expect([round.over, round.done]).toEqual([true, false]);
    expect(round.words).toBe("14 of 19 worlds are in your account. Only public relays have World 8. No room for World 7, World 6, World 5 and 1 more yet, the Forge tries again later. Not saved: World 3.");
    for (const i of [7, 6, 5, 4]) round.heard(world(i), "in");
    const other = new Round(rows.slice(0, 2));
    other.heard(world(1), "stayed");
    other.heard(world(2), "in");
    expect([other.done, other.words]).toEqual([true, "1 of 2 worlds is in your account. Another device saved a newer version of World 1. Yours stayed on this device."]);
    expect([round.done, round.words]).toEqual([true, "18 of 19 worlds are in your account. Only public relays have World 8. Not saved: World 3."]);
  });
});
