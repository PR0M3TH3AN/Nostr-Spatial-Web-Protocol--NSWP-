import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent } from "@nswp/core";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Cloud } from "../src/cloud.js";
import { id, indexSlot, Library, packIndex, thumbnail, unpackShelf, type Document, type Entry } from "../src/library.js";
import { allThatMayGo, mayGo, none, olderSlot, packOlder, roomQuestion, thisDevice, unpackOlder, type Older } from "../src/older.js";
import { Full, saysFull, saysToday, Signings, Today, Unsent } from "../src/sending.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";

const origin = "https://forge.bitblocks.network", DAY = 86400_000, noon = new Date(2027, 0, 20, 12).getTime();
let clock = 1800000000, now = noon;
beforeEach(() => { forgetRelays(); now = noon; vi.spyOn(Date, "now").mockImplementation(() => now); });
afterEach(() => void vi.restoreAllMocks());

/** An account on several relays, each with its own copy: like BitRelay, the newest save of an address stays. */
function setup() {
  const key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey);
  const at = (slot: string) => saveAddress(conversationKey, origin, slot), read = (e: NostrEvent) => openSave(e, { conversationKey, world: origin, pubkey });
  const db = new Map(DEFAULT_RELAYS.map((r) => [r, new Map<string, NostrEvent>()]));
  const net = { signed: [] as string[], silent: new Set<string>(), refuse: (_relay: string, _slot: string, _isNew: boolean): string | undefined => undefined };
  const signer = {
    state: "unlocked" as const, pubkey, guest: false, device: false, sign: async () => null, find: async (slot: string) => at(slot), open: async (e: NostrEvent) => read(e),
    save: async (slot: string, data: string) => (net.signed.push(slot), finalizeEvent(sealSave({ conversationKey, world: origin, slot, data, now: ++clock })!, key)),
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter, answering = urls.filter((u) => db.has(u) && !net.silent.has(u));
    const events = answering.flatMap((u) => [...db.get(u)!.values()]).filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)));
    return { relays: Object.fromEntries(urls.map((u) => [u, answering.includes(u) ? "eose" : "timeout"])), events: [...new Map(events.map((e) => [e.id, e])).values()] };
  };
  const publish = async (urls: string[], e: NostrEvent) => {
    const relays: Record<string, string> = {}, d = getTagValue(e, "d")!;
    for (const u of urls) {
      const all = db.get(u), old = all?.get(d);
      const no = !all || net.silent.has(u) ? "timeout" : net.refuse(u, read(e)!.slot, !old);
      relays[u] = no ?? "ok";
      if (!no && (!old || old.created_at < e.created_at)) all!.set(d, e);
    }
    return { relays };
  };
  /** A device: what it keeps lives on from page to page. */
  const device = () => {
    const kept = new Map<string, string>(), used: string[] = [], me = id();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    return (chars?: number) => {
      const c = new Cloud(signer, query, publish);
      c.waits = [0, 1, 1];
      c.unsent = new Unsent(store, "sending");
      c.signings = new Signings(undefined);
      c.device = { id: me, used: () => used, use: (s) => used.push(s) };
      if (chars) c.most = { parts: 48, chars };
      return c;
    };
  };
  const held = (relay: string, slot: string) => db.get(relay)!.get(at(slot));
  const put = async (slot: string, data: string) => { const e = await signer.save(slot, data); for (const all of db.values()) all.set(at(slot), e); };
  const older = async (relay = BITRELAY): Promise<Older> => unpackOlder(read(held(relay, olderSlot)!)!.data);
  return { net, db, device, held, put, older, read, listed: async (relay = BITRELAY) => (await unpackShelf(read(held(relay, indexSlot)!)!.data)).rows };
}
let seed = 0;
async function draw(from?: Document, date = now): Promise<Document> {
  const recipe = newRecipe(++seed);
  return { recipe, info: { world: from?.info.world ?? id(), root: await stateRoot(recipe), name: "Island", seed, parent: from?.info.root ?? null, date, thumb: thumbnail([]), count: 0 } };
}
/** So many saves of one world, one a minute, and what each of them was. */
async function saves(c: () => Cloud, n: number, drawn: Map<string, Document>, from?: Document, known: Entry[] = []) {
  let last = from, rows = known;
  for (let i = 0; i < n; i++) {
    now += 60_000;
    last = await draw(last);
    drawn.set(last.info.root, last);
    rows = await c().save(last, rows);
  }
  return { last: last!, rows };
}
/** What must hold at any time: every version in the list opens, and is what was saved. */
async function whole(c: Cloud, drawn: Map<string, Document>) {
  const rows = await c.index();
  for (const r of rows) expect((await c.exact(r.event!)).recipe).toEqual(drawn.get(r.root)!.recipe);
  return rows;
}
const pieces = (signed: string[]) => signed.filter((s) => s.startsWith("fg-v-")), base = (s: string) => s.split("-")[2]!;

