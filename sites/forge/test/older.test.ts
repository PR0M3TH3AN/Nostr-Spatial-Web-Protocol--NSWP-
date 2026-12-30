import { afterEach, beforeEach, expect, test as plain, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent, type publishEvent } from "@nswp/core";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Cloud } from "../src/cloud.js";
import { id, indexSlot, Library, packIndex, thumbnail, unpackShelf, type Document, type Entry } from "../src/library.js";
import { keptName, allThatMayGo, daysLeft, earlierMayGo, lessRoom, mayGo, none, olderSlot, keptSlot, packKept, packOlder, roomQuestion, thisDevice, unpackKept, unpackOlder, whichOnes, type Older } from "../src/older.js";
import { Full, saysAllowance, saysFull, saysMine, saysRoom, saysToday, Signings, Today, Unsent } from "../src/sending.js";
import { newRecipe, normalizeEdits, stateRoot, type Recipe } from "../src/voxel/recipe.js";

const origin = "https://forge.bitblocks.network", DAY = 86400_000, noon = new Date(2027, 0, 20, 12).getTime();
let clock = 1800000000, now = noon;
// A test that ran out of its time goes on all the same, and turns the days of this file's clock. The next one waits for its end.
let before: Promise<unknown> = Promise.resolve();
const alone = <A extends unknown[]>(run: (...a: A) => unknown) => async (...a: A) => { const all = (async () => { await run(...a); })(); before = all.catch(() => {}); await all; };
const test = Object.assign((name: string, run: () => unknown, ms?: number) => plain(name, alone(run), ms), {
  each: <T extends readonly unknown[]>(rows: T[]) => (name: string, run: (...a: T) => unknown, ms?: number) => plain.each(rows as unknown[][])(name, alone(run as (...a: unknown[]) => unknown), ms),
});
beforeEach(async () => { await before; });
beforeEach(() => { forgetRelays(); now = noon; vi.spyOn(Date, "now").mockImplementation(() => now); });
afterEach(() => void vi.restoreAllMocks());

