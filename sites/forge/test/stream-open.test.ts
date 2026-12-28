import { beforeEach, expect, test, vi } from "vitest";
import { finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent } from "@nswp/core";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { walls } from "./rich-world.js";

const large = largeStore(), small = memory();
vi.stubGlobal("indexedDB", large.indexedDB);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("localStorage", small.store);
const { Cloud } = await import("../src/cloud.js"), { device } = await import("../src/device.js"), { id, Library, pack, thumbnail } = await import("../src/library.js");
const { stampOf, worldText } = await import("../src/lasting-table.js"), { packEdits, editsSlot } = await import("../src/stream-edits.js"), { withOurs, withTheirs, retrieve, whenFree, withTable } = await import("../src/stream-open.js"), { deviceEdits, dropEdits, keepEdit } = await import("../src/stream-device.js");
const { Lasting } = await import("../src/stream-state.js"), { NewerForm, streamed } = await import("../src/streamed.js"), { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { Late, Newer, Unsure, Untabled } = await import("../src/sending.js");
import type { Document, Entry } from "../src/library.js";
import type { Base } from "../src/stream-open.js";
import type { Recipe } from "../src/voxel/recipe.js";

/** The world the tables here are for, where it doesn't matter which. */
const W = "a".repeat(24);

beforeEach(() => { large.raw.clear(); small.raw.clear(); streamed.open = false; });
const key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey), world = "https://forge.bitblocks.network";
let clock = 1800000000;
/** An account whose relays keep the newest at each address. */
function account() {
  const db = new Map<string, NostrEvent>(), asked: Filter[] = [], signed: string[] = [], calls: string[] = [], net = { hide: (_: string) => false, silent: (_: string) => false };
  const seal = (slot: string, data: string) => finalizeEvent(sealSave({ conversationKey, world, slot, data, now: ++clock })!, key);
  const signer = { state: "unlocked" as const, pubkey, guest: false, device: false, sign: async () => null, find: async (slot: string) => (calls.push("find " + slot.replace(/[0-9a-f]{24}/, "…")), saveAddress(conversationKey, world, slot)),
    open: async (e: NostrEvent) => { const o = openSave(e, { conversationKey, world, pubkey }); calls.push("open " + o?.slot.replace(/[0-9a-f]{24}/, "…")); return o; },
    save: async (slot: string, data: string) => (calls.push("save " + slot.replace(/[0-9a-f]{24}/, "…")), signed.push(slot), seal(slot, data)) };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter;
    asked.push(f);
    return { relays: Object.fromEntries(urls.map((u) => [u, net.silent(u) ? "timeout" : "eose"])), events: urls.every(net.silent) ? [] : [...db.values()].filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)) && !net.hide(openSave(e, { conversationKey, world, pubkey })!.slot)) };
  };
  const publish = async (urls: string[], e: NostrEvent) => { db.set(getTagValue(e, "d")!, e); return { relays: Object.fromEntries(urls.map((u) => [u, "ok"])) }; };
  const cloud = () => { const c = new Cloud(signer, query, publish); c.waits = [0, 1, 1, 1]; return c; };
  return { cloud, asked, signed, calls, net, put: (slot: string, data: string) => publish(["x"], seal(slot, data)), write: (slot: string, data: string) => { const e = seal(slot, data); void publish(["x"], e); return e; } };
}
const stroke = (n: number) => ({ id: n, op: "dig" as const, pointsMm: [[n * 1000, 0, 0]] as [number, number, number][], radiusMm: 1500 });
const strokes = (n: number): Recipe => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => stroke(i + 1)) });
const docOf = async (recipe: Recipe, made?: Document["made"], of = made?.world ?? id()): Promise<Document> => ({ recipe, ...(made ? { made } : {}), info: { world: of, root: await stateRoot(recipe), name: "Little", seed: recipe.seed, parent: null, date: ++clock * 1000, thumb: thumbnail([]), count: recipe.edits.length } });
/** A version of one stroke, and three edits after it. */
async function drawn(of = id()) {
  const start = strokes(1), names = await Lasting.open(start, undefined, { name: "Robin", kind: "person" }, true, of), made = names.table(start), on = await stampOf(start, made);
  const edits = [2, 3, 4].map((n) => names.change(strokes(n), on)!);
  return { doc: await docOf(start, made), edits, on, last: strokes(4), full: names.table(strokes(4)) };
}

test("a world comes back from the account with its names, and its own hash is the same", async () => {
  const { cloud } = account(), { doc } = await drawn(), rows = await cloud().save(doc, []);
  expect(await cloud().exact(rows[0]!.event!)).toEqual(doc);
  expect(rows[0]!.root).toBe(await stateRoot(doc.recipe));
});

test("the edits on this device are put onto the version, and nothing of today's Forge counts or clears them", async () => {
  const { doc, edits, last, full } = await drawn(), base = { recipe: doc.recipe, made: doc.made! }, w = doc.info.world;
  await expect(keepEdit(null, w, edits[0]!)).rejects.toThrow("aren't written");
  streamed.open = true;
  for (const who of [null, pubkey]) {
    const lib = new Library(device, who);
    await lib.put(doc.info, doc.recipe, true, doc.made);
    for (const e of [edits[2]!, edits[0]!, edits[1]!, edits[1]!]) await keepEdit(who, w, e);
    const got = await withOurs(who, w, (await lib.get(doc.info))!);
    expect(got.recipe).toEqual(last);
    expect(got.kept!.recipe).toEqual(doc.recipe);
    expect(await device.roots(lib.prefix)).toEqual([doc.info.root]);
    await device.forget(lib.prefix, await device.roots(lib.prefix));
    expect(await deviceEdits(who, w, doc.made)).toHaveLength(3);
    // Of another world, or another person: not theirs.
    expect(await deviceEdits(who, id())).toEqual([]);
    expect(await withOurs(who, id(), base)).toEqual(base);
  }
  expect([...large.raw.keys()].filter((k) => k.startsWith("forge-edits:")).every((k) => !k.startsWith("forge:") && !k.startsWith("near:"))).toBe(true);
  // A version that has them all: they may go, and are needed no more.
  expect(await deviceEdits(pubkey, w, full)).toEqual([]);
  await dropEdits(pubkey, w, full);
  expect(await deviceEdits(pubkey, w)).toEqual([]);
  expect(await deviceEdits(null, w)).toHaveLength(3);
});

