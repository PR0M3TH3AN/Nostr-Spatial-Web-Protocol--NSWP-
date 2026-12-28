// A saved version is safe once every record of it is with BitRelay or in two places that don't belong together. Until then the Forge
// copies it on by itself: here with relays that each have their own copy, stay silent, or refuse.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent, type publishEvent } from "@nswp/core";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { handOverSaves, publishWithRoom, savesOwed } from "../../../packages/sdk/src/relay-room.js";
import { Cloud } from "../src/cloud.js";
import { Caretaker, Copies, inTwoPlaces, Looked, Refusals, Rests, RESTS, toLookAt, type Piece } from "../src/copies.js";
import { HAND, Handing } from "../src/handing.js";
import { id, indexSlot, thumbnail, type Document, type Entry } from "../src/library.js";
import { olderSlot, type Older } from "../src/older.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";

const [NOS, PRIMAL, SNORT, MOM] = ["wss://nos.lol", "wss://relay.primal.net", "wss://relay.snort.social", "wss://nostr.mom"] as const;
const SIGN_IN = "rejected: auth-required: sign in as the author to use your BitLogin allowance", origin = "https://forge.bitblocks.network";
let clock = 1800000000, now = 0, seed = 0;
beforeEach(() => { forgetRelays(); now = 1_800_000_000_000; vi.spyOn(Date, "now").mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup() {
  const key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey);
  const db = new Map<string, Map<string, NostrEvent>>(DEFAULT_RELAYS.map((r) => [r, new Map()])), silent = new Set<string>(), sent: string[] = [], signed: string[] = [];
  const net = { silent, sent, signed, asked: 0, says: (_r: string, _list: boolean): string | undefined => undefined, takes: (_r: string, _e: NostrEvent): string | undefined => undefined };
  // Reading the account's list puts a missing copy of the list back by itself, also to BitRelay: that is older than this, and not counted.
  const lists = [indexSlot, olderSlot].map((slot) => saveAddress(conversationKey, origin, slot));
  const signer = {
    state: "unlocked" as const, pubkey, guest: false, device: false, sign: async () => null, find: async (slot: string) => saveAddress(conversationKey, origin, slot), open: async (e: NostrEvent) => openSave(e, { conversationKey, world: origin, pubkey }),
    save: async (slot: string, data: string) => (signed.push(slot), finalizeEvent(sealSave({ conversationKey, world: origin, slot, data, now: ++clock })!, key)),
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    net.asked++;
    const f = Array.isArray(filter) ? filter[0]! : filter, up = urls.filter((u) => db.has(u) && !silent.has(u));
    const events = up.flatMap((u) => [...db.get(u)!.values()]).filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)));
    return { relays: Object.fromEntries(urls.map((u) => [u, up.includes(u) ? "eose" : "timeout"])), events: [...new Map(events.map((e) => [e.id, e])).values()] };
  };
  const publish: typeof publishEvent = async (urls, e) => ({ relays: Object.fromEntries(urls.map((u) => {
    const said = !db.has(u) || silent.has(u) ? "timeout" : net.says(u, lists.includes(getTagValue(e, "d")!)) ?? net.takes(u, e) ?? "ok", d = getTagValue(e, "d")!, old = db.get(u)?.get(d);
    if (!lists.includes(d)) sent.push(u);
    if (said === "ok" && (!old || old.created_at < e.created_at)) db.get(u)!.set(d, e);
    return [u, said];
  })) });
  const cloud = (send = publish) => { const c = new Cloud(signer, query, send); c.waits = [0, 1, 1]; c.lateYes = 40; c.most = { parts: 48, chars: 300 }; return c; };
  const at = ([event]: Piece) => DEFAULT_RELAYS.filter((r) => [...db.get(r)!.values()].some((e) => e.id === event));
  return { net, db, cloud, at, signer, publish, query };
}
function small() {
  const raw = new Map<string, string>();
  return { raw, store: { getItem: (k: string) => raw.get(k) ?? null, setItem: (k: string, v: string) => void raw.set(k, v), removeItem: (k: string) => void raw.delete(k) } };
}
async function draw(from?: Document): Promise<Document> {
  const recipe = newRecipe(++seed);
  return { recipe, info: { world: from?.info.world ?? id(), root: await stateRoot(recipe), name: "Island", seed, parent: from?.info.root ?? null, date: (now += 60_000), thumb: thumbnail([]), count: 0 } };
}
/** A world that is in the account, and saved once more while the relays are as `how` makes them. */
async function again(how: (net: ReturnType<typeof setup>["net"]) => void) {
  const all = setup(), first = await draw(), rows = await all.cloud().save(first, []);
  how(all.net);
  const c = all.cloud(), next = await draw(first);
  await c.save(next, rows);
  // The relays that lack one get it once more right after, by the look that confirms it.
  await new Promise((r) => setTimeout(r, 20));
  return { ...all, c, next, rows, of: { world: next.info.world, root: next.info.root } };
}