/** An account on several relays, each with its own copy: like BitRelay, the newest save of an address stays. */
function setup() {
  const key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey);
  const at = (slot: string) => saveAddress(conversationKey, origin, slot), read = (e: NostrEvent) => openSave(e, { conversationKey, world: origin, pubkey });
  const db = new Map(DEFAULT_RELAYS.map((r) => [r, new Map<string, NostrEvent>()]));
  const net = { signed: [] as string[], silent: new Set<string>(), refuse: (_relay: string, _slot: string, _isNew: boolean): string | undefined => undefined,
    /** How many bytes BitRelay keeps for this account, and what it says when they are used up. */
    room: Infinity, /** BitRelay answers so many milliseconds after the others. */ late: undefined as number | undefined, says: "rejected: restricted: your 2 MB on BitRelay is full. Delete old records at https://relay.bitblocks.network/account",
    /** What happens elsewhere between a look and the save that follows it. */
    meanwhile: undefined as undefined | ((slot: string) => Promise<unknown>) };
  const signer = {
    state: "unlocked" as const, pubkey, guest: false, device: false, sign: async () => null, find: async (slot: string) => at(slot), open: async (e: NostrEvent) => read(e),
    save: async (slot: string, data: string) => {
      await net.meanwhile?.(slot);
      net.signed.push(slot);
      return finalizeEvent(sealSave({ conversationKey, world: origin, slot, data, now: ++clock })!, key);
    },
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter, answering = urls.filter((u) => db.has(u) && !net.silent.has(u));
    const events = answering.flatMap((u) => [...db.get(u)!.values()]).filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)));
    return { relays: Object.fromEntries(urls.map((u) => [u, answering.includes(u) ? "eose" : "timeout"])), events: [...new Map(events.map((e) => [e.id, e])).values()] };
  };
  const publish: typeof publishEvent = async (urls, e, _ms, o) => {
    // Opened once, and not again for each relay.
    const relays: Record<string, string> = {}, d = getTagValue(e, "d")!, { slot } = read(e)!;
    for (const u of urls) {
      const all = db.get(u), old = all?.get(d);
      const size = (e?: NostrEvent) => (e ? JSON.stringify(e).length : 0);
      const over = u === BITRELAY && size(e) > size(old) && [...all!.values()].reduce((n, e) => n + size(e), size(e) - size(old)) > net.room;
      const no = !all || net.silent.has(u) ? "timeout" : net.refuse(u, slot, !old) ?? (over ? net.says : undefined);
      relays[u] = no ?? "ok";
      if (!no && (!old || old.created_at < e.created_at)) all!.set(d, e);
    }
    if (net.late !== undefined && relays[BITRELAY] && urls.some((u) => u !== BITRELAY && relays[u] === "ok")) {
      const { [BITRELAY]: said, ...rest } = relays;
      if (net.late >= 0) setTimeout(() => o?.onLate?.({ [BITRELAY]: said }), net.late);
      return { relays: rest };
    }
    return { relays };
  };
  /** A device: what it keeps lives on from page to page. */
  const device = () => {
    const kept = new Map<string, string>(), used: string[] = [], me = id();
    let empty: string | undefined;
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    return (chars?: number) => {
      const c = new Cloud(signer, query, publish);
      c.waits = [0, 1, 1];
      c.lateYes = 20;
      c.unsent = new Unsent(store, "sending");
      c.signings = new Signings(undefined);
      c.device = { id: me, used: () => used, use: (s) => used.push(s), forget: (s) => used.splice(used.indexOf(s), 1), emptied: () => { const base = empty; empty = undefined; return base; }, keepEmpty: (s) => (empty = s) };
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
async function draw(from?: Document, date = now, recipe: Recipe = newRecipe(++seed)): Promise<Document> {
  return { recipe, info: { world: from?.info.world ?? id(), root: await stateRoot(recipe), name: "Island", seed, parent: from?.info.root ?? null, date, thumb: thumbnail([]), count: recipe.edits.length } };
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
  expect([roomQuestion([going[0]!]), whichOnes([going[0]!])]).toEqual([expect.stringContaining("letting 1 older version go?"), expect.stringMatching(/^Island: 1\. Each world keeps/)]);
});

test("the list of older versions comes back as it was, and one that isn't understood lets nothing go", async () => {
  const o: Older = { agreed: 5, earlier: 7, room: 2_000_000, full: 6, limit: 9, kept: [], gone: [{ event: "b".repeat(16), at: 3 }], free: [{ event: "b".repeat(64), base: "c".repeat(24), n: 7, by: "d".repeat(24), at: 3 }] };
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

test("new saves stand where older ones stood, five minutes later at the earliest, and take no more room", async () => {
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
  const then = db.get(BITRELAY)!.size;
  ({ last, rows } = await saves(c, 14, drawn, last, rows));
  expect(then - room).toBeLessThan(20);
  expect(db.get(BITRELAY)!.size - then).toBeLessThan(5);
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
  const { device, net, held, listed } = setup(), drawn = new Map(), a = device(), start = await saves(a, 12, drawn);
  net.refuse = (relay, _slot, isNew) => (relay !== BITRELAY || isNew ? "rejected: restricted: your 2 MB on BitRelay is full. Delete old records" : undefined);
  const doc = await draw(start.last), rows = await a().index();
  drawn.set(doc.info.root, doc);
  let got = await a().save(doc, rows).then(() => null, (e: unknown) => e as Full);
  expect(got).toBeInstanceOf(Full);
  expect(got!.after! - now).toBeGreaterThan(50 * 60_000);
  // The list of older versions is new to BitRelay, which has room for it once the list of worlds is shorter.
  const full = net.refuse, was = (await a().index()).length;
  let shorter = false;
  net.refuse = (relay, slot, isNew) => {
    if (relay === BITRELAY && slot === indexSlot) shorter = true;
    return slot === olderSlot && shorter && room ? undefined : full(relay, slot, isNew);
  };
  // Not even then: all of them are in the list again.
  let room = false;
  await expect(a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)))).rejects.toBeInstanceOf(Full);
  expect((await listed()).length).toBe(was);
  expect(held(BITRELAY, olderSlot)).toBeUndefined();
  room = true;
  shorter = false;
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  expect(held(BITRELAY, olderSlot)).toBeTruthy();
  expect((await listed()).length).toBeLessThan(was);
  got = await a().save(doc, rows).then(() => null, (e: unknown) => e as Full);
  expect(got).toBeInstanceOf(Full);
  expect(got!.after! - now).toBeLessThan(6 * 60_000);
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
  // Emptied slots go to one save only.
  const slots = id();
  one.keepEmpty(slots);
  expect([thisDevice(store, "forge:user:b:")!.emptied(), thisDevice(store, "forge:user:a:")!.emptied(), one.emptied()]).toEqual([undefined, slots, undefined]);
  expect(thisDevice(store, "forge:user:b:")).toMatchObject({ id: one.id });
  expect(thisDevice(store, "forge:user:b:")!.used()).toEqual([]);
  expect(thisDevice({ getItem: () => null, setItem: () => {} }, "forge:")).toBeUndefined();
  expect(thisDevice({ getItem: () => { throw Error("closed"); }, setItem: () => {} }, "forge:")).toBeUndefined();
});

/** Once, at the next save into such a slot. */
function once(net: { meanwhile?: (slot: string) => Promise<unknown> }, which: RegExp, what: () => Promise<unknown>) {
  let done = false;
  net.meanwhile = async (slot) => {
    if (done || !which.test(slot)) return;
    done = true;
    await what();
  };
  return () => done;
}
/** Twelve saves of a world, seven of them let go long enough ago. */
async function madeRoom(chars = 180) {
  const all = setup(), drawn = new Map<string, Document>(), a = all.device(), b = all.device(), c = () => a(chars), start = await saves(c, 12, drawn);
  await c().makeRoom(new Set((await c().wouldGo()).map((r) => r.event!)));
  now += 6 * 60_000;
  const doc = await draw(start.last), rows = await c().index();
  drawn.set(doc.info.root, doc);
  all.net.signed.length = 0;
  return { ...all, drawn, a: c, b: () => b(chars), doc, rows, start };
}