test("an entry of a form this Forge doesn't know shuts the world, and stays", async () => {
  const { doc, edits } = await drawn(), w = doc.info.world, base = { recipe: doc.recipe, made: doc.made! };
  streamed.open = true;
  await keepEdit(null, w, edits[0]!);
  const at = [...large.raw.keys()].find((k) => k.startsWith("forge-edits:"))!, kept = String(large.raw.get(at));
  for (const wrong of [kept.replace('"v":1', '"v":2'), "{", kept.replace('"stroke"', '"cloud"')]) {
    large.raw.set(at, wrong);
    const got = await withOurs(null, w, base);
    expect(got.shut).toBe("This world has newer changes that this Forge can't read yet. Reload to get the newest Forge.");
    expect(got.recipe).toEqual(doc.recipe);
    expect(large.raw.get(at)).toBe(wrong);
  }
  // Damaged: the world opens all the same.
  large.raw.set(at, kept.replace('"t":1', '"t":-1'));
  expect(await withOurs(null, w, base)).toMatchObject({ recipe: doc.recipe, shut: expect.stringContaining("can't be read") });
  large.raw.set(at, kept);
  // The version lost its names, by a page of an older Forge: the edits are there, and can't be put anywhere.
  expect((await withOurs(null, w, { recipe: doc.recipe })).shut).toContain("newer changes");
});

test("a page that knows no names doesn't write over them on the device", async () => {
  const { doc } = await drawn(), lib = new Library(device, null);
  large.raw.set(lib.prefix + "last", "x");
  await device.prepare(lib.prefix);
  await lib.put(doc.info, doc.recipe, true, doc.made);
  await lib.put(doc.info, doc.recipe);
  expect(await device.body(lib.prefix + doc.info.root + ":" + doc.info.world)).toBe(worldText(doc.recipe, doc.made));
  expect((await lib.get(doc.info))!.made).toEqual(doc.made);
});

test("edits in the account: found with one question, put onto the version, and never saved over", async () => {
  const { cloud, asked, put, signed } = account(), { doc, edits, on, last, full } = await drawn(), w = doc.info.world, base = { recipe: doc.recipe, made: doc.made! };
  const rows = await cloud().save(doc, []);
  const look = () => withTheirs(pubkey, w, base, base, () => cloud().edits(w));
  expect(await look()).toBeUndefined();
  await put(editsSlot(w), await packEdits(on, edits));
  const found = async () => { asked.length = 0; const got = await look(); return got; };
  const got = (await found())!;
  expect(got.recipe).toEqual(last);
  expect(new Set(asked.filter((f) => f["#d"]).map((f) => JSON.stringify(f["#d"]))).size).toBe(1);
  // The version on this device is behind: a save from it is refused, before any piece is written.
  signed.length = 0;
  const next = await docOf(strokes(2), doc.made, w);
  next.info.parent = doc.info.root;
  await expect(cloud().save(next, rows)).rejects.toBeInstanceOf(Newer);
  await expect(cloud().save({ recipe: next.recipe, info: next.info }, rows)).rejects.toBeInstanceOf(Newer);
  expect(signed).toEqual([]);
  // One that has them all in it is saved.
  const whole = await docOf(last, full, w);
  whole.info.parent = doc.info.root;
  const all = await cloud().save(whole, rows);
  expect(await cloud().exact(all[0]!.event!)).toEqual(whole);
  expect(await withTheirs(pubkey, w, { recipe: last, made: full }, { recipe: last, made: full }, () => cloud().edits(w))).toBeUndefined();
});

test("a missing edit shuts the world, until the account brings it", async () => {
  const { cloud, put } = account(), { doc, edits, on, last } = await drawn(), w = doc.info.world, base = { recipe: doc.recipe, made: doc.made! }, words = "some of them are missing here";
  streamed.open = true;
  for (const e of [edits[0]!, edits[2]!]) await keepEdit(pubkey, w, e);
  expect(await withOurs(pubkey, w, base)).toEqual({ ...base, shut: expect.stringContaining(words) });
  expect(await deviceEdits(pubkey, w)).toHaveLength(2);
  const look = () => withTheirs(pubkey, w, base, base, () => cloud().edits(w));
  // In the account the same one is missing, or it has the one and not the last.
  await put(editsSlot(w), await packEdits(on, [edits[0]!, edits[2]!]));
  expect((await look())!.shut).toContain(words);
  await put(editsSlot(w), await packEdits(on, edits.slice(0, 2)));
  expect(await look()).toMatchObject({ recipe: last, kept: base });
  expect((await look())!.shut).toBeUndefined();
});

