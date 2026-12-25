import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { fits, holds, keepsNames, MADE_FORMAT, madeOf, namesIn, newer, runsOf, stampOf, worldText, type Made } from "../src/lasting-table.js";
import { fileOf, fromFile, fromPrivate, id, Library, privateFile, thumbnail, type Document } from "../src/library.js";
import { Lasting, readWorld, writeWorld } from "../src/stream-state.js";
import { withOurs } from "../src/stream-open.js";
import { palmBay } from "../src/palm-bay.js";
import { walls } from "./rich-world.js";
import { FORMAT, newRecipe, normalize, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { allSorts, listOf } from "../src/workshop-names.js";

/** The world the tables here are for, where it doesn't matter which. */
const W = "a".repeat(24);

const large = largeStore(), small = memory();
vi.stubGlobal("indexedDB", large.indexedDB);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("localStorage", small.store);
beforeEach(() => { large.raw.clear(); small.raw.clear(); });

const me = { name: "Robin Example", kind: "person" as const };
const stroke = (n: number) => ({ id: n, op: "dig" as const, pointsMm: [[n * 1000, 0, 0]] as [number, number, number][], radiusMm: 1500 });
function little(strokes = 3, plants = 4): Recipe {
  const r = newRecipe(5), s = (r.studio = studio());
  s.plants = Array.from({ length: plants }, (_, i) => ({ kind: "grass" as const, x: i * 1000, z: 2000, scale: 100 }));
  return normalize({ ...r, edits: Array.from({ length: strokes }, (_, i) => stroke(i + 1)) });
}
const docOf = async (recipe: Recipe, made?: Made): Promise<Document> => ({ recipe, ...(made ? { made } : {}), info: { world: made?.world ?? id(), root: await stateRoot(recipe), name: "Little", seed: recipe.seed, parent: null, date: 1, thumb: thumbnail([]), count: recipe.edits.length } });
const words = (b: Uint8Array) => new TextDecoder().decode(b);

test("a world from before is one run a list, and Palm Bay's table is small", async () => {
  const bay = palmBay(), made = (await Lasting.open(bay, undefined, me, false, W)).table(bay);
  expect(made.authors.map((a) => [a[2], a[3]])).toEqual([[0, "Here before"]]);
  for (const sort of allSorts) expect(made.runs[sort]?.length ?? 0, sort).toBe(listOf(bay, sort).length ? 1 : 0);
  expect(JSON.stringify(made).length).toBeLessThan(600);
  expect(made.from).toEqual([await stateRoot(bay)]);
  expect(fits(made, bay)).toEqual(made);
});

test("what is built later has its author's names, and every piece keeps its own through saving and opening", async () => {
  const first = little(), names = await Lasting.open(first, undefined, me, false, W), one = names.table(first);
  const s = structuredClone(first);
  s.edits.push(stroke(9));
  s.studio!.plants!.splice(1, 1);
  s.studio!.plants!.push({ kind: "grass", x: 9000, z: 100, scale: 100 });
  const next = normalize(s), two = names.table(next), was = namesIn(one), now = namesIn(two);
  expect(two.authors.map((a) => a[3])).toEqual(["Here before", "Robin Example"]);
  expect(now.stroke.slice(0, 3)).toEqual(was.stroke);
  expect(now.plant.slice(0, 3)).toEqual([was.plant[0], was.plant[2], was.plant[3]]);
  expect(now.plant[3]).toMatch(new RegExp("^" + names.tag + "-"));
  expect(runsOf(now, two.authors)).toEqual(two.runs);
  // Opened again: the same names, and another tag for whatever comes next.
  const again = await Lasting.open(next, fits(JSON.parse(JSON.stringify(two)), next), me);
  expect(namesIn(again.table(next))).toEqual(now);
  expect(again.tag).not.toBe(names.tag);
});

test("two tabs and a reload never give one name twice", async () => {
  const r = little(), made = (await Lasting.open(r, undefined, me, false, W)).table(r), all = new Set<string>();
  for (let visit = 0; visit < 50; visit++) {
    const tab = await Lasting.open(r, made, me);
    for (let n = 0; n < 5; n++) all.add(tab.names.next(tab.tag));
  }
  expect(all.size).toBe(250);
});

test("without a table a world is saved byte for byte as before, and its hash is the same with one", async () => {
  for (const r of [little(), palmBay(), walls()]) {
    const made = (await Lasting.open(r, undefined, me, false, W)).table(r), text = worldText(r, made);
    expect(worldText(r)).toBe(recipeText(r));
    expect(await stampOf(r)).toBe(await stateRoot(r));
    const kept = JSON.parse(text);
    expect(kept.format).toBe(MADE_FORMAT);
    expect(recipeText(normalize(kept))).toBe(recipeText(r));
    expect(madeOf(kept, normalize(kept), W)).toEqual({ made });
    // Another world of the same content never gets it.
    expect(madeOf(kept, normalize(kept), "b".repeat(24))).toEqual({});
    const doc = await docOf(r);
    expect(words(privateFile(doc))).toBe(words(fileOf(doc)));
  }
  expect(FORMAT).toBeGreaterThanOrEqual(23);
});

test("a wall with a material of its own and a table: 23 where the names are kept, 22 for everybody else", async () => {
  const r = walls(), made = (await Lasting.open(r, undefined, me, false, W)).table(r), doc = await docOf(r, made), format = (b: Uint8Array | string) => { const v = JSON.parse(typeof b === "string" ? b : words(b)); return (v.recipe ?? v).format; };
  expect([r.format, format(recipeText(r)), format(fileOf(doc))]).toEqual([22, 22, 22]);
  expect([format(worldText(r, made)), format(privateFile(doc))]).toEqual([23, 23]);
  expect(await fromPrivate(privateFile(doc))).toEqual(doc);
  const lib = new Library(memory().store, null);
  lib.put(doc.info, r, true, made);
  expect(await lib.get(doc.info)).toMatchObject({ recipe: r, made });
  expect(r.studio!.blocks[2]).toMatchObject({ doorWidth: 2400, doorHeight: 2500, skins: [{ on: "-Z", cladding: "stone", turn: 30 }, { on: "-X", side: "in" }] });
});

test("a table that doesn't fit: the world opens all the same, with one line to the console", async () => {
  const r = little(), made = (await Lasting.open(r, undefined, me, false, W)).table(r), said = vi.spyOn(console, "warn").mockImplementation(() => {});
  const wrong: ((m: any) => void)[] = [
    (m) => m.runs.plant[0][2]++, (m) => m.runs.plant[0][2]--, (m) => delete m.runs.stroke, (m) => (m.runs.plant[0][0] = 7), (m) => (m.v = "2"), (m) => delete m.world, (m) => (m.world = "x"), (m) => m.authors.push([...m.authors[0]]),
    (m) => (m.runs.plant[0][1] = m.runs.stroke[0][1]), (m) => (m.authors[0][1] = 1), (m) => (m.authors[0][0] = "<b>"), (m) => (m.runs = null), (m) => (m.from = ["x"]), (m) => (m.runs.plant = [[0, 1, 1e9]]),
  ];
  for (const [i, change] of wrong.entries()) {
    const m = structuredClone(made);
    change(m);
    said.mockClear();
    const lib = new Library(memory().store, null), doc = await docOf(r, made);
    lib.put(doc.info, r);
    (lib as any).store.setItem(lib.prefix + doc.info.root + ":" + doc.info.world, JSON.stringify({ ...r, format: 23, made: m }));
    const got = (await lib.get(doc.info))!;
    expect(got.made, String(i)).toBeUndefined();
    expect(got.recipe).toEqual(r);
    expect(said, String(i)).toHaveBeenCalledTimes(1);
  }
  said.mockRestore();
});

test("nothing anybody else gets has a name in it", { timeout: 60_000 }, async () => {
  const r = little(), names = await Lasting.open(r, undefined, me, false, W), s = structuredClone(r);
  s.edits.push(stroke(7));
  const recipe = normalize(s), made = names.table(recipe), doc = await docOf(recipe, made);
  expect(words(privateFile(doc))).toContain("Robin Example");
  for (const secret of ["Robin Example", names.tag, '"made"']) expect(words(fileOf(doc)), secret).not.toContain(secret);
  expect(await fromPrivate(privateFile(doc))).toEqual(doc);
  // Somebody else's file with names in it: they stay outside.
  expect((await fromFile(privateFile(doc))).made).toBeUndefined();
  const { publicNote, storageSize } = await import("../src/cloud.js");
  const { made: _, ...bare } = doc;
  const post = await publicNote(doc), plain = await publicNote(bare);
  expect(post.content).toBe(plain.content);
  expect(await storageSize(doc)).toEqual(await storageSize(bare));
  const { split } = await import("../src/release-codec.js"), bay = palmBay(), withNames = await docOf(bay, (await Lasting.open(bay, undefined, me, false, W)).table(bay)), without = { recipe: bay, info: withNames.info };
  for (const tiled of [false, true]) expect((await split(withNames, tiled)).map((p) => p.hash)).toEqual((await split(without, tiled)).map((p) => p.hash));
});

test("a page that doesn't know the names never writes over them", async () => {
  const r = little(), names = await Lasting.open(r, undefined, me, false, W), one = names.table(r), a = worldText(r, one), b = worldText(r);
  expect(keepsNames(null, b)).toBe(b);
  expect(keepsNames(b, a)).toBe(a);
  expect(keepsNames(a, b)).toBe(a);
  names.names.next(names.tag);
  const two = names.table(r), c = worldText(r, two);
  expect(keepsNames(a, c)).toBe(c);
  expect(keepsNames(c, a)).toBe(c);
  const lib = new Library(memory().store, null), doc = await docOf(r, one);
  lib.put(doc.info, r, true, one);
  lib.put(doc.info, r);
  expect((await lib.get(doc.info))!.made).toEqual(one);
});

test("each save of one visit comes from the one before it, and a save of nothing new is the same version", async () => {
  const one = little(3), names = await Lasting.open(one, undefined, me, false, W), stamps = [await stampOf(one)];
  for (const n of [4, 5, 5, 6]) {
    const r = little(n), made = names.table(r), stamp = await stampOf(r, made);
    if (n === 5 && stamps.length === 3) expect(stamp).toBe(stamps[0]);
    else { expect(made.from).toEqual(stamps); stamps.unshift(stamp); }
    names.saved(stamp, r, made);
  }
  expect(stamps).toHaveLength(4);
  // Opened again and saved as it is: that one, too.
  const r = little(6), made = names.table(r), again = await Lasting.open(r, made, me);
  expect(again.table(structuredClone(r))).toEqual(made);
});

test("which version is newer is said without a clock", () => {
  const v = (stamp: string, from: string[] = [], h?: Record<string, number>) => ({ stamp, from, ...(h ? { holds: h } : {}) });
  expect(newer(v("a"), v("a"))).toBe("same");
  expect(newer(v("b", ["a"]), v("a"))).toBe("a");
  expect(newer(v("a"), v("b", ["a"]))).toBe("b");
  // Not directly from each other, but one has all of the other's work.
  expect(newer(v("c", ["b"], { x: 3, y: 1 }), v("a", [], { x: 3 }))).toBe("a");
  expect(newer(v("a", [], { x: 3 }), v("c", ["b"], { x: 2, y: 1 }))).toBe("apart");
  expect(newer(v("a"), v("b"))).toBe("apart");
  expect(newer(v("a", ["b"]), v("b", ["a"]))).toBe("apart");
});

test("a whole world by names and back is the same world", async () => {
  for (const r of [little(), palmBay(), walls()]) {
    const made = (await Lasting.open(r, undefined, me, false, W)).table(r), got = writeWorld(readWorld(r, namesIn(made), holds(made)));
    expect(await stateRoot(got.recipe)).toBe(await stateRoot(r));
    expect(got.names).toEqual(namesIn(made));
  }
});

test("a table with something this Forge doesn't know is never dropped: the world opens, and Save has the words", async () => {
  const r = little(), made = (await Lasting.open(r, undefined, me, false, W)).table(r), doc = await docOf(r, made), said = vi.spyOn(console, "warn").mockImplementation(() => {});
  const newer: ((m: any) => void)[] = [(m) => (m.v = 2), (m) => (m.v = 9, m.authors = "other"), (m) => (m.places = []), (m) => (m.runs.trees = []), (m) => m.authors[0].push(1), (m) => (m.authors[0][2] = 2), (m) => m.runs.plant[0].push(1)];
  for (const [i, change] of newer.entries()) {
    const m = structuredClone(made), { store, raw } = memory(), lib = new Library(store, null), at = lib.prefix + doc.info.root + ":" + W;
    change(m);
    lib.put(doc.info, r, true, made);
    const text = JSON.stringify({ ...r, format: 23, made: m });
    store.setItem(at, text);
    const got = (await lib.get(doc.info))!;
    expect([got.made, got.lacks], String(i)).toEqual([undefined, "This world has newer changes that this Forge can't read yet. Reload to get the newest Forge."]);
    expect(got.recipe).toEqual(r);
    // Nothing this Forge writes takes its place, and it doesn't go to the account without it.
    lib.put(doc.info, r, true, made);
    lib.put(doc.info, r);
    expect(raw.get(at), String(i)).toBe(text);
    expect(() => privateFile(got)).toThrow("can't read yet");
    expect(await withOurs(null, W, got)).toMatchObject({ recipe: r, shut: got.lacks });
    // From the account the same.
    const file = JSON.parse(words(privateFile(doc)));
    file.recipe.made = m;
    expect((await fromPrivate(new TextEncoder().encode(JSON.stringify(file)))).lacks, String(i)).toBe(got.lacks);
  }
  expect(said).not.toHaveBeenCalled();
  said.mockRestore();
});

test("whose table it is: Save As, a copy, an older version, a file of one's own and somebody else's", async () => {
  const one = little(3), names = await Lasting.open(one, undefined, me, false, W), v1 = names.table(one);
  names.saved(await stampOf(one, v1), one, v1);
  const two = little(4), v2 = names.table(two), other = "b".repeat(24);
  // The next version, and an older one that is looked at: the same world.
  expect([v1.world, v2.world]).toEqual([W, W]);
  const doc = await docOf(one, v1), lib = new Library(memory().store, null);
  lib.put(doc.info, one, true, v1);
  expect((await lib.get(doc.info))!.made).toEqual(v1);
  // Save As in the middle of the work, and a version opened as a copy, an older one too: a new name, from nothing, with the numbers.
  for (const [r, made, at] of [[two, v2, names], [one, v1, await Lasting.open(one, v1, me)]] as const) {
    const copy = at.table(r, other);
    expect(copy).toEqual({ ...made, world: other, from: [] });
    expect(await stampOf(r, copy)).not.toBe(await stampOf(r, made));
    const saved = await stampOf(r, copy);
    at.saved(saved, r, copy);
    // It goes on by itself from there.
    expect(at.table(r)).toEqual(copy);
    expect(at.table(little(6))).toMatchObject({ world: other, from: [saved] });
  }
  await expect(Lasting.open(one, v1, me, false, other)).rejects.toThrow("another world");
  // A file carries no table, whoever it is from, and one that was put into it is not read: the copy that is made of it is a new world.
  for (const bytes of [fileOf(doc), privateFile(doc)]) {
    const got = await fromFile(bytes);
    expect([got.made, got.lacks]).toEqual([undefined, undefined]);
    expect((await Lasting.open(got.recipe, undefined, me, false, other)).table(got.recipe).world).toBe(other);
  }
  // To the account and back it keeps its name.
  expect((await fromPrivate(privateFile(doc))).made!.world).toBe(W);
});
