import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, finalizeEvent, prepareForWorld, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent, type publishEvent } from "@nswp/core";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Cloud, publicNote } from "../src/cloud.js";
import { readLevel, type Door } from "../src/doors.js";
import { id, indexSlot, Library, packIndex, thumbnail, unpackShelf, type Document, type Entry } from "../src/library.js";
import { allThatMayGo, daysLeft, endedOf, endedRows, endQuestion, mayGo, none, olderSlot, keptSlot, packKept, packOlder, roomQuestion, thisDevice, unpackKept, unpackOlder, type Older } from "../src/older.js";
import { memory } from "./device-memory.js";
import { Full, saysAllowance, saysFull, saysMine, saysToday, Signings, Today, Unsent } from "../src/sending.js";
import { newRecipe, normalizeEdits, stateRoot, type Recipe } from "../src/voxel/recipe.js";

const origin = "https://forge.bitblocks.network", DAY = 86400_000, noon = new Date(2027, 0, 20, 12).getTime();
let clock = 1800000000, now = noon;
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
  /** Somebody else on the same device. */
  const theirs = crypto.getRandomValues(new Uint8Array(32)), them = getPublicKey(theirs), theirTalk = getConversationKey(theirs, them);
  const signer = {
    state: "unlocked" as "unlocked" | "none", pubkey: pubkey as string | null, guest: false, device: false, sign: async () => null, find: async (slot: string) => signer.pubkey === them ? saveAddress(theirTalk, origin, slot) : at(slot), open: async (e: NostrEvent) => read(e),
    save: async (slot: string, data: string) => {
      await net.meanwhile?.(slot);
      if (!signer.pubkey) return null;
      net.signed.push(slot);
      const other = signer.pubkey === them;
      return finalizeEvent(sealSave({ conversationKey: other ? theirTalk : conversationKey, world: origin, slot, data, now: ++clock })!, other ? theirs : key);
    },
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter, answering = urls.filter((u) => db.has(u) && !net.silent.has(u));
    const events = answering.flatMap((u) => [...db.get(u)!.values()]).filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)));
    return { relays: Object.fromEntries(urls.map((u) => [u, answering.includes(u) ? "eose" : "timeout"])), events: [...new Map(events.map((e) => [e.id, e])).values()] };
  };
  const publish: typeof publishEvent = async (urls, e, _ms, o) => {
    const relays: Record<string, string> = {}, d = getTagValue(e, "d")!;
    for (const u of urls) {
      const all = db.get(u), old = all?.get(d);
      const size = (e?: NostrEvent) => (e ? JSON.stringify(e).length : 0);
      const over = u === BITRELAY && size(e) > size(old) && [...all!.values()].reduce((n, e) => n + size(e), size(e) - size(old)) > net.room;
      const no = !all || net.silent.has(u) ? "timeout" : net.refuse(u, read(e)!.slot, !old) ?? (over ? net.says : undefined);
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
      const c = new Cloud(signer as never, query, publish);
      c.waits = [0, 1, 1];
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
  const as = (who: "me" | "them" | "nobody") => { signer.pubkey = who === "me" ? pubkey : who === "them" ? them : null; signer.state = who === "nobody" ? "none" : "unlocked"; };
  return { net, db, device, held, put, older, read, as, me: pubkey, key, listed: async (relay = BITRELAY) => (await unpackShelf(read(held(relay, indexSlot)!)!.data)).rows };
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
  expect(roomQuestion([going[0]!])).toContain("1 older version go? Island: 1.");
});