test("the edits are found the first time and not the second: nobody saved, and the save goes on", async () => {
  const { cloud, put, net, signed } = account(), { doc, edits, on, last, full } = await drawn(), w = doc.info.world, rows = await cloud().save(doc, []), slot = editsSlot(w);
  await put(slot, await packEdits(on, edits));
  const whole = await docOf(last, full, w), from = signed.length;
  whole.info.parent = doc.info.root;
  net.hide = (s) => s === slot && signed.length > from;
  const all = await cloud().save(whole, rows);
  expect(all[0]!.root).toBe(whole.info.root);
  // Not found the first time, and then it is: with edits this version hasn't got, or with none it hasn't.
  net.hide = () => false;
  const next = await Lasting.open(last, full, { name: "Robin", kind: "person" }, true), to = await stampOf(last, full), more = next.change(strokes(5), to)!;
  await put(slot, await packEdits(to, [more]));
  const behind = await docOf(normalize({ ...last, edits: [...last.edits, { ...stroke(5), radiusMm: 2000 }] }), full, w), ahead = await docOf(strokes(5), next.table(strokes(5)), w);
  behind.info.parent = ahead.info.parent = whole.info.root;
  behind.made = (await Lasting.open(last, full, { name: "Robin", kind: "person" })).table(behind.recipe);
  // Every look asks several relays: hidden until the pieces of the version are written.
  const until = () => { const n = signed.length; net.hide = (s) => s === slot && signed.length === n; };
  until();
  await expect(cloud().save(behind, all)).rejects.toThrow("newer changes in your account");
  until();
  expect((await cloud().save(ahead, all))[0]!.root).toBe(ahead.info.root);
});

test("two devices write to one slot: each keeps what the other left, and an unknown form is never written over", async () => {
  const { cloud, put, signed } = account(), { doc, edits, on, last, full } = await drawn(), w = doc.info.world, base = { recipe: doc.recipe, made: doc.made! };
  await expect(cloud().keepEdits(w, on, doc.made!, edits)).rejects.toThrow("aren't written");
  streamed.open = true;
  const other = await Lasting.open(doc.recipe, doc.made, { name: "Robin", kind: "person" }, true), more = other.change(normalize({ ...doc.recipe, edits: [stroke(1), { ...stroke(2), radiusMm: 2500 }] }), on)!;
  await cloud().keepEdits(w, on, doc.made!, edits);
  await cloud().keepEdits(w, on, doc.made!, [more]);
  await cloud().keepEdits(w, on, doc.made!, edits);
  expect(new Set((await cloud().edits(w))!.edits.map((e) => e.n))).toEqual(new Set([...edits, more].map((e) => e.n)));
  // Four strokes and one: two were made as number 2, and both are there.
  expect((await withTheirs(pubkey, w, base, base, () => cloud().edits(w)))!.recipe.edits).toHaveLength(last.edits.length + 1);
  // A version made after the one they were made on takes along what it hasn't got; one made from another is refused; one that has them all begins anew.
  expect(await cloud().keepEdits(w, "a".repeat(64), { ...full, from: [on] }, [])).toMatchObject({ fits: true, others: true });
  expect((await cloud().edits(w))!.edits.map((e) => e.n)).toEqual([more.n]);
  await expect(cloud().keepEdits(w, "b".repeat(64), { ...full, from: [] }, [])).rejects.toBeInstanceOf(Newer);
  // Nothing new: nothing is signed for it.
  const n = signed.length;
  await cloud().keepEdits(w, "a".repeat(64), { ...full, from: [on] }, [more]);
  expect(signed).toHaveLength(n);
  await put(editsSlot(w), await packEdits(on, edits));
  await cloud().keepEdits(w, "a".repeat(64), { ...full, from: [on] }, edits);
  expect(await cloud().edits(w)).toEqual({ on: "a".repeat(64), upTo: {}, edits: [] });
  await put(editsSlot(w), JSON.stringify({ v: 9 }));
  signed.length = 0;
  await expect(cloud().keepEdits(w, on, doc.made!, edits)).rejects.toBeInstanceOf(NewerForm);
  expect(signed).toEqual([]);
});

test("a save made without seeing the edits loses none of them", async () => {
  const { cloud, put, net } = account(), { doc, edits, on, last } = await drawn(), w = doc.info.world, rows = await cloud().save(doc, []), slot = editsSlot(w);
  await put(slot, await packEdits(on, edits));
  // No look of this save finds the slot, and it is drawn on what was there before.
  net.hide = (s) => s === slot;
  const mine = await Lasting.open(doc.recipe, doc.made, { name: "Robin", kind: "person" }), recipe = normalize({ ...doc.recipe, edits: [stroke(1), { ...stroke(2), radiusMm: 2500 }] }), next = await docOf(recipe, mine.table(recipe), w);
  next.info.parent = doc.info.root;
  const all = await cloud().save(next, rows);
  expect(all[0]!.root).toBe(next.info.root);
  // Opened from the account by anybody: the version, and the edits of before it was made, together.
  net.hide = () => false;
  const back = await cloud().exact(all[0]!.event!), base = { recipe: back.recipe, made: back.made! };
  expect(back.made!.from).toContain(on);
  const got = (await withTheirs(pubkey, w, base, base, () => cloud().edits(w)))!;
  expect(got.shut).toBeUndefined();
  const drew = got.recipe.edits.map((e) => JSON.stringify([e.pointsMm, e.radiusMm])).sort();
  expect(drew).toEqual([...last.edits, recipe.edits[1]!].map((e) => JSON.stringify([e.pointsMm, e.radiusMm])).sort());
  // And the next save from what this device had is refused, now that they are seen.
  const again = await docOf(strokes(3), base.made, w);
  again.info.parent = next.info.root;
  await expect(cloud().save(again, all)).rejects.toBeInstanceOf(Newer);
});