const entry = (n: number, date: number, world = "a".repeat(24)): Entry => ({ world, name: "Island", root: n.toString(16).padStart(64, "0"), date, seed: 1, count: 0, parent: null, thumb: thumbnail([]), event: n.toString(16).padStart(64, "e"), address: "d".repeat(64) });

test("the five newest stay, the last one of each of five earlier days, what was named, and what is open", () => {
  // Three a day for ten days; nine today.
  const rows = [...Array.from({ length: 9 }, (_, i) => entry(100 + i, noon - i * 60_000)), ...Array.from({ length: 30 }, (_, i) => entry(200 + i, noon - (1 + Math.floor(i / 3)) * DAY - (i % 3) * 60_000))];
  const going = mayGo(rows, none()), stay = rows.filter((r) => !going.includes(r)).map((r) => parseInt(r.root, 16));
  expect(stay).toEqual([100, 101, 102, 103, 104, 200, 203, 206, 209, 212]);
  const kept = { ...none(), kept: [{ event: going[3]!.event!, at: 1, name: "Before the storm" }] };
  expect(mayGo(rows, kept, new Set([going[5]!.root]))).toEqual(going.filter((_, i) => i !== 3 && i !== 5));
  // Named once, and no longer.
  expect(mayGo(rows, { ...none(), kept: [{ event: going[3]!.event!, at: 2, name: null }] })).toEqual(going);
  // Only on this device: not counted, and never let go. Two worlds are counted apart, and a save two rows share stays.
  expect(mayGo(rows.map(({ event, ...r }) => r), none())).toEqual([]);
  const other = rows.slice(0, 6).map((r, i) => entry(300 + i, r.date, "b".repeat(24)));
  expect(allThatMayGo([...rows, ...other], none())).toHaveLength(going.length + 1);
  expect(allThatMayGo([...rows, ...other.slice(0, 5), { ...other[5]!, event: going[0]!.event }], none())).toEqual(going.slice(1));
  expect(roomQuestion([going[0]!])).toContain("1 older version go? Island: 1.");
});

test("the list of older versions comes back as it was, and one that isn't understood lets nothing go", async () => {
  const o: Older = { agreed: 5, kept: [{ event: "a".repeat(64), at: 2, name: "Storm" }], gone: [{ event: "b".repeat(64), at: 3 }], free: [{ event: "b".repeat(64), base: "c".repeat(24), n: 7, by: "d".repeat(24), at: 3 }] };
  expect(await unpackOlder(await packOlder(o))).toEqual(o);
  await expect(unpackOlder("fg2:abc")).rejects.toThrow("Unknown list");
  await expect(unpackOlder(await packOlder({ ...o, free: [{ ...o.free[0]!, base: "x" }] }))).rejects.toThrow("Damaged list");
  const { put, device, net } = setup(), drawn = new Map(), a = device(), { rows, last } = await saves(a, 8, drawn);
  await put(olderSlot, "fg2:from a newer Forge");
  const c = a();
  expect(await c.wouldGo()).toEqual([]);
  await expect(c.makeRoom(new Set(rows.map((r) => r.event!)))).rejects.toThrow("Nothing was let go");
  net.signed.length = 0;
  await saves(a, 1, drawn, last, rows);
  expect(net.signed).not.toContain(olderSlot);
  expect(await whole(a(), drawn)).toHaveLength(9);
});

test("nothing goes before the owner says yes, and then only what was shown", async () => {
  const { device, net, older } = setup(), drawn = new Map(), a = device(), { rows, last } = await saves(a, 9, drawn);
  expect(net.signed).not.toContain(olderSlot);
  const shown = (await a().wouldGo()).map((r) => r.event!);
  expect(shown).toHaveLength(4);
  // Saved on another device between the question and the yes.
  const more = await saves(device(), 1, drawn, last, rows);
  now += 1000;
  expect(await a().makeRoom(new Set(shown))).toBe(4);
  const left = await whole(a(), drawn);
  expect(left.map((r) => r.root)).toEqual(more.rows.slice(0, 6).map((r) => r.root));
  expect((await older()).free).toHaveLength(4);
});