test("two places are two who don't belong together, or BitRelay", () => {
  expect([[], [PRIMAL], [NOS, MOM], [NOS + "/", MOM]].map(inTwoPlaces)).toEqual([false, false, false, false]);
  expect([[BITRELAY], [PRIMAL, SNORT], [MOM, PRIMAL], ["wss://relay.of.their.own", SNORT]].map(inTwoPlaces)).toEqual([true, true, true, true]);
});

test("all relays well: nothing is left to copy", async () => {
  expect((await again(() => {})).c.thin).toEqual([]);
});

test("one relay took it and the others say nothing: the save knows, and doesn't sound whole", async () => {
  const { c, at } = await again((net) => [NOS, SNORT, MOM, BITRELAY].forEach((r) => net.silent.add(r)));
  expect(c.bitrelay).toBeUndefined();
  expect(c.thin!.length).toBeGreaterThan(2);
  expect(c.thin!.map(at).every((r) => r.length === 1 && r[0] === PRIMAL)).toBe(true);
});

test("nos.lol and nostr.mom alone are one place", async () => {
  const { c } = await again((net) => [PRIMAL, SNORT, BITRELAY].forEach((r) => net.silent.add(r)));
  expect(c.thin!.length).toBeGreaterThan(2);
});

test("BitRelay wants a sign-in, and two others have it: nothing to copy, and it isn't called a full day", async () => {
  const { c } = await again((net) => { net.says = (r) => (r === BITRELAY ? SIGN_IN : undefined); });
  expect([c.thin, c.bitrelay, c.asksSignIn]).toEqual([[], "today", true]);
  const day = await again((net) => { net.says = (r) => (r === BITRELAY ? "rejected: restricted: the relay is full for today" : undefined); });
  expect([day.c.bitrelay, day.c.asksSignIn]).toEqual(["today", false]);
});

test("copied at the next visit, one place more and no further, without a signature; and a look has to show it", async () => {
  const { net, cloud, c, at, of } = await again((net) => [NOS, SNORT, MOM, BITRELAY].forEach((r) => net.silent.add(r)));
  const piece = c.thin![0]!;
  net.silent.clear();
  net.signed.length = net.sent.length = 0;
  const next = cloud(), rest = new Rests();
  expect(await next.copy(piece, of, rest)).toBe("sent");
  expect([net.sent, net.signed, at(piece).length]).toEqual([[NOS], [], 2]);
  expect(await next.copy(piece, of, rest)).toBe("whole");
  expect(net.sent.length).toBe(1);
});

test("a relay that says yes and keeps nothing never counts", async () => {
  const { net, db, cloud, c, of } = await again((net) => [NOS, SNORT, MOM, BITRELAY].forEach((r) => net.silent.add(r)));
  net.silent.clear();
  net.silent.add(SNORT); net.silent.add(MOM);
  db.get(NOS)!.set = () => db.get(NOS)!;
  const next = cloud(), rest = new Rests();
  for (let i = 0; i < 3; i++) expect(await next.copy(c.thin![0]!, of, rest)).toBe("sent");
});