test("a world without names asks for the address of its edits with each look at the world, and signs three times", async () => {
  const { cloud, asked, calls } = account(), one = await docOf(strokes(1)), rows = await cloud().save(one, []);
  // Two looks before the world's own save goes out, and two before the list does: what another device wrote meanwhile is joined in.
  const list = ["find forge-library-v1", "find forge-older-v1", "find forge-kept-v1"], opened = "open forge-library-v1", piece = ["find fg-v-…", "save fg-v-…", "open fg-v-…"];
  const head = ["find fg-h-…", "save fg-h-…"], sent = ["open fg-h-…", "find forge-library-v1", "save forge-library-v1", ...list, opened];
  // A list this page has opened before isn't opened again. The one just written is new, so it is read back for real.
  const first = [...list, "find fg-h-…", ...piece, ...head, ...list, "find fg-h-…", ...sent, ...list, "open fg-v-…"];
  const later = [...list, opened, "find fg-h-…", "open fg-h-…", ...piece, ...head, ...list, "find fg-h-…", ...sent, ...list, "open fg-v-…"];
  const same = async (before: string[]) => {
    expect(calls.filter((c) => c === "find fg-e-…")).toHaveLength(2);
    // Every version, head and list is signed once.
    expect(calls.filter((c) => c.startsWith("save "))).toHaveLength(3);
    expect(calls.filter((c) => c !== "find fg-e-…")).toEqual(before);
    // Never a question of its own: always the one for the world's own save.
    const [head, edits] = [`fg-h-${one.info.world}`, editsSlot(one.info.world)].map((s) => saveAddress(conversationKey, world, s)), about = asked.filter((f) => f["#d"]?.includes(edits!));
    expect(about.length).toBeGreaterThan(0);
    expect(about.every((f) => f["#d"]!.includes(head!))).toBe(true);
    calls.length = asked.length = 0;
  };
  await same(first);
  const two = await docOf(strokes(2), undefined, one.info.world);
  two.info.parent = one.info.root;
  const all = await cloud().save(two, rows);
  await same(later);
  await cloud().exact(all[0]!.event!);
  expect(calls).toEqual(["open fg-v-…"]);
});

test("a slot of a form this Forge doesn't know shuts the world, and no save goes over it", async () => {
  const { cloud, put, signed } = account(), { doc, on, edits } = await drawn(), w = doc.info.world, base = { recipe: doc.recipe, made: doc.made! }, rows = await cloud().save(doc, []);
  await put(editsSlot(w), JSON.stringify({ ...JSON.parse(await packEdits(on, edits)), v: 2 }));
  expect((await withTheirs(pubkey, w, base, base, () => cloud().edits(w)))!.shut).toContain("can't read yet");
  signed.length = 0;
  await expect(cloud().save(await docOf(strokes(3), doc.made, w), rows)).rejects.toThrow();
  const next = await docOf(strokes(3), doc.made, w);
  next.info.parent = doc.info.root;
  await expect(cloud().save(next, rows)).rejects.toBeInstanceOf(NewerForm);
  expect(signed).toEqual([]);
});

test("a world without names is stored on the device as ever", async () => {
  const lib = new Library(device, null), doc = await docOf(strokes(3));
  await lib.put(doc.info, doc.recipe, true);
  expect(await device.body(lib.prefix + doc.info.root)).toBe(recipeText(doc.recipe));
});

test("an agent built on the person's last edit, and that one is lost here: shut with words, and whole with the slot", async () => {
  const { cloud, put } = account(), { doc, on } = await drawn(), w = doc.info.world, base = { recipe: doc.recipe, made: doc.made! };
  streamed.open = true;
  const at = await Lasting.open(doc.recipe, doc.made, { name: "Robin", kind: "person" }, true), bot = at.names.author({ name: "Builder", kind: "agent" });
  const one = at.change(strokes(2), on)!, last = at.change(strokes(3), on)!, built = at.change(strokes(4), on, bot)!;
  expect([one.knew, last.knew]).toEqual([undefined, undefined]);
  expect([built.prev, built.knew]).toEqual([0, { [at.tag]: Number(last.n.split("-")[1]) }]);
  for (const e of [one, built]) await keepEdit(pubkey, w, e);
  expect((await withOurs(pubkey, w, base)).shut).toContain("some of them are missing here");
  await put(editsSlot(w), await packEdits(on, [one, last]));
  const got = (await withTheirs(pubkey, w, base, base, () => cloud().edits(w)))!;
  expect(got.shut).toBeUndefined();
  expect(got.recipe).toEqual(strokes(4));
});

test("what the trials put into a page and into the made-up account opens as it says", async () => {
  // @ts-expect-error a script of the trials
  const t = await import("../../../trials/forge-lasting.mjs");
  const page = { evaluate: (work: (a: unknown) => unknown, a: unknown) => work(a) }, says = { whole: undefined, none: undefined, missing: "some of them are missing here", newer: "can't read yet" };
  for (const who of [null, pubkey]) for (const [edits, words] of Object.entries(says)) {
    const w = await t.lastingWorld("Hills"), lib = new Library(device, who), { cloud, write } = account(), kept = { write, read: () => undefined };
    await t.onDevice(page, w, { edits, who });
    await device.prepare(lib.prefix);
    const row = lib.list().find((r) => r.world === w.info.world)!, base = (await lib.get(row))!, ours = await withOurs(who, w.info.world, base);
    if (words) expect(ours.shut, edits).toContain(words); else expect(ours.shut, edits).toBeUndefined();
    expect(await stateRoot(ours.recipe), edits).toBe(edits === "whole" ? w.wholeRoot : w.info.root);
    const event = await t.inAccount(kept, w, { edits });
    const doc = await cloud().exact(event), clean = { recipe: doc.recipe, made: doc.made! };
    const theirs = await withTheirs(id(), w.info.world, clean, clean, () => cloud().edits(w.info.world));
    if (words) expect(theirs!.shut, edits).toContain(words); else expect(theirs?.shut, edits).toBeUndefined();
    if (edits === "whole") expect(await stateRoot(theirs!.recipe)).toBe(w.wholeRoot);
    expect((await cloud().index()).map((r) => r.world)).toEqual([w.info.world]);
  }
});