test("new saves stand where older ones stood, two minutes later at the earliest, and take no more room", async () => {
  const { device, net, db } = setup(), drawn = new Map(), a = device(), c = () => a(180), start = await saves(c, 12, drawn);
  await c().makeRoom(new Set((await c().wouldGo()).map((r) => r.event!)));
  net.signed.length = 0;
  let { last, rows } = { ...start, rows: await c().index() };
  const before = new Set(pieces([...db.get(BITRELAY)!.keys()].map(() => "")));
  expect(before.size).toBe(0);
  now += 30_000;
  const early = await draw(last);
  drawn.set(early.info.root, early);
  rows = await c().save(early, rows);
  const room = db.get(BITRELAY)!.size, old = new Set(pieces(net.signed).map(base));
  expect(old.size).toBe(1);
  ({ last, rows } = await saves(c, 14, drawn, early, rows));
  expect(db.get(BITRELAY)!.size - room).toBeLessThan(12);
  const left = await whole(c(), drawn);
  expect(left.length).toBeGreaterThanOrEqual(5);
  expect(left.length).toBeLessThanOrEqual(8);
  expect(left[0]!.root).toBe(last.info.root);
});

test("BitRelay silent, or behind the others, or most others silent: nothing is written over", async () => {
  const { device, net, db, held } = setup(), drawn = new Map(), a = device(), start = await saves(a, 12, drawn);
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  now += 10 * 60_000;
  const stood = new Set([...db.get(DEFAULT_RELAYS[1]!)!.keys()]);
  const fresh = async (rows: Entry[], from: Document) => {
    net.signed.length = 0;
    const got = await saves(a, 1, drawn, from, rows);
    const slot = pieces(net.signed)[0]!, e = held(DEFAULT_RELAYS[1]!, slot) ?? held(BITRELAY, slot)!;
    return { ...got, again: stood.has(getTagValue(e, "d")!) };
  };
  net.silent.add(BITRELAY);
  let next = await fresh(await a().index(), start.last);
  expect(next.again).toBe(false);
  net.silent.clear();
  // BitRelay is back with the list it had before: it says so itself, and the others know better.
  next = await fresh(next.rows, next.last);
  await whole(a(), drawn);
  for (const r of DEFAULT_RELAYS.slice(1, 4)) net.silent.add(r);
  now += 10 * 60_000;
  const third = await fresh(next.rows, next.last);
  expect(third.again).toBe(false);
  net.silent.clear();
  expect((await fresh(third.rows, third.last)).again).toBe(true);
  await whole(a(), drawn);
});

test("two devices that let go at once never write in the same place", async () => {
  const { device, net, older } = setup(), drawn = new Map(), a = device(), b = device(), start = await saves(a, 12, drawn);
  const shown = new Set((await a().wouldGo()).map((r) => r.event!));
  await Promise.all([a().makeRoom(shown), b().makeRoom(shown)]);
  const by = new Set((await older()).free.map((f) => f.by));
  expect(by.size).toBe(1);
  now += 5 * 60_000;
  const other = await draw(), mine = await draw(start.last);
  for (const d of [other, mine]) drawn.set(d.info.root, d);
  net.signed.length = 0;
  const rows = await a().index();
  await Promise.allSettled([a().save(mine, rows), b().save(other, rows)]);
  const bases = pieces(net.signed).map(base);
  expect(new Set(bases).size).toBe(bases.length);
  // Whoever lost the race for the list tries again.
  await a().save(mine, rows);
  await b().save(other, rows);
  const roots = (await whole(a(), drawn)).map((r) => r.root);
  expect(roots).toEqual(expect.arrayContaining([mine.info.root, other.info.root]));
});

test("a device with the old list saves, and an older Forge writes back what was let go: every version still opens", async () => {
  const { device, put, net } = setup(), drawn = new Map(), a = device(), b = device(), start = await saves(a, 12, drawn), old = start.rows;
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  now += 5 * 60_000;
  // The other device still shows all twelve.
  let { rows, last } = await saves(b, 1, drawn, start.last, old);
  expect(rows).toHaveLength(6);
  // An older Forge knows nothing of versions let go: it puts all it remembers into the list.
  await put(indexSlot, await packIndex([...rows, ...old.filter((r) => !rows.some((x) => x.event === r.event))]));
  net.signed.length = 0;
  ({ rows, last } = await saves(a, 1, drawn, last, rows));
  expect(rows.length).toBeLessThanOrEqual(7);
  now += 5 * 60_000;
  await saves(a, 6, drawn, last, rows);
  await whole(b(), drawn);
});