test("a save that takes hours keeps its places: they are out of the list before the first piece is written", async () => {
  const { net, a, b, doc, rows, drawn, older } = await madeRoom(), other = await draw();
  drawn.set(other.info.root, other);
  let left = 0;
  const met = once(net, /^fg-v-[0-9a-f]{24}-2$/, async () => {
    left = (await older()).free.length;
    now += 2 * 60 * 60_000;
    // The other device takes over what nobody used, and by its next save it uses it.
    await b().save(other, await b().index());
    now += 6 * 60_000;
    const next = await draw(other);
    drawn.set(next.info.root, next);
    await b().save(next, await b().index());
  });
  const mine = async () => a().save(doc, rows).catch(async () => a().save(doc, await a().index()));
  await mine();
  expect(met()).toBe(true);
  expect(left).toBe(6);
  expect((await whole(a(), drawn)).map((r) => r.root)).toEqual(expect.arrayContaining([doc.info.root, other.info.root]));
});

test("another device wrote the old list back and has these places now: the save stops there, and goes on elsewhere", async () => {
  const { net, a, b, doc, rows, drawn, older, put } = await madeRoom(), before = await older(), theirs = b().device!.id;
  const met = once(net, /^fg-v-[0-9a-f]{24}-2$/, async () => {
    await put(olderSlot, await packOlder({ ...before, free: before.free.map((f) => ({ ...f, by: theirs, at: now })) }));
    now += 2 * 60_000;
  });
  await expect(a().save(doc, rows)).rejects.toThrow("Paused");
  expect(met()).toBe(true);
  const first = base(pieces(net.signed)[0]!);
  net.signed.length = 0;
  await a().save(doc, rows);
  expect(pieces(net.signed).map(base)).not.toContain(first);
  await whole(a(), drawn);
});

test("named on one device while another lets it go, or takes its place: the name wins and the version opens", async () => {
  const { net, device } = setup(), drawn = new Map<string, Document>(), a = device(), b = device(), start = await saves(a, 9, drawn);
  const shown = await a().wouldGo(), third = shown[1]!;
  const met = once(net, /^forge-older-v1$/, () => b().keep(third.event!, "Before the storm"));
  await a().makeRoom(new Set(shown.map((r) => r.event!)));
  expect(met()).toBe(true);
  net.meanwhile = undefined;
  now += 6 * 60_000;
  // The list it had left has it again with the next save of a device that knows it.
  await saves(a, 8, drawn, start.last, start.rows);
  now += 6 * 60_000;
  expect((await a().exact(third.event!)).info.root).toBe(third.root);
  expect((await whole(a(), drawn)).some((r) => r.event === third.event)).toBe(true);
});

test("let go on one device while another names it: the one that names it is told, or the name wins", async () => {
  const { net, device, drawn, b, a } = { ...(await madeRoom()) };
  expect(device).toBeTruthy();
  const rows = await b().index(), row = rows[4]!;
  const met = once(net, /^forge-kept-v1$/, async () => {
    const doc = await draw(drawn.get(rows[0]!.root));
    drawn.set(doc.info.root, doc);
    await a().save(doc, rows);
    const c = a() as unknown as { index(): Promise<Entry[]>; letGo(r: Entry[]): Promise<void> };
    await c.index();
    await c.letGo([row]);
  });
  const told = await b().keep(row.event!, "Mine").then(() => "", (e) => String(e));
  expect(met()).toBe(true);
  net.meanwhile = undefined;
  const shown = async () => { const c = b(), all = await c.index(); return { listed: all.some((r) => r.event === row.event), name: keptName(c.older, row.event) }; };
  // Told: then no device shows that name. Not told: then the version is there, and it stays.
  if (told) expect(told).toMatch(/just made room for a newer one/);
  expect(await shown()).toEqual(told ? { listed: false, name: null } : { listed: true, name: "Mine" });
  now += 6 * 60_000;
  await saves(a, 10, drawn, undefined, await a().index());
  expect(await shown()).toEqual(told ? { listed: false, name: null } : { listed: true, name: "Mine" });
  if (!told) expect((await a().exact(row.event!)).info.root).toBe(row.root);
});

test("a full device can't note down which places it uses: the save goes into new ones", async () => {
  const { net, a, doc, rows, drawn, older } = await madeRoom(), c = a(), free = (await older()).free;
  c.device = { ...c.device!, use: () => { throw new DOMException("full", "QuotaExceededError"); } };
  expect((await c.save(doc, rows))[0]!.root).toBe(doc.info.root);
  expect(free.map((f) => f.base)).not.toContain(base(pieces(net.signed)[0]!));
  await whole(a(), drawn);
});