test("one that refuses is left alone for a while, but still asked; the next one gets it", async () => {
  const { net, cloud, c, at, of } = await again((net) => [NOS, SNORT, MOM, BITRELAY].forEach((r) => net.silent.add(r)));
  net.silent.clear(); net.sent.length = 0;
  net.says = (r) => (r === NOS || r === SNORT ? "rejected: rate-limited: slow down" : undefined);
  const next = cloud(), rest = new Rests(), heard: string[] = [];
  expect(await next.copy(c.thin![0]!, of, rest, (r, said) => heard.push(r + " " + said))).toBe("sent");
  expect([net.sent, heard.length, at(c.thin![0]!)]).toEqual([[NOS, SNORT, MOM], 2, [PRIMAL, MOM].sort((a, b) => DEFAULT_RELAYS.indexOf(a) - DEFAULT_RELAYS.indexOf(b))]);
  net.sent.length = 0;
  await next.copy(c.thin![1]!, of, rest);
  expect(net.sent).toEqual([MOM]);
  net.sent.length = 0; now += RESTS.refused + 1; net.says = () => undefined;
  await next.copy(c.thin![2]!, of, rest);
  expect(net.sent).toEqual([NOS]);
});

test("a record that a newer one stands in for is let go, and none goes to BitRelay from here", async () => {
  const { net, cloud, c, next, rows, of } = await again((net) => [NOS, SNORT, MOM, BITRELAY].forEach((r) => net.silent.add(r)));
  const tip = c.thin!.at(-1)!;
  const queued = { ...of, since: clock * 1000 };
  now = queued.since;
  net.silent.clear(); net.silent.add(NOS); net.silent.add(SNORT); net.silent.add(MOM); net.sent.length = 0;
  expect(await cloud().copy(c.thin![0]!, of, new Rests())).toBe("later");
  expect(net.sent).toEqual([]);
  net.silent.clear();
  await cloud().save(await draw(next), rows);
  expect(await cloud().copy(tip, queued, new Rests())).toBe("gone");
});

test("both signed heads establish their order without a local date", async () => {
  const { net, cloud, c, next, rows, of, db } = await again((net) => [NOS, SNORT, MOM, BITRELAY].forEach((r) => net.silent.add(r)));
  const tip = c.thin!.at(-1)!, earlier = db.get(PRIMAL)!.get(tip[1])!;
  net.silent.clear();
  await cloud().save(await draw(next), rows);
  expect(await cloud().copy(tip, of, new Rests())).toBe("later");
  db.get(PRIMAL)!.set(tip[1], earlier);
  expect(await cloud().copy(tip, of, new Rests())).toBe("gone");
});

const hex = (n: number) => n.toString(16).padStart(64, "0");
test("a newly signed piece starts a fresh wait at the same root", () => {
  const list = new Copies(small().store, "k"), world = "a".repeat(24);
  list.put(world, hex(1), [[hex(2), hex(3)]]);
  now += 60_000;
  list.put(world, hex(1), [[hex(4), hex(3)]]);
  expect(list.all()[0]![3]).toBe(now);
});

test("the note on the device: by version, record by record, and nothing it doesn't understand", () => {
  const { raw, store } = small();
  const [w, v] = ["a".repeat(24), "b".repeat(24)], list = new Copies(store, "k");
  list.put(w, hex(1), [[hex(2), hex(3)], [hex(4), hex(5)]]);
  list.put(v, hex(6), [[hex(7), hex(8)]]);
  list.done(hex(2));
  expect(new Copies(store, "k").all()).toEqual([[v, hex(6), [[hex(7), hex(8)]], now, 0], [w, hex(1), [[hex(4), hex(5)]], now, 0]]);
  // An older save goes behind, and one that is noted again keeps its day.
  now += 5; list.put(v, hex(6), [[hex(7), hex(8)]], true);
  expect(list.all().map((x) => [x[0], x[3], x[4]])).toEqual([[w, now - 5, 0], [v, now - 5, 1]]);
  // Forty are noted at most. The last older save makes way for another; a new save's note never does.
  const many = new Copies(small().store, "k"), world = (n: number) => n.toString(16).padStart(24, "0"), one: Piece[] = [[hex(2), hex(3)]];
  for (let n = 0; n < 39; n++) many.put(world(n), hex(1), one);
  many.put(v, hex(6), one, true); many.put(w, hex(1), one, true);
  expect([many.all().length, many.all().some((x) => x[0] === v), many.all().at(-1)![0]]).toEqual([40, false, w]);
  many.put(world(39), hex(1), one); many.put(v, hex(6), one, true);
  expect([many.all().length, many.all().every((x) => !x[4])]).toEqual([40, true]);
  list.done(hex(7)); list.put(w, hex(1), []);
  expect(raw.size).toBe(0);
  raw.set("k", JSON.stringify([[w, "x", []], "no", [w, hex(1), [["bad"], [hex(4), hex(5)]]]]));
  expect(list.all()).toEqual([[w, hex(1), [[hex(4), hex(5)]], now, 0]]);
});