test("cut off while writing over: the versions in the list stay whole, and it goes on in the same place", async () => {
  const { device, net } = setup(), drawn = new Map(), a = device(), c = () => a(180), start = await saves(c, 12, drawn);
  await c().makeRoom(new Set((await c().wouldGo()).map((r) => r.event!)));
  now += 5 * 60_000;
  const doc = await draw(start.last), rows = await c().index();
  drawn.set(doc.info.root, doc);
  net.signed.length = 0;
  net.refuse = (_, slot) => (/-1$/.test(slot) ? "rejected: error: slow" : undefined);
  await expect(c().save(doc, rows)).rejects.toThrow();
  net.refuse = (_, slot) => (/^fg-v-[0-9a-f]{24}$/.test(slot) ? "rejected: error: slow" : undefined);
  await expect(c().save(doc, rows)).rejects.toThrow();
  expect(await whole(c(), drawn)).toHaveLength(5);
  net.refuse = () => undefined;
  now += 60 * 60_000;
  const all = await c().save(doc, rows);
  expect(new Set(pieces(net.signed).map(base)).size).toBe(1);
  expect(all[0]!.root).toBe(doc.info.root);
  await whole(c(), drawn);
});

test("free places nobody used for an hour go to the device that saves, and the first one keeps away from them", async () => {
  const { device, net, older } = setup(), drawn = new Map(), a = device(), b = device(), start = await saves(a, 14, drawn);
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  now += 2 * 60 * 60_000;
  let { rows, last } = await saves(b, 3, drawn, start.last, await b().index());
  expect(new Set((await older()).free.map((f) => f.by)).size).toBe(1);
  now += 5 * 60_000;
  net.signed.length = 0;
  ({ rows, last } = await saves(b, 1, drawn, last, rows));
  const taken = base(pieces(net.signed)[0]!);
  net.signed.length = 0;
  ({ rows } = await saves(a, 1, drawn, last, rows));
  expect(base(pieces(net.signed)[0]!)).not.toBe(taken);
  await whole(a(), drawn);
});

test("another device took the places over between the look and the writing: they are left alone", async () => {
  const { device, put, older } = setup(), drawn = new Map(), a = device(), b = device();
  await saves(a, 10, drawn);
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  now += 5 * 60_000;
  const c = a() as unknown as { index(): Promise<unknown>; room(n: number): Promise<unknown> };
  await c.index();
  expect(await c.room(1)).toBeTruthy();
  const all = await older();
  await put(olderSlot, await packOlder({ ...all, free: all.free.map((f) => ({ ...f, by: b().device!.id })) }));
  expect(await c.room(1)).toBeUndefined();
});

test("a named version stays, on every device, until its name is taken away", async () => {
  const { device } = setup(), drawn = new Map(), a = device(), b = device(), start = await saves(a, 9, drawn);
  const third = (await a().wouldGo())[1]!;
  await b().keep(third.event!, "Before the storm");
  const shown = (await a().wouldGo()).map((r) => r.event!);
  expect(shown).toHaveLength(3);
  // Shown before it was named: it stays all the same.
  await a().makeRoom(new Set([...shown, third.event!]));
  const { rows, last } = await saves(a, 6, drawn, start.last, await a().index());
  expect((await whole(a(), drawn)).some((r) => r.event === third.event)).toBe(true);
  await a().keep(third.event!, null);
  await saves(a, 3, drawn, last, rows);
  expect((await whole(b(), drawn)).some((r) => r.event === third.event)).toBe(false);
});

test("a full account: after the yes the save goes in the place of older ones, though BitRelay has no room for more", async () => {
  const { device, net, held } = setup(), drawn = new Map(), a = device(), start = await saves(a, 12, drawn);
  net.refuse = (relay, _slot, isNew) => (relay !== BITRELAY || isNew ? "rejected: restricted: your 2 MB on BitRelay is full. Delete old records" : undefined);
  const doc = await draw(start.last), rows = await a().index();
  drawn.set(doc.info.root, doc);
  let got = await a().save(doc, rows).then(() => null, (e: unknown) => e as Full);
  expect(got).toBeInstanceOf(Full);
  expect(got!.after! - now).toBeGreaterThan(50 * 60_000);
  // The list of older versions is a new save, and small: BitRelay has to have room for it once.
  const full = net.refuse;
  net.refuse = (relay, slot, isNew) => (slot === olderSlot ? undefined : full(relay, slot, isNew));
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  got = await a().save(doc, rows).then(() => null, (e: unknown) => e as Full);
  expect(got).toBeInstanceOf(Full);
  expect(got!.after! - now).toBeLessThan(3 * 60_000);
  now = got!.after!;
  const all = await a().save(doc, rows);
  expect(all[0]!.root).toBe(doc.info.root);
  net.silent = new Set(DEFAULT_RELAYS.slice(1, 3));
  expect((await a().exact(all[0]!.event!)).recipe).toEqual(doc.recipe);
  expect(held(BITRELAY, indexSlot)).toBeTruthy();
});