test("a version opened while a save is on its way isn't let go by it", async () => {
  const { net, a, doc, rows, drawn } = await madeRoom(), all = await saves(a, 1, drawn, doc, await a().save(doc, rows));
  const c = a(), next = await draw(all.last), oldest = all.rows.at(-1)!, open = new Set<string>();
  drawn.set(next.info.root, next);
  c.open = () => open;
  const met = once(net, /^fg-v-/, async () => void open.add(oldest.root));
  await c.save(next, all.rows);
  expect(met()).toBe(true);
  expect((await whole(a(), drawn)).some((r) => r.root === oldest.root)).toBe(true);
});

test("nothing is let go for a save that doesn't arrive", async () => {
  const { net, a, doc, rows, drawn, older } = await madeRoom(), two = await saves(a, 1, drawn, doc, await a().save(doc, rows));
  const next = await draw(two.last), gone = (await older()).gone.length;
  drawn.set(next.info.root, next);
  net.refuse = (_, slot) => (slot === indexSlot ? "rejected: error: slow" : undefined);
  await expect(a().save(next, two.rows)).rejects.toThrow();
  expect((await older()).gone).toHaveLength(gone);
  net.refuse = () => undefined;
  await a().save(next, two.rows);
  expect((await older()).gone.length).toBeGreaterThan(gone);
});

test("a clock that was a day ahead: nothing goes by itself, since the days say nothing", () => {
  const rows = Array.from({ length: 9 }, (_, i) => entry(100 + i, noon - i * 60_000));
  expect(mayGo(rows, none())).toHaveLength(4);
  expect(mayGo([entry(99, noon + DAY), ...rows], none())).toEqual([]);
});

test("BitRelay silent: no name is written over another device's, and nobody is told it worked", async () => {
  const { net, a, b, older, held, read } = await madeRoom(), rows = await a().index(), names = async () => (await unpackKept(read(held(BITRELAY, keptSlot)!)!.data)).map((k) => k.name);
  await b().keep(rows[4]!.event!, "Theirs");
  net.silent.add(BITRELAY);
  await expect(a().keep(rows[3]!.event!, "Mine")).rejects.toThrow("BitRelay can't be reached");
  net.silent.clear();
  expect(await names()).toEqual(["Theirs"]);
  await a().keep(rows[3]!.event!, "Mine");
  expect((await names()).sort()).toEqual(["Mine", "Theirs"]);
  expect((await older()).agreed).toBeGreaterThan(0);
});

test("the lists stay small enough to save, however many versions were let go or named", async () => {
  const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
  const free = Array.from({ length: 128 }, (_, i) => ({ event: hex(32), base: hex(12), n: 7, by: hex(12), at: noon - i * 7919 }));
  // The oldest ones let go are those whose places aren't used yet.
  const gone = [...Array.from({ length: 3000 }, (_, i) => ({ event: hex(32), at: noon - i * 104729 })), ...free.map((f) => ({ event: f.event, at: 1 }))];
  const text = await packOlder({ agreed: 1, kept: [], gone, free }), back = await unpackOlder(text);
  expect(text.length).toBeLessThanOrEqual(32768);
  expect(back.gone.length).toBeGreaterThan(400);
  expect(back.gone[0]!.event).toBe(gone[0]!.event.slice(0, 16));
  expect(free.every((f) => back.gone.some((g) => f.event.startsWith(g.event)))).toBe(true);
  const kept = Array.from({ length: 150 }, (_, i) => ({ event: hex(32), at: i, name: hex(30) }));
  const names = await packKept([...kept, ...Array.from({ length: 300 }, (_, i) => ({ event: hex(32), at: i, name: null }))]);
  expect(names.length).toBeLessThanOrEqual(32768);
  expect((await unpackKept(names)).filter((k) => k.name)).toHaveLength(150);
  await expect(packKept([...kept, { event: hex(32), at: 1, name: "One more" }])).rejects.toThrow("150 versions by name");
});

test("BitRelay full, the others not: after the press it has the list of older versions too, or nothing could be used again", async () => {
  const { device, net, held, older } = setup(), drawn = new Map(), a = device();
  await saves(a, 12, drawn);
  let shorter = false;
  net.refuse = (relay, slot, isNew) => {
    if (relay === BITRELAY && slot === indexSlot) shorter = true;
    return relay === BITRELAY && isNew && !shorter ? "rejected: restricted: your 2 MB on BitRelay is full" : undefined;
  };
  await a().makeRoom(new Set((await a().wouldGo()).map((r) => r.event!)));
  expect(held(BITRELAY, olderSlot)).toBeTruthy();
  expect((await older()).free).toHaveLength(7);
  await whole(a(), drawn);
});

/**
 * A month of real saves, each signed, sealed and read back, is the point of these tests: two to three seconds of work on a
 * free machine, and near twice that with the whole folder beside it.
 */
const MONTH_MS = 15_000;