/** Opens a row as the panel does: this device first, the account where it doesn't know. */
const opened = async (who: string | null, row: Entry, cloud?: () => InstanceType<typeof Cloud>) => {
  const lib = new Library(device, who);
  await device.prepare(lib.prefix);
  const doc = await retrieve(lib, row, (event) => { if (!cloud) throw Error("Offline"); return cloud().exact(event); });
  return withOurs(who, row.world, doc);
};
/** Saves what was opened, with one stroke more. */
const again = async (who: string | null, row: Entry, got: Base, n: number) => {
  const at = await Lasting.open(got.recipe, got.made, { name: "Robin", kind: "person" }), r = strokes(n), made = at.table(r, row.world), doc = await docOf(r, made, row.world);
  await new Library(device, who).put(doc.info, r, true, made);
  return doc;
};

for (const turned of [false, true]) test("two worlds of the same content on one device, each with edits of its own" + (turned ? ", the other one first" : ""), async () => {
  streamed.open = true;
  for (const who of [null, pubkey]) {
    const a = await drawn(), b = await drawn(), both = turned ? [b, a] : [a, b], lib = new Library(device, who);
    expect(a.doc.info.root).toBe(b.doc.info.root);
    for (const x of both) await lib.put(x.doc.info, x.doc.recipe, true, x.doc.made);
    await keepEdit(who, a.doc.info.world, a.edits[0]!);
    for (const e of b.edits) await keepEdit(who, b.doc.info.world, e);
    for (const [x, n] of [[a, 2], [b, 4], [a, 2]] as const) {
      const got = await opened(who, x.doc.info);
      expect([got.shut, got.kept?.made]).toEqual([undefined, x.doc.made]);
      expect(got.recipe).toEqual(strokes(n));
    }
    // Saved, and an edit from elsewhere that was still made on the version before.
    for (const x of both) {
      const saved = await again(who, x.doc.info, await opened(who, x.doc.info), 7), late = await Lasting.open(x.doc.recipe, x.doc.made, { name: "Else", kind: "person" }, true);
      await keepEdit(who, x.doc.info.world, late.change(strokes(2), x.on)!);
      const got = await opened(who, saved.info);
      expect(got.shut).toBeUndefined();
      expect(got.kept!.made).toEqual(saved.made);
      expect(got.recipe.edits).toHaveLength(8);
    }
  }
});

test("two worlds of the same content in the account: the one this device hasn't got comes with its own table", async () => {
  const { cloud, net, asked } = account(), a = await drawn(), b = await drawn(), lib = new Library(device, pubkey);
  let rows = await cloud().save(a.doc, []);
  rows = await cloud().save(b.doc, rows);
  const [ra, rb] = [a, b].map((x) => rows.find((r) => r.world === x.doc.info.world)!);
  await lib.put(ra, a.doc.recipe, true, a.doc.made);
  // Not reached: the content is shown, without a table, and nothing is put on or saved over it.
  net.hide = () => true;
  const away = await opened(pubkey, rb);
  expect(away.recipe).toEqual(b.doc.recipe);
  expect(away.made).toBeUndefined();
  expect([away.shut, away.lacks]).toEqual([undefined, expect.stringContaining("can't be reached")]);
  net.hide = () => false;
  expect(await opened(pubkey, rb, cloud)).toMatchObject({ recipe: b.doc.recipe, made: b.doc.made });
  await lib.put(rb, b.doc.recipe, true, b.doc.made);
  // Now both are here: nobody is asked.
  const before = asked.length;
  for (const [row, x] of [[ra, a], [rb, b], [ra, a]] as const) expect((await opened(pubkey, row, cloud)).made).toEqual(x.doc.made);
  expect(asked).toHaveLength(before);
});

test("a world without a table: under its hash as ever, and nobody is asked, beside one that has a table too", async () => {
  const { cloud } = account(), a = await drawn(), plain = await docOf(a.doc.recipe), lib = new Library(device, pubkey), at = lib.prefix + plain.info.root;
  await lib.put(plain.info, plain.recipe, true);
  const text = small.raw.get(at) ?? large.raw.get(at);
  expect(text).toBe(recipeText(plain.recipe));
  await lib.put(a.doc.info, a.doc.recipe, true, a.doc.made);
  expect(small.raw.get(at) ?? large.raw.get(at)).toBe(text);
  const none = () => { throw Error("asked"); };
  expect(await opened(pubkey, plain.info, none)).toEqual({ recipe: plain.recipe, info: plain.info });
  expect((await opened(pubkey, a.doc.info, none)).made).toEqual(a.doc.made);
  const sent = (await cloud().save(plain, []))[0]!;
  await lib.put(sent);
  expect((await opened(pubkey, sent, none)).shut).toBeUndefined();
  expect(await device.roots(lib.prefix)).toEqual([plain.info.root]);
});