test("BitRelay full while others take it: the save says so. Full for today is something else", async () => {
  const { device, net } = setup(), drawn = new Map(), a = device();
  net.refuse = (relay) => (relay === BITRELAY ? "rejected: restricted: your 2 MB on BitRelay is full. Delete old records" : undefined);
  const c = a(), doc = await draw();
  drawn.set(doc.info.root, doc);
  await c.save(doc, []);
  expect(c.bitrelay).toBe("full");
  net.refuse = () => "rejected: rate-limited: 200 new records today on BitRelay; more after 00:00 UTC";
  const late = await a().save(await draw(doc), await a().index()).then(() => null, (e: unknown) => e as Today);
  expect(late).toBeInstanceOf(Today);
  expect(new Date(late!.after!).toISOString().slice(11, 16)).toBe("00:01");
  const today = ["restricted: the relay is full for today; try again tomorrow", "rejected: restricted: the relay is full for today; try again tomorrow", "rate-limited: 1000 new records today on BitRelay"];
  expect(today.map((s) => [saysToday(s), saysFull(s)])).toEqual(today.map(() => [true, false]));
  expect(saysFull("rejected: restricted: your 5 MB on BitRelay is full")).toBe(true);
});

test("many saves in any order on two devices, with relays that come and go: no version in the list is ever lost", async () => {
  const { device, net } = setup(), drawn = new Map(), devices = [device(), device()], chars = 200;
  let n = 7;
  const dice = (k: number) => ((n = (n * 48271) % 2147483647) % k);
  const worlds: { last?: Document }[] = [{}, {}];
  let agreed = false, saved = 0;
  for (let step = 0; step < 70; step++) {
    now += [20_000, 60_000, 5 * 60_000, 70 * 60_000, DAY / 2][dice(5)]!;
    const c = devices[dice(2)]!(chars), w = worlds[dice(2)]!;
    net.silent = new Set(dice(4) ? [] : [DEFAULT_RELAYS[dice(DEFAULT_RELAYS.length)]!]);
    const flaky = dice(5) === 0;
    net.refuse = () => (flaky && dice(3) === 0 ? "rejected: error: slow" : undefined);
    try {
      if (!agreed && step > 20) {
        await c.makeRoom(new Set((await c.wouldGo()).map((r) => r.event!)));
        agreed = true;
      }
      const rows = await c.index(), latest = rows.find((r) => r.world === w.last?.info.world);
      const doc = await draw(latest ? drawn.get(latest.root) : w.last);
      drawn.set(doc.info.root, doc);
      await c.save(doc, rows);
      await c.tidy();
      w.last = doc;
      saved++;
    } catch { /* A relay was away: the next one goes on. */ }
    net.silent.clear();
    net.refuse = () => undefined;
    await whole(devices[0]!(chars), drawn);
  }
  expect(agreed).toBe(true);
  expect(saved).toBeGreaterThan(40);
  const bases = pieces(net.signed).filter((s) => /^fg-v-[0-9a-f]{24}$/.test(s));
  expect(new Set(bases).size).toBeLessThan(bases.length - 10);
}, 30_000);

test("on this device a version let go stays as a copy where its drawing is here, and leaves the list where it isn't", async () => {
  const kept = new Map<string, string>(), lib = new Library({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) }, null);
  const rows = [entry(1, noon), entry(2, noon - 1), entry(3, noon - 2)];
  for (const r of rows) lib.put(r);
  await lib.release(new Set([rows[1]!.event!, rows[2]!.event!]), new Set([rows[2]!.root]));
  expect(lib.list().map((r) => [r.root, !!r.event, !!r.address])).toEqual([[rows[0]!.root, true, true], [rows[2]!.root, false, false]]);
});

test("a browser that keeps nothing has no number, so nothing can be let go there", async () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const one = thisDevice(store, "forge:user:a:")!;
  one.use("x");
  one.use("y");
  expect(thisDevice(store, "forge:user:a:")!.used()).toEqual(["y", "x"]);
  expect(thisDevice(store, "forge:user:b:")).toMatchObject({ id: one.id });
  expect(thisDevice(store, "forge:user:b:")!.used()).toEqual([]);
  expect(thisDevice({ getItem: () => null, setItem: () => {} }, "forge:")).toBeUndefined();
  expect(thisDevice({ getItem: () => { throw Error("closed"); }, setItem: () => {} }, "forge:")).toBeUndefined();
});