/** With so many strokes that no two of them are alike: what is saved doesn't get smaller by packing. */
let dice = 1;
function large(strokes: number): Recipe {
  const recipe = newRecipe(++seed), any = (n: number) => (dice = (dice * 48271) % 2147483647) % n;
  return { ...recipe, edits: normalizeEdits(Array.from({ length: Math.floor(strokes) }, (_, i) => {
    const [x, z] = [any(30000) - 15000, any(30000) - 15000];
    return { id: i + 1, op: "add", radiusMm: 200 + any(200), pointsMm: Array.from({ length: 60 }, () => [x + any(999), any(999), z + any(999)]) };
  }), recipe.boundsMm) };
}
/**
 * A world of seven pieces saved once a day, `grows` strokes more each time, in an account that holds six such versions
 * and so many bytes more. A piece is about 5,000 bytes, and 750 when it is emptied (a real one 44,000 and 700).
 */
async function days(spare = 3000, grows = 0) {
  const s = setup(), drawn = new Map<string, Document>(), device = s.device(), a = () => device(3000);
  let strokes = 36;
  dice = 1 + spare + grows * 1000;
  let last: Document | undefined, rows: Entry[] = [];
  const day = async (n = 1) => {
    let c = a();
    for (let i = 0; i < n; i++) {
      now += DAY;
      const next = await draw(last, now, large(strokes += grows));
      drawn.set(next.info.root, next);
      rows = await (c = a()).save(next, rows);
      last = next;
    }
    return c;
  };
  const size = () => [...s.db.get(BITRELAY)!.values()].reduce((n, e) => n + JSON.stringify(e).length, 0);
  await day(6);
  s.net.room = size() + spare;
  /** The days of the versions a relay has whole, 1 the first. */
  const on = async (relay: string) => {
    const has = new Set([...s.db.get(relay)!.values()].map((e) => e.id)), got: number[] = [];
    for (const e of s.db.get(relay)!.values()) {
      const { slot, data } = s.read(e)!, row = rows.find((r) => r.event === e.id);
      if (/^fg-v-[0-9a-f]{24}$/.test(slot) && row && JSON.parse(data).ids.every((id: string) => has.has(id))) got.push(Math.round((row.date - noon) / DAY));
    }
    return got.sort((a, b) => a - b);
  };
  const listed = async () => (await a().index()).map((r) => Math.round((r.date - noon) / DAY)).sort((a, b) => a - b);
  return { ...s, drawn, a, day, on, listed, size, rows: () => rows };
}

test("a full account, a large world saved on many days: after the yes every save is on BitRelay, and five stay", async () => {
  const { a, day, on, listed, older, drawn, net } = await days();
  expect(await on(BITRELAY)).toEqual([1, 2, 3, 4, 5, 6]);
  let c = await day();
  expect(c.bitrelay).toBe("full");
  // Seven days, a version each: nothing may go by the first rule, and nobody agreed to more.
  expect([await listed(), await c.wouldGo()]).toEqual([[1, 2, 3, 4, 5, 6, 7], []]);
  await expect(older()).rejects.toThrow();
  expect(await a().makeRoom(new Set(), true)).toBe(1);
  expect(await listed()).toEqual([2, 3, 4, 5, 6, 7]);
  for (let d = 8; d <= 20; d++) {
    c = await day();
    expect([d, c.bitrelay, c.inPlace]).toEqual([d, undefined, true]);
    expect((await on(BITRELAY)).at(-1)).toBe(d);
    expect((await listed()).filter((x) => x > d - 5)).toHaveLength(5);
  }
  // No more went than needed: the one of day 7 never got to BitRelay, so it makes no room there and stays for now.
  expect(await listed()).toEqual([7, 16, 17, 18, 19, 20]);
  await whole(a(), drawn);
});

test("a full account that has room again: the next save finds out, and the earlier days stay", async () => {
  const { a, day, on, listed, older, drawn, net } = await days();
  await day();
  await a().makeRoom(new Set(), true);
  await day(3);
  const before = await listed();
  expect((await older()).full).toBeGreaterThan(0);
  net.room = Infinity;
  const c = await day();
  expect([c.bitrelay, c.inPlace, (await older()).full]).toEqual([undefined, false, 0]);
  await day(3);
  // None of them went. The place of the one that had gone already is used, and only that.
  expect((await listed()).filter((d) => before.includes(d))).toEqual(before);
  expect((await on(BITRELAY)).slice(-4)).toEqual([11, 12, 13, 14]);
  await whole(a(), drawn);
});

test("a full account: asking whether there is room again costs no save, and what fitted in half shrinks again", async () => {
  const { a, day, on, listed, net, size, older } = await days();
  await day();
  await a().makeRoom(new Set(), true);
  // Something else went: room for three pieces and a half.
  net.room = size() + 18_000;
  for (let d = 8; d <= 14; d++) {
    net.signed.length = 0;
    const c = await day();
    const asked = pieces(net.signed).length;
    await c.tidy();
    expect([d, c.bitrelay, c.inPlace, (await on(BITRELAY)).at(-1)]).toEqual([d, undefined, true, d]);
    expect(asked).toBeLessThanOrEqual(7 + 5);
    expect((await listed()).filter((x) => x > d - 5)).toHaveLength(5);
    expect(now - (await older()).full).toBeLessThan(DAY / 2);
    // Asking fills nothing up: about as much stays free as before.
    expect(net.room - size()).toBeGreaterThan(14_000);
  }
});