test("a world of format 22 without a table is saved, sent and opened as before: 22, the same text, and nobody is asked", async () => {
  const { cloud } = account(), doc = await docOf(walls()), text = recipeText(doc.recipe), lib = new Library(device, pubkey), at = lib.prefix + doc.info.root;
  expect(JSON.parse(text)).toMatchObject({ format: 22 });
  expect(text).not.toContain('"made"');
  const row = (await cloud().save({ ...doc, info: { ...doc.info, count: doc.recipe.edits.length, seed: doc.recipe.seed } }, []))[0]!;
  await lib.put(row, doc.recipe, true);
  expect(small.raw.get(at) ?? large.raw.get(at)).toBe(text);
  const got = await opened(pubkey, row, () => { throw Error("asked"); });
  expect(got).toEqual({ recipe: doc.recipe, info: row });
  expect((await cloud().exact(row.event!)).recipe).toEqual(doc.recipe);
});

test("two tabs: each opens one of two worlds of the same content, and both save", async () => {
  streamed.open = true;
  const a = await drawn(), b = await drawn(), one = new Library(device, null), two = new Library(device, null);
  await Promise.all([one.put(a.doc.info, a.doc.recipe, true, a.doc.made), two.put(b.doc.info, b.doc.recipe, true, b.doc.made)]);
  const got = await Promise.all([a, b].map((x) => opened(null, x.doc.info)));
  expect(got.map((g) => g.made)).toEqual([a.doc.made, b.doc.made]);
  const saved = await Promise.all([a, b].map((x, i) => again(null, x.doc.info, got[i], 5)));
  expect(saved[0]!.info.root).toBe(saved[1]!.info.root);
  for (const s of saved) expect((await opened(null, s.info)).made).toEqual(s.made);
  // And both in one world: the one that knows less doesn't write over the other.
  const x = await opened(null, saved[0]!.info), more = await Lasting.open(x.recipe, x.made, { name: "Robin", kind: "person" }), bigger = (more.names.next(more.tag), more.table(x.recipe, a.doc.info.world));
  await one.put(saved[0]!.info, x.recipe, true, bigger);
  await two.put(saved[0]!.info, x.recipe, true, saved[0]!.made);
  expect((await opened(null, saved[0]!.info)).made).toEqual(bigger);
});

test("a damaged table on this device: the account's is taken, and without the account that is said", async () => {
  const { cloud } = account(), { doc } = await drawn(), row = (await cloud().save(doc, []))[0]!, lib = new Library(device, pubkey), said = vi.spyOn(console, "warn").mockImplementation(() => {});
  await lib.put(row, doc.recipe, true, doc.made);
  const at = lib.prefix + row.root + ":" + row.world, store = small.raw.has(at) ? small.raw : large.raw;
  store.set(at, JSON.stringify({ ...JSON.parse(store.get(at) as string), made: { v: 1, world: row.world } }));
  expect(await opened(pubkey, row)).toMatchObject({ recipe: doc.recipe, lacks: expect.stringContaining("can't be reached") });
  expect((await opened(pubkey, row, cloud)).made).toEqual(doc.made);
  said.mockRestore();
});

test("content with a table is content like any other: found by its hash, moved, and forgotten with it", async () => {
  const { doc } = await drawn();
  for (const spilled of [false, true]) {
    large.raw.clear(), small.raw.clear();
    const lib = new Library(device, null), at = "forge:" + doc.info.root;
    if (spilled) large.raw.set(at + ":" + W, worldText(doc.recipe, doc.made)); else small.raw.set(at + ":" + W, worldText(doc.recipe, doc.made));
    expect(await device.roots(lib.prefix)).toEqual([doc.info.root]);
    expect(await device.body(at)).toBe(worldText(doc.recipe, doc.made));
    await device.forget(lib.prefix, [doc.info.root]);
    expect([large.raw.size, small.raw.size]).toEqual([0, 0]);
  }
});

/** A version in several pieces, one of them gone for good. Opened as its owner's own public world is: the content is seen elsewhere. */
const broken = async (made: boolean) => {
  const { cloud: plain, net, signed, asked } = account(), { doc: d } = await drawn(), doc = made ? d : { recipe: d.recipe, info: d.info };
  const cloud = () => { const c = plain(); c.most = { ...c.most, chars: 440 }; return c; };
  const row = (await cloud().save(doc, []))[0]!, lib = new Library(device, pubkey);
  const tail = signed.find((s) => /^fg-v-.*-1$/.test(s))!, tear = () => { net.hide = (s) => s === tail; };
  expect(tail).toBeTruthy();
  const open = async () => withOurs(pubkey, row.world, await retrieve(lib, row, (e) => cloud().exact(e), doc.recipe, (e) => cloud().tableOf(e)));
  return { cloud, net, row, open, doc, signed, tear };
};

test("one's own public world, and a piece of the private version is gone for good: it can be saved as ever", async () => {
  const { cloud, row, open, doc, tear } = await broken(false);
  tear();
  const got = await open();
  expect(got).toEqual({ recipe: doc.recipe, info: row });
  // Saved with nothing changed: it is whole again.
  const again = (await cloud().save(doc, [row]))[0]!;
  expect(again.event).not.toBe(row.event);
  expect((await cloud().exact(again.event!)).recipe).toEqual(doc.recipe);
});