test("what a relay refused with is kept in its words; a clear no holds for a day, too fast doesn't", () => {
  const { store } = small(), no = new Refusals(store, "k");
  expect([no.add(NOS, "1".repeat(64), "timeout"), no.add(NOS, "1".repeat(64), "rejected: rate-limited: slow down"), no.closed(NOS, "1".repeat(64))]).toEqual([false, false, false]);
  expect([no.add(SNORT, "1".repeat(64), "rejected: blocked: not on the list"), no.closed(SNORT, "1".repeat(64)), no.closed(SNORT, "2".repeat(64)), no.closed(PRIMAL, "1".repeat(64))]).toEqual([true, true, false, false]);
  for (const e of ["a", "b"]) no.add(SNORT, e.repeat(64), "rejected: blocked: not on the list");
  expect(no.closed(SNORT, "c".repeat(64))).toBe(true);
  expect(no.all().map((r) => r[3])).toContain("blocked: not on the list");
  // Too large is said of the record: three of them don't close the relay to a small one.
  for (const e of ["d", "e", "f"]) no.add(MOM, e.repeat(64), "rejected: invalid: too large");
  expect([no.closed(MOM, "d".repeat(64)), no.closed(MOM, "9".repeat(64))]).toEqual([true, false]);
  now += 86_400_001;
  expect(no.closed(SNORT, "1".repeat(64))).toBe(false);
});

test("the newest version of each world is looked at first, then the named ones, then the rest", () => {
  const row = (world: string, date: number, event: string) => ({ world, date, event, address: "x", root: event }) as Entry;
  const older = { kept: [{ event: "a1", name: "First hut" }] } as never;
  expect(toLookAt([row("a", 1, "a1"), row("a", 2, "a2"), row("a", 3, "a3"), row("b", 1, "b1"), row("b", 2, "b2"), { world: "c", date: 9, root: "local" } as Entry], older).map((r) => r.event)).toEqual(["a3", "b2", "a1", "a2", "b1"]);
});

/** Ten worlds saved with every relay well, and then found on one relay only, as an evening behind a VPN leaves them. */
async function ten() {
  const all = setup();
  let rows: Entry[] = [];
  for (let n = 0; n < 10; n++) rows = await all.cloud().save(await draw(), rows);
  await new Promise((r) => setTimeout(r, 20));
  for (const [r, db] of all.db) if (r !== PRIMAL) db.clear();
  const { raw, store } = small(), state = { quiet: true, free: true };
  // The rows are what this page read when it opened, not what the account has now.
  const visit = () => { forgetRelays(); const care: Caretaker = new Caretaker(store, "p:", { rows: () => rows, older: () => undefined, cloud: () => Object.assign(all.cloud(), { refusals: care.refusals }), changed: () => {}, free: () => state.free, quiet: () => state.quiet, slow: () => false }); return care; };
  /** Goes on for so many turns with the page's two clocks, one for copying and one for looking; whichever is due first. */
  const clocks = new WeakMap<Caretaker, { copy?: number; look?: number }>();
  const goes = async (care: Caretaker, turns: number) => {
    const due = clocks.get(care) ?? { copy: now, look: now };
    clocks.set(care, due);
    for (let n = 0; n < turns; n++) {
      if (due.copy === undefined && due.look === undefined) return n;
      const copy = (due.copy ?? Infinity) <= (due.look ?? Infinity);
      now = Math.max(now, copy ? due.copy! : due.look!);
      const s = await (copy ? care.copyNext() : care.lookNext());
      due[copy ? "copy" : "look"] = s === undefined ? undefined : now + s * 1000;
      // Something new to copy starts that clock again.
      if (!copy) due.copy ??= now + 4000;
    }
    return turns;
  };
  const single = () => { const at = new Map<string, string[]>(); for (const [r, db] of all.db) for (const e of db.values()) at.set(e.id, [...(at.get(e.id) ?? []), r]); return [...at.values()].filter((r) => !inTwoPlaces(r)).length; };
  all.net.signed.length = all.net.sent.length = 0;
  return { ...all, rows, raw, store, state, visit, goes, single };
}