test("room comes and goes for forty days, and saves break off: every listed version can be read whole", async () => {
  const { a, day, net, size, drawn, listed, older } = await days();
  await day();
  await a().makeRoom(new Set(), true);
  let next = 7, asked = 0, broken = 0, freed = 0;
  const any = (n: number) => (next = (next * 48271) % 2147483647) % n;
  for (let d = 8; d < 48; d++) {
    if (!any(5)) net.room = size() + [0, 18_000, 80_000][any(3)]!;
    let left = any(4) ? Infinity : any(12);
    net.refuse = () => (left-- < 0 ? "rejected: error: slow" : undefined);
    const before = (await older()).full, c = await day().catch(() => void broken++);
    net.refuse = () => undefined;
    if (c) await c.tidy();
    const full = (await older()).full;
    if (full > before) asked++;
    if (before && !full) freed++;
    await whole(a(), drawn);
    expect((await listed()).length).toBeGreaterThanOrEqual(5);
  }
  expect([asked > 20, broken > 2, freed > 0]).toEqual([true, true, true]);
}, 60_000);

test("a full account: several saves in one day don't ask each time", async () => {
  const { a, day, net, drawn, rows } = await days();
  await day();
  await a().makeRoom(new Set(), true);
  await day();
  let last = drawn.get(rows()[0]!.root)!, known = rows();
  for (let i = 0; i < 3; i++) {
    now += 30 * 60_000;
    net.signed.length = 0;
    const c = a();
    last = await draw(last, now, large(36));
    known = await c.save(last, known);
    expect([c.bitrelay, c.inPlace, new Set(pieces(net.signed).map(base)).size]).toEqual([undefined, true, 1]);
  }
});

