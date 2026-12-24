import { beforeEach, expect, test, vi } from "vitest";
import { finalizeEvent, getConversationKey, getPublicKey, getTagValue, openSave, saveAddress, sealSave, type Filter, type NostrEvent } from "@nswp/core";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";

const large = largeStore(), small = memory();
vi.stubGlobal("indexedDB", large.indexedDB);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("localStorage", small.store);
const { Cloud } = await import("../src/cloud.js"), { device } = await import("../src/device.js"), { id, Library, thumbnail } = await import("../src/library.js");
const { stampOf, worldText } = await import("../src/lasting-table.js"), { packEdits, editsSlot } = await import("../src/stream-edits.js"), { withOurs, withTheirs } = await import("../src/stream-open.js"), { deviceEdits, dropEdits, keepEdit } = await import("../src/stream-device.js");
const { Lasting } = await import("../src/stream-state.js"), { NewerForm, streamed } = await import("../src/streamed.js"), { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { Newer } = await import("../src/sending.js");
import type { Document } from "../src/library.js";
import type { Recipe } from "../src/voxel/recipe.js";

beforeEach(() => { large.raw.clear(); small.raw.clear(); streamed.open = false; });
const key = crypto.getRandomValues(new Uint8Array(32)), pubkey = getPublicKey(key), conversationKey = getConversationKey(key, pubkey), world = "https://forge.bitblocks.network";
let clock = 1800000000;
/** An account whose relays keep the newest at each address. */
function account() {
  const db = new Map<string, NostrEvent>(), asked: Filter[] = [], signed: string[] = [], calls: string[] = [], net = { hide: (_: string) => false };
  const seal = (slot: string, data: string) => finalizeEvent(sealSave({ conversationKey, world, slot, data, now: ++clock })!, key);
  const signer = { state: "unlocked" as const, pubkey, guest: false, device: false, sign: async () => null, find: async (slot: string) => (calls.push("find " + slot.replace(/[0-9a-f]{24}/, "…")), saveAddress(conversationKey, world, slot)),
    open: async (e: NostrEvent) => { const o = openSave(e, { conversationKey, world, pubkey }); calls.push("open " + o?.slot.replace(/[0-9a-f]{24}/, "…")); return o; },
    save: async (slot: string, data: string) => (calls.push("save " + slot.replace(/[0-9a-f]{24}/, "…")), signed.push(slot), seal(slot, data)) };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter;
    asked.push(f);
    return { relays: Object.fromEntries(urls.map((u) => [u, "eose"])), events: [...db.values()].filter((e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)) && !net.hide(openSave(e, { conversationKey, world, pubkey })!.slot)) };
  };
  const publish = async (urls: string[], e: NostrEvent) => { db.set(getTagValue(e, "d")!, e); return { relays: Object.fromEntries(urls.map((u) => [u, "ok"])) }; };
  const cloud = () => { const c = new Cloud(signer, query, publish); c.waits = [0, 1, 1, 1]; return c; };
  return { cloud, asked, signed, calls, net, put: (slot: string, data: string) => publish(["x"], seal(slot, data)), write: (slot: string, data: string) => { const e = seal(slot, data); void publish(["x"], e); return e; } };
}
const stroke = (n: number) => ({ id: n, op: "dig" as const, pointsMm: [[n * 1000, 0, 0]] as [number, number, number][], radiusMm: 1500 });
const strokes = (n: number): Recipe => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => stroke(i + 1)) });
const docOf = async (recipe: Recipe, made?: Document["made"], of = id()): Promise<Document> => ({ recipe, ...(made ? { made } : {}), info: { world: of, root: await stateRoot(recipe), name: "Little", seed: 5, parent: null, date: ++clock * 1000, thumb: thumbnail([]), count: recipe.edits.length } });
/** A version of one stroke, and three edits after it. */
async function drawn() {
  const start = strokes(1), names = await Lasting.open(start, undefined, { name: "Robin", kind: "person" }, true), made = names.table(start), on = await stampOf(start, made);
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
  expect(await device.body(lib.prefix + doc.info.root)).toBe(worldText(doc.recipe, doc.made));
  await lib.put({ ...doc.info, world: id() }, strokes(2));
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
  // A version that doesn't have them all doesn't clear them away; one that does begins anew.
  await expect(cloud().keepEdits(w, "a".repeat(64), full, [])).rejects.toBeInstanceOf(Newer);
  await put(editsSlot(w), await packEdits(on, edits));
  await cloud().keepEdits(w, "a".repeat(64), full, edits);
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

test("a world without names asks for one more address, and nothing else", async () => {
  const { cloud, asked, calls } = account(), one = await docOf(strokes(1)), rows = await cloud().save(one, []);
  // As the account code before this one did it, commit abbc7a24: run there with the same two saves.
  const list = ["find forge-library-v1", "find forge-older-v1", "find forge-kept-v1"], opened = "open forge-library-v1", piece = ["find fg-v-…", "save fg-v-…", "open fg-v-…"], end = ["save fg-h-…", "open fg-h-…", "find forge-library-v1", "save forge-library-v1", opened, ...list, opened];
  const first = [...list, "find fg-h-…", ...piece, ...list, "find fg-h-…", ...end], later = [...list, opened, "find fg-h-…", "open fg-h-…", ...piece, ...list, opened, "find fg-h-…", ...end];
  const same = async (before: string[]) => {
    expect(calls.filter((c) => c === "find fg-e-…")).toHaveLength(1);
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