test("the list of older versions comes back as it was, and one that isn't understood lets nothing go", async () => {
  const o: Older = { agreed: 5, earlier: 7, full: 6, limit: 9, kept: [], gone: [{ event: "b".repeat(16), at: 3 }], free: [{ event: "b".repeat(64), base: "c".repeat(24), n: 7, by: "d".repeat(24), at: 3 }], ended: [{ world: "e".repeat(24), at: 4, done: false }] };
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
  await b().keep(row.event!, "Mine");
  expect(met()).toBe(true);
  net.meanwhile = undefined;
  now += 6 * 60_000;
  await saves(a, 10, drawn, undefined, await a().index());
  expect((await a().exact(row.event!)).info.root).toBe(row.root);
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
  // Those only made room: every device keeps its copy.
  expect((await older()).gone.some((g) => g.ended)).toBe(false);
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
  const gone = [...Array.from({ length: 3000 }, (_, i) => ({ event: hex(32), at: noon - i * 104729 })), ...free.map((f) => ({ event: f.event, at: 1 })), { event: hex(32), at: 77 }];
  const ended = Array.from({ length: 300 }, (_, i) => ({ world: hex(12), at: i === 299 ? 77 : noon - i, done: i < 299 }));
  const text = await packOlder({ ...none(), agreed: 1, gone, free, ended }), back = await unpackOlder(text);
  expect(text.length).toBeLessThanOrEqual(32768);
  expect(back.gone.length).toBeGreaterThan(400);
  expect(back.gone[0]!.event).toBe(gone[0]!.event.slice(0, 16));
  // A world being deleted for good, and what goes with it, is never forgotten.
  expect([back.ended.length, back.ended.filter((e) => !e.done).map((e) => e.at), back.gone.at(-1)!.at]).toEqual([256, [77], 77]);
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

test("only an account that is full lets earlier days go: not a full relay, not a day's limit, and not without a word", async () => {
  const { a, day, net, listed, on } = await days();
  await a().makeRoom(new Set());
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
  await a().makeRoom(new Set());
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
});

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

/** A world of three versions, deleted, beside a living one of one version. */
async function binned(chars = 180) {
  const all = setup(), drawn = new Map<string, Document>(), a = all.device(), b = all.device(), c = () => a(chars);
  const mill = await saves(c, 3, drawn), inn = await saves(c, 1, drawn, undefined, mill.rows), world = mill.last.info.world;
  await c().remove(world, inn.rows);
  now += 60_000;
  all.net.signed.length = 0;
  const events = mill.rows.map((r) => r.event!);
  /** The slots of the living world's one version. */
  const living = async () => { const [r] = await c().index(); expect((await c().exact(r!.event!)).recipe).toEqual(drawn.get(r!.root)!.recipe); return r!; };
  const large = (relay = BITRELAY) => [...all.db.get(relay)!.values()].filter((e) => e.content.length > 400 && /^fg-v-/.test(all.read(e)!.slot)).length;
  const asked = async (cloud = c()) => new Set((await cloud.leftOf(world)).filter((l) => l.name === null).map((l) => l.row.event!));
  return { ...all, drawn, a: c, b: () => b(chars), world, mill, inn, events, living, large, asked };
}

test("deleted for good: every piece of it is emptied on every relay, nothing brings it back, and the other world is as it was", async () => {
  const { a, b, db, world, events, living, large, asked, older, listed, net } = await binned(), before = large();
  const left = await a().leftOf(world);
  expect(left.map((l) => l.row.event)).toEqual([...events]);
  expect(left.every((l) => l.bytes > 1000)).toBe(true);
  expect(net.signed).toEqual([]);
  expect(await a().endWorld(world, await asked())).toBe(true);
  const kept = await a().index().then(async ([r]) => (await a().exact(r!.event!), large()));
  expect(kept).toBeLessThan(before);
  for (const relay of db.keys()) expect(large(relay)).toBeLessThanOrEqual(kept);
  // Written down first, and only then emptied. Each version from its last piece to its first, the oldest first.
  expect(net.signed[0]).toBe(olderSlot);
  expect(net.signed.at(-1)).toBe(olderSlot);
  const emptied = pieces(net.signed), bases = [...new Set(emptied.map(base))];
  expect(bases.length).toBe(3);
  for (const one of bases) {
    const n = emptied.filter((s) => base(s) === one).map((s) => Number(s.split("-")[3] ?? 0));
    expect(n).toEqual(Array.from({ length: n.length }, (_, i) => n.length - 1 - i));
  }
  const o = await older(), c = b();
  expect([o.ended.map((e) => [e.world, e.done]), o.agreed, o.free, o.gone.length]).toEqual([[[world, true]], 0, [], 3]);
  // Every device learns from this that its copies go too.
  expect(o.gone.every((g) => g.ended)).toBe(true);
  await c.index();
  const mark = c.marks.find((m) => m.world === world)!;
  expect(endedOf(c.older, world, mark.at)?.done).toBe(true);
  await expect(c.restore(world)).rejects.toThrow("deleted for good");
  expect((await c.lookForMissing()).found).toEqual([]);
  expect((await c.leftOf(world)).length).toBe(0);
  expect((await listed()).map((r) => r.root)).toEqual([(await living()).root]);
});
test("brought back on another device while it is being written down: that is taken back, and every version opens", async () => {
  const { a, b, net, world, asked, older, drawn, large } = await binned(), ask = await asked(), before = large();
  const met = once(net, /^forge-older/, () => b().restore(world));
  expect(await a().endWorld(world, ask)).toBe(false);
  expect(met()).toBe(true);
  expect([(await older()).ended, (await older()).gone, large()]).toEqual([[], [], before]);
  expect((await whole(b(), drawn)).length).toBe(4);
});
test("saved again after it was deleted: it is a living world, and nothing goes", async () => {
  const { a, b, net, world, mill, asked, drawn, large } = await binned(), ask = await asked();
  now += 60_000;
  const next = await draw(mill.last), before = large();
  drawn.set(next.info.root, next);
  await b().save(next, [], [mill.last.info.root]);
  net.signed.length = 0;
  await expect(a().endWorld(world, ask)).rejects.toThrow("Nothing was deleted");
  await expect(a().leftOf(world)).rejects.toThrow("back in My Worlds");
  expect(net.signed).toEqual([]);
  expect(large()).toBeGreaterThanOrEqual(before);
  await whole(a(), drawn);
});
test("saved again while its old versions are being emptied: the new one opens, and deleting the world later is a new deletion", async () => {
  const { a, b, net, world, mill, asked, older, drawn } = await binned(), ask = await asked();
  now += 60_000;
  const next = await draw(mill.last);
  drawn.set(next.info.root, next);
  const met = once(net, /^fg-v-[0-9a-f]{24}$/, () => b().save(next, [], [mill.last.info.root]));
  expect(await a().endWorld(world, ask)).toBe(true);
  expect(met()).toBe(true);
  const rows = await whole(a(), drawn);
  expect(rows.map((r) => r.root)).toContain(next.info.root);
  expect((await older()).ended).toEqual([]);
  await a().remove(world, rows);
  const c = a();
  await c.index();
  expect(endedOf(c.older, world, c.marks.find((m) => m.world === world)!.at)).toBeUndefined();
  await c.restore(world);
  expect((await whole(a(), drawn)).map((r) => r.root)).toContain(next.info.root);
});
test("a named version stays, with the way back to it, until it is asked about by its name", async () => {
  const { a, b, world, events, asked, drawn, older, mill } = await binned(), ask = await asked();
  // Named on another device after the question was shown.
  await b().keep(events[1]!, "Before the storm");
  expect(ask.has(events[1]!)).toBe(true);
  expect(await a().endWorld(world, ask)).toBe(true);
  expect((await older()).ended).toEqual([]);
  expect((await a().leftOf(world)).map((l) => [l.row.event, l.name])).toEqual([[events[1], "Before the storm"]]);
  // It comes back, alone, and is deleted again.
  await b().restore(world);
  expect((await whole(b(), drawn)).filter((r) => r.world === world).map((r) => r.event)).toEqual([events[1]]);
  now += 60_000;
  await b().remove(world, []);
  const one = new Set([events[1]!]);
  await expect(a().endWorld(world, one)).rejects.toThrow("Nothing was deleted");
  await expect(a().endWorld(world, one, "Before the rain")).rejects.toThrow("another name");
  expect((await a().exact(events[1]!)).info.root).toBe(mill.rows[1]!.root);
  expect(await a().endWorld(world, one, "Before the storm")).toBe(true);
  await expect(a().exact(events[1]!)).rejects.toThrow();
  expect((await older()).ended.map((e) => e.done)).toEqual([true]);
});
test("broken off at any signature: nothing is half there, and it goes on from there on another device", async () => {
  for (let at = 1; ; at++) {
    const { a, b, net, world, asked, older, living, large } = await binned(), ask = await asked(a());
    let n = 0;
    net.meanwhile = async () => { if (++n === at) throw Error("The page was closed."); };
    const done = await a().endWorld(world, ask).then(() => true, (e) => { expect(String(e)).toMatch(/closed/); return false; });
    net.meanwhile = undefined;
    if (done) {
      expect(at).toBeGreaterThan(8);
      break;
    }
    await living();
    now += 60_000;
    const o = await older().catch(() => none()), c = b();
    if (at === 1) {
      expect(o.ended).toEqual([]);
      expect((await c.leftOf(world)).length).toBe(3);
      await c.endWorld(world, ask);
    } else {
      expect(o.ended.map((e) => e.done)).toEqual([false]);
      await expect(b().restore(world)).rejects.toThrow("being deleted for good");
      expect(await c.goOnEnding(world)).toBe(true);
    }
    expect((await older()).ended.map((e) => e.done)).toEqual([true]);
    const r = await living(), n1 = large();
    expect(n1).toBe((await a().exact(r.event!), pieces(net.signed), n1));
    expect((await a().leftOf(world)).length).toBe(0);
  }
}, 60_000);
test("signed out, or in as somebody else, in the middle: nothing of theirs is touched, and the first one goes on", async () => {
  for (const who of ["them", "nobody"] as const) {
    const { a, b, db, net, as, me, world, asked, older, living } = await binned(), ask = await asked();
    const met = once(net, /^fg-v-[0-9a-f]{24}-1$/, async () => as(who));
    await expect(a().endWorld(world, ask)).rejects.toThrow();
    expect(met()).toBe(true);
    for (const all of db.values()) for (const e of all.values()) expect(e.pubkey).toBe(me);
    // While they are here, nothing goes on for them either.
    const signed = net.signed.length;
    if (who === "nobody") expect(() => b()).toThrow("Sign in");
    else expect(await b().goOnEnding(world)).toBe(false);
    expect(net.signed.length).toBe(signed);
    as("me");
    expect((await older()).ended.map((e) => e.done)).toEqual([false]);
    expect(await b().goOnEnding(world)).toBe(true);
    expect((await a().leftOf(world)).length).toBe(0);
    await living();
  }
});
test("an account full to the last byte: it empties, and a save fits again", async () => {
  const { a, net, db, world, asked, drawn, older, inn } = await binned();
  const size = () => [...db.get(BITRELAY)!.values()].reduce((n, e) => n + JSON.stringify(e).length, 0);
  net.room = size();
  const ask = await asked();
  expect(await a().endWorld(world, ask)).toBe(true);
  expect(size()).toBeLessThan(net.room);
  // BitRelay has the last word on it, too.
  expect((await older()).ended.map((e) => e.done)).toEqual([true]);
  now += 60_000;
  const next = await draw(inn.last), c = a();
  drawn.set(next.info.root, next);
  await c.save(next, await a().index());
  expect(c.bitrelay).toBeUndefined();
  await whole(a(), drawn);
});
test("BitRelay is silent, or most others are, or it takes no more today: nothing goes unseen", async () => {
  const { a, net, world, asked, older, large } = await binned(), ask = await asked(), before = large();
  net.silent.add(BITRELAY);
  await expect(a().endWorld(world, ask)).rejects.toThrow(/can't be reached|couldn't be read/);
  net.silent.clear();
  for (const r of DEFAULT_RELAYS) if (r !== BITRELAY) net.silent.add(r);
  await expect(a().endWorld(world, ask)).rejects.toThrow(/can't be reached|couldn't be read/);
  net.silent.clear();
  expect([net.signed, large()]).toEqual([[], before]);
  net.refuse = (relay, slot) => (relay === BITRELAY && slot.startsWith("fg-v-") ? "rejected: rate-limited: 200 new records today on BitRelay; more after 00:00 UTC" : undefined);
  await expect(a().endWorld(world, ask)).rejects.toMatchObject({ after: expect.any(Number) });
  expect(large()).toBe(before);
  net.refuse = () => undefined;
  expect((await older()).ended.map((e) => e.done)).toEqual([false]);
  expect(await a().goOnEnding(world)).toBe(true);
  expect(large()).toBeLessThan(before);
  expect((await a().leftOf(world)).length).toBe(0);
});
test("what a living world also uses stays, and so do places another save has or may be given", async () => {
  const { a, put, world, events, asked, mill, inn, older, held } = await binned(), ask = await asked();
  const { rows, marks } = await (async () => { const c = a(), rows = await c.index(); return { rows, marks: c.marks }; })();
  // The living world's list names the oldest version as one of its own.
  const oldest = mill.rows.find((r) => r.event === events[2])!;
  await put(indexSlot, await packIndex([...rows, { ...oldest, world: inn.last.info.world }], marks));
  // The middle one made room just as the world was deleted: a save may be on its way there.
  const middle = mill.rows.find((r) => r.event === events[1])!;
  const o = await older();
  await put(olderSlot, await packOlder({ ...o, gone: [{ event: middle.event!, at: now - 5 }] }));
  const seen = async (event: string) => a().exact(event).then(() => true, () => false);
  expect(await a().endWorld(world, ask)).toBe(true);
  expect([await seen(events[0]!), await seen(events[1]!), await seen(events[2]!)]).toEqual([false, true, true]);
  expect(held(BITRELAY, olderSlot)).toBeTruthy();
});
test("the owner's saves come first: it stops with a third of the hour's saves free, and says when it goes on", async () => {
  const { a, world, asked, older } = await binned(), ask = await asked(), c = a();
  for (let i = 38; i > 0; i--) c.signings!.add(now - 1000 * i);
  const e = await c.endWorld(world, ask).then(() => undefined, (e) => e as { after?: number });
  expect(e?.after).toBeGreaterThan(now);
  expect(e!.after).toBeLessThanOrEqual(now + 3601_500);
  expect((await older()).ended.map((e) => e.done)).toEqual([false]);
  now = e!.after! + 1000;
  expect(await a().goOnEnding(world)).toBe(true);
});
test("the question names what goes, what stays and the door", () => {
  expect(endQuestion("Mill", 3, 1_240_000, ["Before the storm"], "Old mill")).toBe("Delete Mill for good? Its 3 versions leave your account on all your devices and free about 1.2 MB. That can't be undone, and private links to them stop working. “Before the storm” stays, because you named it. Its public door “Old mill” has a copy of its own and stays open to visitors. Anything you published stays public.");
  expect(endQuestion("Mill", 1, 44_000, [], null)).toBe("Delete Mill for good? Its one version leaves your account on all your devices and frees about 40 KB. That can't be undone, and private links to it stop working. Anything you published stays public.");
  expect(endQuestion("Mill", 1, 0, [], undefined, "Before the storm")).toMatch(/^Delete “Before the storm” of Mill for good\? You named this version to keep it\. It leaves your account on all your devices\. .* If it has a public door/);
});
test("a public door has a copy of its own: after everything is emptied it opens for somebody who never had the world", async () => {
  const { a, world, asked, mill, drawn, me, key } = await binned(), doc = drawn.get(mill.last.info.root)!;
  const policy = { items: "none" as const, skins: true, npc: false, companion: false };
  const post = finalizeEvent(prepareForWorld(await publicNote(doc, policy), origin, 1700000000)!, key);
  const door = { ...policy, slug: "old-mill", name: doc.info.name, kit: "", summary: "", post: post.id, root: doc.info.root, world, author: me } as Door;
  expect(await a().endWorld(world, await asked())).toBe(true);
  await expect(a().exact(mill.rows[0]!.event!)).rejects.toThrow();
  // The visitor has nothing but the site's copy of the signed post. No relay is asked, and no account.
  const asks: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => (asks.push(url), new Response(url === "/posts/" + post.id + ".json" ? JSON.stringify(post) : "", { status: url.startsWith("/posts/") ? 200 : 404 })));
  vi.stubGlobal("WebSocket", class { constructor() { throw Error("A visitor asked a relay."); } });
  try {
    const seen = await readLevel(door, true);
    expect([seen.info.root, seen.recipe]).toEqual([doc.info.root, doc.recipe]);
    expect(asks).toEqual(["/posts/" + post.id + ".json"]);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("what was emptied with a world deleted for good leaves the device: nothing unsent, shared, named, open, or of a world that lives", async () => {
  const [gone, other] = [id(), id()], hex = (n: number) => n.toString(16).padStart(64, "0");
  const row = (world: string, n: number, root = n, event: string | undefined = hex(1000 + n)): Entry =>
    ({ world, name: "W", root: hex(root), parent: null, date: 100 + n, seed: 1, count: 0, thumb: thumbnail([]), ...(event ? { event, address: hex(9) } : {}) });
  const plain = [row(gone, 1), row(gone, 2), row(gone, 3)], unsent = { ...row(gone, 4), event: undefined }, shared = row(gone, 5, 50), copy = row(other, 6, 50), named = row(gone, 7), madeRoom = row(gone, 8);
  const all = [...plain, unsent, shared, copy, named, madeRoom], marks = [{ world: gone, at: 500, name: "W" }];
  const went = (r: Entry, at: number) => ({ event: r.event!.slice(0, 16), at, ended: true as const }), room = (r: Entry, at: number) => ({ event: r.event!.slice(0, 16), at });
  // The first sixteen characters tell them apart.
  for (const r of all) if (r.event) r.event = r.event.slice(-16) + r.event.slice(16);
  const o: Older = { ...none(), gone: [...plain, shared, named].map((r) => went(r, 600)).concat(room(madeRoom, 700)), kept: [{ event: named.event!, at: 1, name: "Mine" }], ended: [{ world: gone, at: 600, done: true }] };
  expect(endedRows(all, marks, o)).toEqual(plain);
  expect(endedRows(all, marks, o, [plain[1]!.root])).toEqual([plain[0], plain[2]]);
  // Not before it is done. With a version left that has a name, nothing stands there about it, and it is done all the same.
  expect(endedRows(all, marks, { ...o, ended: [{ world: gone, at: 600, done: false }] })).toEqual([]);
  expect(endedRows(all, marks, { ...o, ended: [] })).toEqual(plain);
  // Another device made room after the deletion, before it heard of it. Nobody pressed, so everything stays here.
  const early: Older = { ...none(), gone: [...plain, madeRoom].map((r) => room(r, 700)) };
  expect(endedRows(all, marks, early)).toEqual([]);
  // Then somebody does press: only what went with that press leaves. The very same moment doesn't confuse the two.
  for (const at of [700, 800]) expect(endedRows(all, marks, { ...early, gone: [went(plain[0]!, at), ...early.gone.slice(1)], ended: [{ world: gone, at, done: true }] })).toEqual([plain[0]]);
  // The account keeps that. An older Forge writes the list without it: the copies stay.
  const kept = await unpackOlder(await packOlder(o));
  expect(endedRows(all, marks, { ...kept, kept: o.kept })).toEqual(plain);
  expect(endedRows(all, marks, { ...kept, kept: o.kept, gone: kept.gone.map(({ event, at }) => ({ event, at })) })).toEqual([]);
  // It is back, by a press or by a version saved since.
  expect(endedRows(all, [{ world: gone, at: 700, name: null }], o)).toEqual([]);
  expect(endedRows([...all, { ...row(gone, 900), event: undefined }], marks, o)).toEqual([]);
  // Off the list, and only those.
  const { store } = memory(), lib = new Library(store, "a".repeat(64));
  for (const r of all) await lib.put(r);
  await lib.mark(...marks);
  await lib.drop(plain);
  expect(new Set(lib.list().map((r) => r.root))).toEqual(new Set([unsent, copy, named, madeRoom].map((r) => r.root)));
  expect([lib.list().filter((r) => r.world === gone).length, lib.marks().length]).toEqual([4, 1]);
});