test("a full account: who said yes to the words before these is asked again, and until then no earlier day goes", async () => {
  const { a, day, listed, older } = await days();
  await a().makeRoom(new Set());
  // As a Forge before this one leaves it.
  const o = await older();
  expect(o.agreed).toBeGreaterThan(0);
  const c = a();
  await c.index();
  await (c as unknown as { writeOlder: (f: (o: Older) => Older) => Promise<void> }).writeOlder((o) => ({ ...o, earlier: 0, full: 0 }));
  await day(2);
  expect(await listed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  // Three go by themselves under the words before. That is no yes to these.
  await day(5);
  expect([await listed(), (await older()).earlier]).toEqual([[4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 0]);
  // Their places wait for the next saves. So no earlier day goes yet.
  await a().makeRoom(new Set(), true);
  expect(await listed()).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  expect((await older()).earlier).toBeGreaterThan(0);
});

test("a full account that has less room than at the yes: no earlier day goes until its owner agrees again", async () => {
  const { a, day, listed, older, net, size, drawn } = await days();
  net.says = net.says.replace("2 MB", "100 MB");
  const first = await day();
  expect([first.bitrelay, first.roomSize]).toEqual(["full", 100_000_000]);
  expect(await a().makeRoom(new Set(), first.roomSize)).toBe(1);
  expect((await older()).room).toBe(100_000_000);
  // As large as before: the days go on making room, and nobody is asked.
  await day(2);
  expect((await listed()).slice(0, 2)).toEqual([4, 5]);
  // The plan has ended.
  net.room = Math.round(size() * 0.6);
  net.says = net.says.replace("100 MB", "10 MB");
  // The place that was free already is still used.
  await day();
  const before = await listed(), c = await day(), o = await older();
  expect([c.bitrelay, c.roomSize, c.madeWay, earlierMayGo(o, c.roomSize), lessRoom(o, c.roomSize)]).toEqual(["full", 10_000_000, false, false, true]);
  const more = await day();
  expect((await listed()).filter((d) => before.includes(d))).toEqual(before);
  await whole(a(), drawn);
  // Yes, for the smaller room.
  expect(await a().makeRoom(new Set(), more.roomSize)).toBe(1);
  expect([(await older()).room, earlierMayGo(await older(), 10_000_000)]).toEqual([10_000_000, true]);
  // More room later, full again: that is what counts from then on.
  expect([earlierMayGo(await older(), 50_000_000), lessRoom(await older(), 2_000_000)]).toEqual([true, true]);
});

test("a page just opened after the room got smaller lets nothing go, also where its save lands in a free place", async () => {
  const seen: unknown[] = [];
  // What BitRelay says to this save, and whether the page knows the smaller size from the one before.
  for (const [says, knows] of [["100 MB", false], ["10 MB", false], ["storage", false], ["storage", true]] as const) {
    const { a, day, listed, net, rows, drawn } = await days();
    net.says = net.says.replace("2 MB", "100 MB");
    const first = await day();
    await a().makeRoom(new Set(), first.roomSize);
    net.says = net.says.replace("100 MB", says);
    const before = (await listed()).length, c = a();
    if (knows) c.roomSize = 10_000_000;
    now += DAY;
    const doc = await draw(drawn.get(rows()[0]!.root)!, now, large(36));
    drawn.set(doc.info.root, doc);
    await c.save(doc, rows());
    seen.push([says, knows, c.bitrelay, c.inPlace, c.madeWay, before + 1 - (await listed()).length]);
  }
  // One goes for the next save where the room is as large as at the yes, or nobody knows that it isn't.
  expect(seen).toEqual([
    ["100 MB", false, undefined, true, true, 1],
    ["10 MB", false, undefined, true, false, 0],
    ["storage", false, undefined, true, true, 1],
    ["storage", true, undefined, true, false, 0],
  ]);
}, MONTH_MS);

test("a full account: a yes from before the size was asked, or from before it was full, lets no earlier day go", async () => {
  const { a, day, listed, older } = await days();
  // Agreed while there was room: that is about versions beyond the usual ones only.
  await a().makeRoom(new Set());
  expect([(await older()).earlier, (await older()).agreed > 0]).toEqual([0, true]);
  await day(2);
  expect(await listed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  // As a Forge before this one leaves it.
  const c = a();
  await c.index();
  await (c as unknown as { writeOlder: (f: (o: Older) => Older) => Promise<void> }).writeOlder((o) => ({ ...o, earlier: 5, room: 0 }));
  expect((await day()).madeWay).toBe(false);
  expect(await listed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  // Full, and nobody said how large: that yes holds, and takes the size it hears of next.
  await a().makeRoom(new Set(), true);
  expect((await older()).room).toBe(1);
  await day(2);
  expect((await older()).room).toBe(2_000_000);
});

test("how large the room is, where BitRelay says so, and what is asked then", () => {
  const says = (s: string) => saysRoom("rejected: restricted: your " + s + " on BitRelay is full. Delete old records at https://relay.bitblocks.network/account");
  expect([says("2 MB"), says("1.5 MB"), says("1,000 MB"), says("storage")]).toEqual([2_000_000, 1_500_000, 1_000_000_000, undefined]);
  expect([saysRoom("restricted: the relay is full; we're adding room"), saysRoom("restricted: 4 MB is full")]).toEqual([undefined, undefined]);
  expect(roomQuestion([entry(1, noon)])).not.toContain("is full");
  expect(roomQuestion([entry(1, noon)], true)).toContain("While it is full, the last saves of earlier days go too.");
});

test("a full account: named ones, open ones and the five newest never give way, and then nothing does", async () => {
  const { a, day, listed, rows } = await days();
  await day();
  const at = (d: number) => rows().find((r) => Math.round((r.date - noon) / DAY) === d)!;
  await a().keep(at(1).event!, "Before the storm");
  const c = a();
  c.open = () => new Set([at(2).root]);
  expect(await c.makeRoom(new Set(), true)).toBe(0);
  expect(c.madeWay).toBe(false);
  expect(await listed()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  // Closed again.
  expect(await a().makeRoom(new Set(), true)).toBe(1);
  expect(await listed()).toEqual([1, 3, 4, 5, 6, 7]);
});

/** They agreed while it was full, and it has had room since. */
async function agreedOnce(c: Cloud) {
  await c.index();
  await (c as unknown as { writeOlder: (f: (o: Older) => Older) => Promise<void> }).writeOlder((o) => ({ ...o, agreed: now, earlier: now, room: 1 }));
}

test("only an account that is full lets earlier days go: not a full relay, not a day's limit, and not without a word", async () => {
  const { a, day, net, listed, on } = await days();
  await agreedOnce(a());
  for (const [says, is] of [["rejected: restricted: the relay is full; we're adding room", "relay"], ["rejected: rate-limited: 200 new records today on BitRelay; more after 00:00 UTC", "today"]] as const) {
    net.says = says;
    expect((await day()).bitrelay).toBe(is);
  }
  expect(await listed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  // An account with a claimed allowance. After the day's last save nothing is taken, not even the list.
  net.says = "rejected: auth-required: sign in as the author to use your BitLogin allowance";
  net.refuse = (relay) => (relay === BITRELAY ? net.says : undefined);
  expect((await day()).bitrelay).toBe("today");
  expect(await listed()).toHaveLength(9);
  // Its room is what ran out: the list is still taken.
  net.refuse = () => undefined;
  expect((await day()).bitrelay).toBe("full");
  expect(await listed()).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect([(await day()).bitrelay, (await on(BITRELAY)).at(-1)]).toEqual([undefined, 11]);
  expect([saysMine("restricted: the relay is full; we're adding room"), saysAllowance("auth-required: this event may only be published by its authenticated author")]).toEqual([false, false]);
});

test("no relay takes any more: after the yes the save tries again soon, in the place of the oldest day", async () => {
  const { a, day, net, listed, drawn, rows } = await days();
  await agreedOnce(a());
  net.refuse = (relay, _slot, isNew) => (relay !== BITRELAY || isNew ? net.says : undefined);
  now += DAY;
  const doc = await draw((await a().exact(rows()[0]!.event!)));
  drawn.set(doc.info.root, doc);
  const got = await a().save(doc, rows()).then(() => null, (e: unknown) => e as Full);
  expect(got).toBeInstanceOf(Full);
  expect(got!.after! - now).toBeLessThan(6 * 60_000);
  now = got!.after!;
  await a().save(doc, rows());
  // And the next one after it makes room for the save that follows.
  expect(await listed()).toEqual([3, 4, 5, 6, 7]);
  await whole(a(), drawn);
});

test.each([[0, 16], [600, 16], [4900, 3]])("full to the brim, %i bytes left: at most %i of 23 saves miss BitRelay, and none piles up", async (spare, most) => {
  const { a, day, on, listed, drawn } = await days(spare);
  await day();
  await a().makeRoom(new Set(), true);
  let missed = 0;
  for (let d = 8; d <= 30; d++) {
    const c = await day(), all = await listed();
    expect(all.filter((x) => x > d - 5)).toHaveLength(5);
    if (c.bitrelay) missed++;
    else expect((await on(BITRELAY)).at(-1)).toBe(d);
  }
  expect(missed).toBeLessThanOrEqual(most);
  expect((await listed()).length).toBeLessThan(9);
  await whole(a(), drawn);
}, MONTH_MS);

test("BitRelay answers later than the others: that it is full is still heard, and one that never answers holds nothing up", async () => {
  const { net, device, db } = setup(), a = device();
  net.late = 15;
  net.refuse = (relay, slot, isNew) => (relay === BITRELAY && isNew && slot.startsWith("fg-v-") ? net.says : undefined);
  const first = a(), doc = await draw();
  let rows = await first.save(doc, []);
  expect([rows.length, first.bitrelay]).toEqual([1, "full"]);
  // It says so to nobody any more, and takes no longer than it is given.
  net.refuse = () => undefined;
  net.late = -1;
  const next = a();
  next.patience = 20;
  rows = await next.save(await draw(doc), rows);
  expect([rows.length, next.bitrelay]).toEqual([2, undefined]);
  expect([...db.get(DEFAULT_RELAYS[1]!)!.keys()].length).toBeGreaterThan(3);
});

test("a full account: a version BitRelay doesn't have makes no room there, so it isn't let go for that", async () => {
  const { a, day, listed, on, rows } = await days();
  await day(7);
  expect(await on(BITRELAY)).toEqual([1, 2, 3, 4, 5, 6]);
  for (const d of [1, 2, 3, 4, 5, 6]) await a().keep(rows().find((r) => Math.round((r.date - noon) / DAY) === d)!.event!, "Day " + d);
  const c = a();
  expect([await c.makeRoom(new Set(), true), c.madeWay]).toEqual([0, false]);
  expect(await listed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
});

test("a deleted world can be brought back for 30 days, counted from the first time anybody was told", async () => {
  const told = { ...none(), limit: noon };
  expect(daysLeft(noon, none(), noon)).toBeUndefined();
  expect(daysLeft(noon, undefined, noon)).toBeUndefined();
  // Deleted long before there was a limit: all the days from then on.
  expect([0, 0.5, 1, 29, 29.5, 30, 31].map((d) => daysLeft(noon - 400 * DAY, told, noon + d * DAY))).toEqual([30, 30, 29, 1, 1, 0, 0]);
  // Deleted later, and by a clock that is ahead.
  expect([daysLeft(noon + 10 * DAY, told, noon + 11 * DAY), daysLeft(noon + 90 * DAY, told, noon)]).toEqual([29, 30]);
});
test("deleting tells the account from when the days count, once, and nothing goes", async () => {
  const { net, device, older, held } = setup(), a = device(), b = device(), drawn = new Map<string, Document>();
  const one = await saves(a, 2, drawn), two = await saves(a, 1, drawn, undefined, one.rows);
  await a().remove(one.last.info.world, two.rows);
  const first = await older();
  expect([first.limit, first.agreed, first.gone, first.free]).toEqual([now, 0, [], []]);
  // Another device a day later: it is noted already.
  now += DAY;
  const c = b(), signed = net.signed.length;
  await c.index();
  await c.startDays();
  expect([net.signed.length, (await older()).limit]).toEqual([signed, first.limit]);
  await c.remove(two.last.info.world, []);
  expect((await older()).limit).toBe(first.limit);
  // Every piece still stands, and both come back.
  await c.restore(one.last.info.world);
  await c.restore(two.last.info.world);
  expect((await whole(a(), drawn)).length).toBe(3);
  expect(held(BITRELAY, olderSlot)).toBeTruthy();
});
test("an older Forge that forgets the limit gives the days anew, and a list that can't be read isn't written", async () => {
  const { device, older, put } = setup(), a = device(), drawn = new Map<string, Document>();
  const one = await saves(a, 1, drawn);
  await a().remove(one.last.info.world, one.rows);
  const { limit: _, ...rest } = await older();
  await put(olderSlot, await packOlder(rest as Older));
  now += 20 * DAY;
  const c = a();
  await c.index();
  expect(c.older!.limit).toBe(0);
  await c.startDays();
  expect((await older()).limit).toBe(now);
  await put(olderSlot, "fg1:nothing");
  const d = a();
  await d.index();
  expect(d.older).toBeUndefined();
  await d.startDays();
  await expect(older()).rejects.toThrow();
});