const along = (n: number): Recipe => normalize({ ...newRecipe(5), edits: [...strokes(n).edits, { id: n + 1, op: "smooth", strength: 3, radiusMm: 1500, pointsMm: [[1000, 0, 0]], along: [[0, -1000, 0]] }] });
test("whether a damaged version had a table is told by the table, not by the world's format", async () => {
  // A smoothed ceiling needs a later format than a table does, and has none.
  const { cloud } = account(), plain = await docOf(along(1)), made = (await Lasting.open(plain.recipe, undefined, { name: "Robin", kind: "person" }, true, W)).table(plain.recipe), named = await docOf(plain.recipe, made);
  expect(plain.recipe.format).toBe(24);
  for (const [doc, is] of [[plain, "none"], [named, "there"], [await docOf(strokes(1)), "none"], [await docOf(walls()), "none"]] as const) {
    const row = (await cloud().save(doc, [])).find((r) => r.world === doc.info.world)!, got = await cloud().exact(row.event!);
    expect(await cloud().tableOf(row.event!)).toBe(is);
    expect([got.recipe, got.made]).toEqual([doc.recipe, doc.made]);
  }
});

test("a long name and a thumbnail that packs badly don't hide where the world begins", async () => {
  const thumb = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(144)))), name = '","table":24,"recipe":{"schema":"x","format":99,' + "\u6c34\u{1f30a}".repeat(4);
  const file = (recipe: object, more: object = {}) => new TextEncoder().encode(JSON.stringify({ format: "forge-terrain/1", ...more, info: { name, thumb }, recipe }));
  const { write, cloud } = account();
  let n = 0;
  const ask = async (bytes: Uint8Array, cut = 1) => { const packed = await pack(bytes); return cloud().tableOf(write("fg-v-" + (++n).toString(16).padStart(24, "0"), JSON.stringify({ format: "forge-chunks/1", first: packed.slice(0, Math.floor(packed.length * cut)), ids: [] })).id); };
  const far = "z".repeat(200000);
  for (const cut of [1, 0.9]) {
    expect(await ask(file({ schema: "s", format: 24, noise: noise(4000) }), cut)).toBe("none");
    expect(await ask(file({ schema: "s", seed: 5, noise: noise(4000) }), cut)).toBe("none");
    expect(await ask(file({ schema: "s", format: 24, noise: noise(4000) }, { table: 24 }), cut)).toBe("there");
    expect(await ask(file({ schema: "s", format: 999, noise: noise(4000) }), cut)).toBe("newer");
    expect(await ask(file({ schema: "s", format: 999, noise: noise(4000) }, { table: 999 }), cut)).toBe("newer");
  }
  // Longer than what one bite of the unpacking gives; and past everything that is read, nobody can say.
  expect(await ask(file({ schema: "s", format: 24, seed: 5 }, { more: far.slice(0, 40000) }))).toBe("none");
  expect(await ask(file({ schema: "s", format: 24, seed: 5 }, { more: far }))).toBe("there");
});
const noise = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 1e6));

test("the same, and drawn on: over it, in the account", async () => {
  const { cloud, net, row, tear } = await broken(false);
  tear();
  const next = await docOf(strokes(2), undefined, row.world), c = cloud();
  next.info.parent = row.root;
  c.plain = async () => false;
  const err = await c.save(next, [row]).catch((e) => e);
  expect(err).toBeInstanceOf(Untabled);
  expect(await withTable(next, err.event, (e) => cloud().exact(e), (e) => cloud().tableOf(e))).toBe(next);
  net.hide = () => false;
  expect((await cloud().save(next, [row]))[0]!.root).toBe(next.info.root);
});

test("the same, and the version had a table: it opens and can be saved here, and the account's step says why it doesn't", async () => {
  const { cloud, net, row, open, doc, signed, tear } = await broken(true);
  tear();
  const got = await open();
  expect([got.shut, got.lacks]).toEqual([undefined, expect.stringContaining("Save keeps yours on this device")]);
  expect(got.lacks).toContain("Save As");
  expect(got.recipe).toEqual(doc.recipe);
  const next = await docOf(strokes(2), undefined, row.world), look = (e: string) => cloud().tableOf(e);
  await expect(withTable(next, row.event!, (e) => cloud().exact(e), look)).rejects.toThrow("Save As sends yours");
  // Nobody answers: that is no answer, and it is tried again.
  net.silent = () => true;
  await expect(cloud().tableOf(row.event!)).rejects.toBeInstanceOf(Late);
  await expect(withTable(next, row.event!, (e) => cloud().exact(e), look)).rejects.toBeInstanceOf(Unsure);
  expect((await open()).lacks).toContain("can't be reached");
  // All of it is there again: the save gets the table, with this drawing in it.
  net.silent = net.hide = () => false;
  signed.length = 0;
  const c = cloud();
  c.plain = async () => false;
  next.info.parent = row.root;
  await expect(c.save(next, [row])).rejects.toBeInstanceOf(Untabled);
  expect(signed).toEqual([]);
  const whole = await withTable(next, row.event!, (e) => cloud().exact(e), look);
  expect(whole.made).toMatchObject({ world: row.world, from: expect.arrayContaining([await stampOf(doc.recipe, doc.made)]) });
  expect(whole.made!.authors.map((a) => a[3])).toContain("You");
  expect((await cloud().exact((await cloud().save(whole, [row]))[0]!.event!)).made).toEqual(whole.made);
});

test("the table comes before the question whether it has all the edits: ones the version has in it aren't newer", async () => {
  const { cloud, put } = account(), { edits, on, last, full } = await drawn(), whole = await docOf(last, full), w = whole.info.world, row = (await cloud().save(whole, []))[0]!;
  // Not cleared away yet, though the version has them all.
  await put(editsSlot(w), await packEdits(on, edits));
  const next = await docOf(strokes(5), undefined, w), c = cloud();
  next.info.parent = row.root;
  c.plain = async () => false;
  await expect(c.save(next, [row])).rejects.toBeInstanceOf(Untabled);
  const sent = await withTable(next, row.event!, (e) => cloud().exact(e), (e) => cloud().tableOf(e));
  expect((await cloud().save(sent, [row]))[0]!.root).toBe(next.info.root);
});