test("ten worlds on one relay only: each gets a second place, one after the other, without a signature and never to BitRelay from here", async () => {
  const { net, visit, goes, single } = await ten(), before = single();
  expect(before).toBeGreaterThan(20);
  expect(await goes(visit(), 400)).toBeLessThan(400);
  expect([net.signed, net.sent.includes(BITRELAY)]).toEqual([[], false]);
  // The list itself is put back by reading it.
  expect(single()).toBe(0);
  // Seen in two places: the next visit asks for nothing again.
  net.sent.length = net.asked = 0;
  expect(await goes(visit(), 400)).toBeLessThan(5);
  expect([net.sent, net.asked]).toEqual([[], 0]);
}, 60_000);

test("a relay that is full in the middle isn't asked again that day, and another takes the rest", async () => {
  const { net, visit, goes, single } = await ten();
  let took = 0;
  net.says = (r, list) => (r === NOS && !list && ++took > 6 ? "rejected: restricted: storage full" : undefined);
  await goes(visit(), 400);
  expect([took, single()]).toEqual([9, 0]);
}, 60_000);

test("closed in the middle: the next visit goes on where this one ended", async () => {
  const { net, visit, goes, single } = await ten(), before = single(), care = visit();
  await goes(care, 24);
  care.stop();
  const half = single(), sent = net.sent.length;
  expect(half).toBeLessThan(before);
  expect(half).toBeGreaterThan(0);
  expect(await care.copyNext()).toBeUndefined();
  now += 60_000;
  await goes(visit(), 400);
  expect(single()).toBe(0);
  // Nothing went out twice.
  expect(net.sent.length).toBeLessThanOrEqual(before);
  expect(sent).toBeGreaterThan(0);
}, 60_000);

test("nobody is disturbed: older saves wait while somebody builds, and all of it waits for a save", async () => {
  const { net, state, visit, goes } = await ten(), care = visit();
  state.quiet = false;
  expect([await care.lookNext(), net.sent]).toEqual([30, []]);
  state.quiet = true;
  for (let n = 0; n < 60 && !net.sent.length; n++) await goes(care, 1);
  const sent = net.sent.length;
  state.quiet = false;
  expect([await care.copyNext(), net.sent.length]).toEqual([30, sent]);
  state.quiet = true; state.free = false;
  expect([await care.copyNext(), await care.lookNext(), net.sent.length]).toEqual([5, 30, sent]);
}, 60_000);

test("deleted on another device while this one is still copying: not one more record of it goes anywhere", async () => {
  const { net, db, rows, cloud, visit, goes } = await ten(), care = visit(), first = toLookAt(rows)[0]!;
  // It has begun: this world is the first, and one of its records went out.
  for (let n = 0; n < 60 && !net.sent.length; n++) await goes(care, 1);
  expect(care.since(first)).toBeDefined();
  const spots = () => [...db].flatMap(([r, m]) => [...m.values()].map((e) => r + e.id)), other = cloud();
  await other.index();
  await other.remove(first.world, rows);
  await new Promise((r) => setTimeout(r, 20));
  expect((await cloud().index()).some((r) => r.world === first.world)).toBe(false);
  const ids = new Set(await cloud().onlyOnce(first, new Rests(), true).then((p) => p!.map(([e]) => e))), before = spots().filter((s) => ids.has(s.slice(-64)));
  expect(ids.size).toBeGreaterThan(0);
  await goes(care, 60);
  expect(spots().filter((s) => ids.has(s.slice(-64))).sort()).toEqual(before.sort());
  // The others went on.
  expect(net.sent.length).toBeGreaterThan(5);
}, 60_000);

/** BitRelay wants a sign-in, and BitLogin sends the record on as `hands` says. */
async function handed(hands: (e: NostrEvent) => Promise<{ ok: boolean; why?: string; said?: string } | null>) {
  const all = setup(), { store } = small(), who = Object.assign(all.signer, { canRelayPublish: true, onChange: () => () => {}, relayPublish: hands });
  vi.stubGlobal("localStorage", store);
  const send = publishWithRoom(() => who as never, all.publish, { storage: store, query: all.query as never });
  const first = await draw(), rows = await all.cloud(send).save(first, []);
  all.net.says = (r) => (r === BITRELAY ? SIGN_IN : undefined);
  const c = all.cloud(send);
  await c.save(await draw(first), rows);
  return { ...all, c, store };
}

test("handed to BitRelay after its sign-in: it has all of it, and nothing is said", async () => {
  const { c, signer } = await handed(async () => ({ ok: true }));
  expect([c.bitrelay, c.thin, savesOwed(signer.pubkey).size]).toEqual([undefined, [], 0]);
}, 30_000);

test("BitRelay takes its time: still on its way, never a full day; and once it has it, the save knows by itself", async () => {
  let open!: () => void;
  const gate = new Promise<void>((done) => (open = done)), { c, signer } = await handed(async () => (await gate, { ok: true }));
  expect([c.bitrelay, c.thin]).toEqual(["later", []]);
  expect(savesOwed(signer.pubkey).size).toBeGreaterThan(1);
  open();
  for (let n = 0; n < 200 && c.bitrelay; n++) await new Promise((r) => setTimeout(r, 10));
  expect([c.bitrelay, savesOwed(signer.pubkey).size]).toEqual([undefined, 0]);
}, 30_000);

test("the person's room there is full: that is said, and nothing is owed", async () => {
  const { c } = await handed(async () => ({ ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full: 10 MB kept." }));
  expect([c.bitrelay, c.roomSize]).toEqual(["full", 10_000_000]);
}, 30_000);

test("eight that nobody takes don't stand in the way: the ninth still gets its second place", async () => {
  const { net, db, rows, raw, visit, goes, single } = await ten(), order = toLookAt(rows), small = order[8]!;
  // Behind a VPN: two are silent, and the one that is left refuses all of the first eight for good. Those were noted in an earlier visit.
  [NOS, MOM, BITRELAY].forEach((r) => net.silent.add(r));
  const first = visit();
  const refused = new Set<string>();
  net.takes = (r, e) => (r === SNORT && refused.has(e.id) ? "rejected: invalid: too large" : undefined);
  for (const r of order.slice(0, 8)) {
    const thin = (await (first as unknown as { page: { cloud(): Cloud } }).page.cloud().onlyOnce(r, new Rests(), true))!;
    for (const [e] of thin) refused.add(e);
    first.put(r.world, r.root, thin, true);
  }
  expect(JSON.parse(raw.get("p:copies")!)).toHaveLength(8);
  first.stop();
  const care = visit(), done = () => care.since(small) === undefined && [...db.get(SNORT)!.values()].length > 0;
  const from = now;
  let turns = 0;
  for (; turns < 300 && !(done() && raw.get("p:copied")?.includes(small.event!.slice(0, 16))); turns++) await goes(care, 1);
  expect(turns).toBeLessThan(300);
  expect(now - from).toBeLessThan(3_600_000);
  // Less than an hour of the page's clock; and the eight are still noted.
  expect(JSON.parse(raw.get("p:copies")!).filter((t: unknown[]) => order.slice(0, 8).some((r) => r.world === t[0]))).toHaveLength(8);
  expect(single()).toBeGreaterThan(0);
}, 60_000);

test("a second yes that comes a moment later still counts for the save", async () => {
  const all = setup(), first = await draw(), rows = await all.cloud().save(first, []);
  // Only one answers at once; the next one's yes comes after the save would have ended.
  [NOS, MOM, BITRELAY].forEach((r) => all.net.silent.add(r));
  const slow: typeof publishEvent = async (urls, e, ms, o) => {
    const got = await all.publish(urls, e, ms, o), { [SNORT]: late, ...now } = got.relays;
    if (late) setTimeout(() => o?.onLate?.({ [SNORT]: late }), 60);
    return { relays: now };
  };
  const c = all.cloud(slow);
  c.lateYes = 1000;
  await c.save(await draw(first), rows);
  expect(c.thin).toEqual([]);
}, 30_000);

/** Ten worlds on one public relay, and BitLogin sending them on to BitRelay as `hands` says. */
async function toHand(hands: (e: NostrEvent, n: number) => { ok: boolean; why?: string; said?: string } | undefined = () => undefined) {
  const all = await ten(), order: string[] = [], state = { rows: all.rows, account: undefined as Entry[] | undefined, older: undefined as Older | undefined, quiet: true }, seen = { most: 0, lists: 0 };
  const visit = () => {
    forgetRelays();
    const who = { ...all.signer, canRelayPublish: true, onChange: () => () => {}, relayPublish: async (e: NostrEvent) => {
      const no = hands(e, order.push(e.id));
      if (!no) all.db.get(BITRELAY)!.set(getTagValue(e, "d")!, e);
      return no ?? { ok: true };
    } };
    return new Handing(all.store, "p:", {
      rows: () => state.rows, older: () => state.older, records: (r, newest) => all.cloud().records(r, newest), quiet: () => state.quiet, can: () => true,
      account: async () => state.account ?? all.cloud().index(),
      hand: (ids, o) => (seen.lists++, handOverSaves(who as never, ids, { ...o, storage: all.store as Storage, query: all.query as never, publish: all.publish })),
    });
  };
  /** One visit to its end: how many records went in it. */
  const goes = async (h: Handing) => {
    const from = order.length;
    for (let s = await h.next(), n = 0; s !== undefined && n < 30; s = await h.next(), n++) now += s * 1000;
    return order.length - from;
  };
  const has = async (r: Entry) => (await all.cloud().records(r, true))!.map((id) => [...all.db.get(BITRELAY)!.values()].some((e) => e.id === id));
  return { ...all, order, state, seen, visit, goes, has };
}

test("a part is sought at increasing intervals while other versions go on", async () => {
  const { store } = small(), part = hex(1), startDate = now;
  const rows = await Promise.all(Array.from({ length: 11 }, async (_, i) => ({
    ...(await draw()).info, date: startDate + i, event: (i + 1).toString(16).repeat(64), address: hex(i + 2),
  })));
  const first = rows.at(-1)!, batches: string[][] = [];
  store.setItem("p:handed", JSON.stringify([first.event.slice(0, 16)]));
  const visit = async () => {
    const h = new Handing(store, "p:", {
      rows: () => rows, older: () => undefined, account: async () => rows, quiet: () => true, can: () => true,
      records: async (r) => r === first ? [part, r.event!] : [r.event!],
      hand: async (ids, o) => {
        batches.push(ids);
        expect(o.most).toBeLessThanOrEqual(40);
        const gone = ids.filter((id) => id === part);
        return { done: ids.length - gone.length, left: [], gone };
      },
    });
    for (let i = 0; i < 4 && await h.next() === HAND.next; i++) now += HAND.next * 1000;
  };
  await visit();
  expect(batches.map((ids) => ids.length)).toEqual([11, 1]);
  expect(batches.flat()).toEqual([part, ...rows.map((r) => r.event).reverse()]);
  batches.length = 0;
  const start = now;
  for (const minutes of [0, 9, 10, 20, 30, 60, 70]) {
    now = start + minutes * 60_000;
    await visit();
    expect(batches).toHaveLength([0, 10, 30, 70].filter((m) => m <= minutes).length);
  }
  expect(batches.every((ids) => ids.length === 2 && ids[0] === part && ids[1] === first.event)).toBe(true);
  rows.pop();
  now += 86_400_000;
  await visit();
  expect(batches).toHaveLength(4);
});

test("handing over ended, and a save made later in the same visit still gets its turn", async () => {
  const { store } = small(), one = "a".repeat(64), two = "b".repeat(64), rows = [{ ...(await draw()).info, date: now, event: one, address: hex(2) }], went: string[][] = [], was = { ...HAND };
  Object.assign(HAND, { arrived: .02, next: .02 });
  const h = new Handing(store, "p:", { rows: () => rows, older: () => undefined, account: async () => rows, quiet: () => true, can: () => true,
    records: async (r) => [r.event!], hand: async (ids) => (went.push(ids), { done: ids.length, left: [], gone: [] }) });
  const wait = () => new Promise((r) => setTimeout(r, 250));
  try {
    h.start();
    await wait();
    expect(went).toEqual([[one]]);
    rows.unshift({ ...(await draw()).info, date: now + 1, event: two, address: hex(4) });
    h.start();
    await wait();
    expect(went).toEqual([[one], [two]]);
  } finally {
    h.stop();
    Object.assign(HAND, was);
  }
});

test("ten worlds from before go to the person's room by themselves: one version after the other, its own record after its parts", async () => {
  const { order, rows, cloud, net, visit, goes, has } = await toHand(), want: string[] = [];
  for (const r of toLookAt(rows)) want.push(...(await cloud().records(r, true))!);
  expect(want.length).toBeGreaterThan(20);
  let visits = 0;
  for (; order.length < want.length && visits < 5; visits++) expect(await goes(visit())).toBeLessThanOrEqual(40);
  expect(order).toEqual(want);
  expect((await Promise.all(rows.map(has))).flat().every(Boolean)).toBe(true);
  expect(net.signed).toEqual([]);
  // It is all there: another visit asks for nothing.
  await goes(visit());
  net.asked = 0;
  expect([await goes(visit()), net.asked]).toEqual([0, 0]);
}, 60_000);

test("the room is full in the middle: it ends there, and goes on another day", async () => {
  let room = 7;
  const { order, rows, visit, goes, has } = await toHand((_e, n) => (n > room ? { ok: false, why: "full", said: "restricted: your 10 MB on BitRelay is full: 10 MB kept." } : undefined));
  expect(await goes(visit())).toBe(8);
  now += 3_600_000;
  expect(await goes(visit())).toBe(0);
  room = 1000;
  now += 86_400_000;
  for (let n = 0; n < 5; n++) await goes(visit());
  expect((await Promise.all(rows.map(has))).flat().every(Boolean)).toBe(true);
  // Only the refused one went twice.
  expect(order.length - new Set(order).size).toBe(1);
}, 60_000);

test("the page is closed in the middle: nothing more goes, and the next visit goes on where it was", async () => {
  let open: Handing | undefined;
  const { order, rows, visit, goes, has } = await toHand((_e, n) => { if (n === 7) open?.stop(); return undefined; });
  open = visit();
  expect(await goes(open)).toBe(7);
  open = undefined;
  for (let n = 0; n < 5; n++) await goes(visit());
  expect((await Promise.all(rows.map(has))).flat().every(Boolean)).toBe(true);
  expect(new Set(order).size).toBe(order.length);
}, 60_000);

test("deleted on another device meanwhile: that world doesn't go, the others do", async () => {
  const all = await toHand(), last = toLookAt(all.rows).at(-1)!, its = (await all.cloud().records(last, true))!;
  all.state.account = all.rows.filter((r) => r !== last);
  for (let n = 0; n < 5; n++) await all.goes(all.visit());
  expect(all.order.filter((id) => its.includes(id))).toEqual([]);
  expect((await Promise.all(all.rows.filter((r) => r !== last).map(all.has))).flat().every(Boolean)).toBe(true);
}, 60_000);

test("sixty an hour are through: it ends without a word, and the next visit goes on", async () => {
  let many = 5;
  const { order, rows, visit, goes, has } = await toHand((_e, n) => (n > many ? { ok: false, said: "rate-limited: too many older saves this hour" } : undefined));
  expect(await goes(visit())).toBe(6);
  many = 1000;
  for (let n = 0; n < 5; n++) await goes(visit());
  expect((await Promise.all(rows.map(has))).flat().every(Boolean)).toBe(true);
  expect(order.length - new Set(order).size).toBe(1);
}, 60_000);

test("while somebody plays nothing goes; begun meanwhile, the one on its way is the last", async () => {
  const all = await toHand((_e, n) => { if (n === 3) all.state.quiet = false; return undefined; }), page = all.visit();
  all.state.quiet = false;
  expect([await page.next(), all.seen.lists]).toEqual([HAND.busy, 0]);
  all.state.quiet = true;
  const run = page.next();
  await new Promise((r) => setTimeout(r, 1500));
  expect(all.order).toHaveLength(3);
  all.state.quiet = true;
  await run;
  expect(all.order.length).toBeGreaterThan(10);
}, 60_000);

test("of a world's versions the newest goes, and those kept by name; the others leave the room to the next save", async () => {
  const all = await toHand(), first = await draw();
  let rows = await all.cloud().save(first, all.rows), next = first;
  for (let n = 0; n < 3; n++) rows = await all.cloud().save((next = await draw(next)), rows);
  all.db.get(BITRELAY)!.clear();
  const its = rows.filter((r) => r.world === first.info.world).sort((a, b) => b.date - a.date);
  expect(its).toHaveLength(4);
  all.state.rows = its;
  all.state.older = { kept: [{ event: its[2]!.event!, at: 1, name: "Before the storm" }] } as unknown as Older;
  await all.goes(all.visit());
  expect(its.map((r) => all.order.includes(r.event!))).toEqual([true, false, true, false]);
}, 60_000);