test("a version is given up only when BitRelay too says that it hasn't got it", async () => {
  const { cloud, net, row } = await broken(true);
  net.hide = (s) => /^fg-v-/.test(s);
  net.silent = (u) => u.includes("relay.bitblocks.network");
  await expect(cloud().tableOf(row.event!)).rejects.toBeInstanceOf(Late);
  net.silent = () => false;
  expect(await cloud().tableOf(row.event!)).toBe("none");
});

test("only what this device opened or saved here is known to have no table", async () => {
  const lib = new Library(device, pubkey), doc = await docOf(strokes(1)), event = "e".repeat(64), row = { ...doc.info, event, address: "f".repeat(64) }, { doc: named } = await drawn();
  expect(await lib.plain(row)).toBe(false);
  // Saved here while nobody knew, with the same content.
  await lib.put({ ...doc.info, date: doc.info.date + 5 }, doc.recipe, true);
  expect(await lib.plain(row)).toBe(false);
  await lib.put(row, doc.recipe);
  expect(await lib.plain(row)).toBe(true);
  const own = { ...named.info, event, address: "f".repeat(64) };
  await lib.put(own, named.recipe, true, named.made);
  expect(await lib.plain(own)).toBe(false);
});

test("a world without a table, and edits stand beside it: found with the list, in no question of its own, and it says so", async () => {
  const { cloud, asked, put } = account(), { edits, on } = await drawn(), one = await docOf(strokes(1)), two = await docOf(strokes(2));
  let rows = await cloud().save(one, []);
  rows = await cloud().save(two, rows);
  const [w, other] = [one.info.world, two.info.world];
  await put(editsSlot(w), await packEdits(on, edits));
  const before = (asked.length = 0, await cloud().index(), asked.length), c = cloud();
  asked.length = 0;
  expect((await c.index([w, other])).map((r) => r.world).sort()).toEqual([w, other].sort());
  expect(asked.length).toBe(before);
  expect([[...c.beside.asked].sort(), [...c.beside.found]]).toEqual([[w, other].sort(), [w]]);
  const base = { recipe: one.recipe };
  expect(await withTheirs(pubkey, w, base, base, () => cloud().edits(w))).toEqual({ ...base, apart: true, shut: expect.stringContaining("made on a version that isn't here") });
});

test("a relay that gives the edits and not the list: the list is asked for alone, and no account looks empty", async () => {
  const { cloud, asked, net, put } = account(), one = await docOf(strokes(1)), w = one.info.world, { edits, on } = await drawn();
  await cloud().save(one, []);
  await put(editsSlot(w), await packEdits(on, edits));
  const c = cloud();
  asked.length = 0;
  net.hide = (s) => s === "forge-library-v1" && (asked.at(-1)!["#d"]?.length ?? 0) > 1;
  expect((await c.index([w])).map((r) => r.world)).toEqual([w]);
  expect(c.beside.asked.size).toBe(0);
});

test("no relay answers: My Worlds asks for its list as often as without the edits beside it, and no more", async () => {
  const { cloud, asked, net } = account(), one = await docOf(strokes(1));
  await cloud().save(one, []);
  net.silent = () => true;
  const count = async (worlds: string[]) => { asked.length = 0; await expect(cloud().index(worlds)).rejects.toBeInstanceOf(Late); return asked.filter((f) => f["#d"]).length; };
  await count([]);
  const alone = await count([]);
  expect(await count([one.info.world])).toBe(alone);
});

test("a relay shows this device's own version at one look and not at the other: the save waits, and nobody else is said to have saved", async () => {
  const { cloud, net, signed } = account(), one = await docOf(strokes(1)), w = one.info.world, rows = await cloud().save(one, []), next = await docOf(strokes(2), undefined, w);
  next.info.parent = one.info.root;
  for (const first of [true, false]) {
    const n = signed.length;
    net.hide = (s) => s === "fg-h-" + w && (signed.length === n) === first;
    await expect(cloud().save(next, rows)).rejects.toBeInstanceOf(Late);
  }
  net.hide = () => false;
  expect((await cloud().save(next, rows))[0]!.root).toBe(next.info.root);
  // Another device's stays another device's.
  const theirs = await docOf(strokes(4), undefined, w), mine = await docOf(strokes(3), undefined, w);
  theirs.info.parent = mine.info.parent = next.info.root;
  const all = await cloud().index(), n = signed.length, c = cloud(), put = (c as any).put.bind(c);
  (c as any).put = async (...a: unknown[]) => { const e = await put(...a); if (signed.length === n + 1) await cloud().save(theirs, all); return e; };
  await expect(c.save(mine, all)).rejects.toBeInstanceOf(Newer);
});

test("what comes late waits until nobody walks, and not for a world that was left", async () => {
  let walking = true, wanted = true;
  const told: string[] = [], tell = () => (walking && told.push("wait"), walking), go = (free: () => boolean) => whenFree(free, () => wanted, tell, 5);
  const waits = go(() => !walking);
  await new Promise((r) => setTimeout(r, 40));
  expect(told).toEqual(["wait"]);
  walking = false;
  expect(await waits).toBe(true);
  walking = true;
  const left = go(() => !walking);
  wanted = false;
  expect(await left).toBe(false);
});
