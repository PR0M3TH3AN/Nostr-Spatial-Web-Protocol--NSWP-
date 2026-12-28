import { afterEach, expect, test, vi } from "vitest";
import { largeStore } from "./device-large.js";
import { memory } from "./device-memory.js";
import { begunText } from "../src/day-names.js";
import { id, Library, living, localPrefix, merge, metadata, readShelf, thumbnail, writeList, type Entry } from "../src/library.js";
import { FORMAT, newRecipe, normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { ElevationDraft } from "../src/elevation-draft.js";
import { stateOf, unsaved } from "../src/drafts.js";
import { notSent, Unsent } from "../src/sending.js";

afterEach(() => vi.unstubAllGlobals());

async function entry(n: number, parent?: Entry): Promise<Entry> {
  const recipe = newRecipe(n);
  return { seed: n, count: 0, world: parent?.world ?? id(), name: "Hill", date: Date.now() + n,
    root: await stateRoot(recipe), thumb: thumbnail([]), parent: parent?.root ?? null };
}

test("deleting one draft preserves a different terrain with a common first stroke", async () => {
  async function state(n: number, heightMm: number) {
    const base = newRecipe(5);
    const r = normalize({ ...base, terrain: { ...base.terrain, heightMm }, edits: Array.from({ length: n }, (_, i) =>
      ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
    return stateOf(await stateRoot(r), recipeText(r), FORMAT)!;
  }
  const a = await state(1, 1000), b = await state(2, 2000);
  expect(a.settings).not.toBe(b.settings);
  const drafts = unsaved([a, b], new Set(), a.root);
  expect(drafts.find(d => d.root === b.root)!.roots).not.toContain(a.root);
});

test("a tab saving while the large store is unavailable can reopen its revision", async () => {
  const small = memory(), large = largeStore(), a = await entry(2), b = await entry(3, a);
  vi.stubGlobal("localStorage", small.store);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  vi.stubGlobal("indexedDB", large.indexedDB);
  const tab = async () => {
    vi.resetModules();
    const { device } = await import("../src/device.js");
    await device.prepare("forge:");
    return new Library(device, null);
  };
  small.store.setItem("forge:padding", "x".repeat(751_000));
  await (await tab()).put(a, newRecipe(2), true);
  expect(large.raw.has("forge:library")).toBe(true);
  small.store.removeItem("forge:padding");
  vi.stubGlobal("indexedDB", undefined);
  const other = await tab();
  await other.put(b, newRecipe(3), true);
  expect(other.list()[0]!.seed).toBe(3);
  vi.stubGlobal("indexedDB", large.indexedDB);
  expect((await tab()).list().map(r => r.seed)).toContain(3);
});

async function splitDevice() {
  const small = memory(), large = largeStore();
  vi.stubGlobal("localStorage", small.store);
  vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
  vi.stubGlobal("indexedDB", large.indexedDB);
  const open = async () => {
    vi.resetModules();
    const { device, near } = await import("../src/device.js");
    await near.ready;
    return device;
  };
  return { small, large, open };
}

test("a visit joins 300 revisions and their marks and resumes the later drawing", async () => {
  const { small, large, open } = await splitDevice();
  const who = "a".repeat(64), prefix = localPrefix(who);
  const rows = await Promise.all(Array.from({ length: 300 }, (_, i) => entry(i + 1)));
  const a = rows[149]!, b = rows[299]!;
  for (const [i, row] of rows.entries()) {
    (i < 150 ? large.raw : small.raw).set(prefix + row.root, recipeText(newRecipe(row.seed)));
  }
  const removed = { world: a.world, at: b.date + 1, name: a.name };
  const restored = { ...removed, at: b.date + 2, name: null };
  const other = { world: rows[152]!.world, at: b.date + 1, name: "Other" };
  const earlier = { world: rows[0]!.world, at: b.date, name: "Earlier" };
  large.raw.set(prefix + "library", writeList(rows.slice(0, 150), [removed, earlier]));
  small.raw.set(prefix + "library", writeList(rows.slice(150), [restored, other]));
  large.raw.set(prefix + "last", a.root);
  small.raw.set(prefix + "last", b.root);
  const device = await open(), lib = new Library(device, who);
  const start = performance.now();
  await device.prepare(prefix);
  console.info("prepare for 300 revisions (ms)", (performance.now() - start).toFixed(1));
  expect(lib.list()).toHaveLength(300);
  expect(lib.marks()).toEqual([restored, other, earlier]);
  expect(device.getItem(prefix + "last")).toBe(b.root);
  expect((await lib.get(a))?.recipe.seed).toBe(a.seed);
  expect((await lib.get(b))?.recipe.seed).toBe(b.seed);
  expect(new Set(await device.roots(prefix))).toEqual(new Set(rows.map((r) => r.root)));
  const c = await entry(301);
  await lib.put(c, newRecipe(301), true);
  const next = await open();
  await next.prepare(prefix);
  expect(next.getItem(prefix + "last")).toBe(c.root);
  expect(new Library(next, who).list()).toHaveLength(301);
  expect(next.getItem("forge:library")).toBeNull();
});

test("a second opening completes a join after an interrupted transaction", async () => {
  const { small, large, open } = await splitDevice(), a = await entry(2), b = await entry(3, a);
  large.raw.set("forge:library", writeList([a]));
  large.raw.set("forge:last", a.root);
  large.raw.set("forge:" + a.root, recipeText(newRecipe(2)));
  small.raw.set("forge:library", writeList([b]));
  small.raw.set("forge:last", b.root);
  small.raw.set("forge:" + b.root, recipeText(newRecipe(3)));
  const before = [new Map(small.raw), new Map(large.raw)];
  let puts = 0;
  large.refuse = () => ++puts === 2;
  const device = await open();
  await device.prepare("forge:");
  expect(puts).toBeGreaterThanOrEqual(2);
  expect([small.raw, large.raw]).toEqual(before);
  const lib = new Library(device, null), c = await entry(4);
  expect(lib.list()).toEqual([a]);
  expect(device.getItem("forge:last")).toBe(a.root);
  await lib.put(c, newRecipe(4));
  expect(lib.list()).toEqual([c, a]);
  expect(small.raw).toEqual(before[0]);
  expect(large.raw.has("forge:from-small")).toBe(false);
  large.refuse = () => false;
  const again = await open();
  await again.prepare("forge:");
  expect(again.getItem("forge:last")).toBe(b.root);
  expect(readShelf(large.raw.get("forge:library") as string).rows).toEqual([c, b, a]);
  expect(await again.body("forge:" + a.root)).toBe(recipeText(newRecipe(2)));
  expect(await again.body("forge:" + b.root)).toBe(recipeText(newRecipe(3)));
});

test("the most recent draft retains its day and origin in either store", async () => {
  const { small, large, open } = await splitDevice(), a = await entry(2), b = await entry(3);
  const from = { world: a.world, root: a.root, parent: null, at: b.date + 1 };
  small.raw.set("forge:last", b.root);
  small.raw.set("forge:begun", begunText(b.date, b.root));
  large.raw.set("forge:last", a.root);
  large.raw.set("forge:begun", begunText(a.date, a.root, from));
  const device = await open();
  await device.prepare("forge:");
  expect(device.getItem("forge:last")).toBe(a.root);
  expect(device.getItem("forge:begun")).toBe(begunText(a.date, a.root, from));
  small.raw.set("forge:begun", begunText(b.date + 2, b.root));
  await device.prepare("forge:");
  expect(device.getItem("forge:last")).toBe(b.root);
  expect(device.getItem("forge:begun")).toBe(begunText(b.date + 2, b.root));
});

test("two drawings without library dates resume in the order they were kept", async () => {
  const { small, large, open } = await splitDevice(), a = await entry(2), b = await entry(3);
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
  try {
    small.raw.set("forge:padding", "x".repeat(751_000));
    await (await open()).write("forge:", [["forge:" + a.root, recipeText(newRecipe(2))], ["forge:last", a.root]]);
    small.raw.delete("forge:padding");
    expect(large.raw.get("forge:last")).toBe(a.root);
    vi.stubGlobal("indexedDB", undefined);
    clock.mockReturnValue(1_800_000_001_000);
    await (await open()).write("forge:", [["forge:" + b.root, recipeText(newRecipe(3))], ["forge:last", b.root]]);
    vi.stubGlobal("indexedDB", large.indexedDB);
    const device = await open();
    await device.prepare("forge:");
    expect(device.getItem("forge:last")).toBe(b.root);
    expect(await device.body("forge:" + b.root)).toBe(recipeText(newRecipe(3)));
  } finally {
    clock.mockRestore();
  }
});

test("a later import keeps earlier releases while adding new revisions", async () => {
  const { small, large, open } = await splitDevice();
  const a = await entry(2), b = { ...await entry(3), event: "b".repeat(64), address: "c".repeat(64) }, c = await entry(4);
  large.raw.set("forge:library", writeList([a]));
  small.raw.set("forge:library", writeList([b]));
  const device = await open();
  await device.prepare("forge:");
  const lib = new Library(device, null);
  await lib.release(new Set([b.event]), new Set());
  expect(lib.list()).toEqual([a]);
  small.raw.set("forge:library", writeList([c, b]));
  const next = await open();
  await next.prepare("forge:");
  expect(new Library(next, null).list()).toEqual([c, a]);
});

test("a group of drawings moves together and only identical copies leave the small store", async () => {
  const { small, large, open } = await splitDevice();
  await open();
  const { moveOld } = await import("../src/device.js");
  const keys = Array.from({ length: 8 }, (_, i) => "forge:" + String(i).repeat(64));
  for (const key of keys) small.raw.set(key, key.repeat(1500));
  large.raw.set(keys[0]!, "different");
  const before = [new Map(small.raw), new Map(large.raw)];
  let puts = 0;
  large.refuse = () => ++puts === 2;
  await moveOld(() => true, async () => {});
  expect(puts).toBeGreaterThanOrEqual(2);
  expect([small.raw, large.raw]).toEqual(before);
  large.refuse = () => false;
  await moveOld(() => true, async () => {});
  expect([...small.raw.keys()]).toEqual([keys[0]]);
  expect(large.raw.get(keys[0]!)).toBe("different");
  for (const key of keys.slice(1)) expect(large.raw.get(key)).toBe(key.repeat(1500));
});

test("the first write to the large store carries forward the current list", async () => {
  const { small, large, open } = await splitDevice();
  const a = await entry(2), b = { ...await entry(3), event: "b".repeat(64), address: "c".repeat(64) };
  small.raw.set("forge:padding", "x".repeat(751_000));
  small.raw.set("forge:library", writeList([b, a]));
  const device = await open();
  await device.prepare("forge:");
  await new Library(device, null).release(new Set([b.event]), new Set());
  expect(readShelf(large.raw.get("forge:library") as string).rows).toEqual([a]);
  const again = await open();
  await again.prepare("forge:");
  expect(new Library(again, null).list()).toEqual([a]);
});

for (const other of ["damaged text", "a later format", "513 rows", "257 marks"]) {
  test("the current library opens and takes a revision alongside " + other, async () => {
    const { small, large, open } = await splitDevice(), sample = await entry(2), next = metadata(await entry(3)), draft = await entry(4);
    const rows = Array.from({ length: 513 }, (_, i) => ({ ...sample, world: id(), date: sample.date + i }));
    const marks = rows.slice(0, 257).map((r) => ({ world: r.world, name: r.name, at: r.date }));
    const big = other === "513 rows" ? writeList(merge(rows.slice(0, 256)))
      : other === "257 marks" ? writeList([sample], marks.slice(0, 128)) : writeList([sample]);
    const local = other === "513 rows" ? writeList(rows.slice(256))
      : other === "257 marks" ? writeList([], marks.slice(128))
      : other === "a later format" ? JSON.stringify({ format: "forge-library/2", rows: [] }) : "{";
    large.raw.set("forge:library", big);
    large.raw.set("forge:last", sample.root);
    large.raw.set("forge:" + sample.root, recipeText(newRecipe(2)));
    small.raw.set("forge:library", local);
    small.raw.set("forge:last", draft.root);
    small.raw.set("forge:begun", begunText(draft.date + 1000, draft.root));
    const before = [new Map(small.raw), new Map(large.raw)] as const;
    const device = await open(), lib = new Library(device, null), saved = readShelf(big);
    await device.prepare("forge:");
    expect([small.raw, large.raw]).toEqual(before);
    expect(device.getItem("forge:last")).toBe(sample.root);
    expect(lib.list()).toEqual(saved.rows);
    expect(lib.marks()).toEqual(saved.marks);
    await lib.put(next, newRecipe(3));
    expect(small.raw).toEqual(before[0]);
    const after = new Map(before[1]);
    after.set("forge:" + next.root, recipeText(newRecipe(3)));
    after.set("forge:library", writeList(merge(saved.rows, [next]), saved.marks));
    expect(large.raw).toEqual(after);
    const again = await open();
    await again.prepare("forge:");
    expect(new Library(again, null).list()).toEqual(merge(saved.rows, [next]));
    expect(large.raw).toEqual(after);
    expect(small.raw).toEqual(before[0]);
  });
}

test("the first opening keeps releases, deletions and names from the current list", async () => {
  const { small, large, open } = await splitDevice();
  const released = { ...await entry(2), event: "a".repeat(64), address: "b".repeat(64) };
  const deleted = await entry(3), old = { ...await entry(4), event: "c".repeat(64), address: "d".repeat(64) };
  const renamed = { ...old, name: "Harbour", date: old.date + 10 };
  const mark = { world: deleted.world, at: renamed.date + 10, name: deleted.name };
  const beforeMark = { ...await entry(5), date: mark.at - 1 };
  const later = { ...await entry(6), date: mark.at + 1 };
  const plain = { ...await entry(7), date: mark.at - 2 };
  const withTable = { ...await entry(8), date: mark.at - 3 };
  const both = { ...await entry(9), date: mark.at - 4 };
  const at = (r: Entry) => "forge:" + r.root;
  small.raw.set("forge:library", writeList([released, deleted, old, beforeMark, later, plain, withTable, both]));
  small.raw.set(at(plain), recipeText(newRecipe(7)));
  small.raw.set(at(withTable) + ":" + withTable.world, recipeText(newRecipe(8)));
  small.raw.set(at(both), recipeText(newRecipe(9)));
  small.raw.set(at(old), recipeText(newRecipe(4)));
  large.raw.set(at(both), recipeText(newRecipe(9)));
  const current = memory();
  current.raw.set("forge:library", writeList([renamed, deleted, released], [mark]));
  await new Library(current.store, null).release(new Set([released.event]), new Set());
  large.raw.set("forge:library", current.raw.get("forge:library")!);
  const device = await open(), lib = new Library(device, null);
  await device.prepare("forge:");
  expect(lib.list()).toEqual(merge([renamed, deleted, later, plain, withTable]));
  expect(lib.marks()).toEqual([mark]);
  expect(living(lib.list(), lib.marks())).toEqual(merge([renamed, later, plain, withTable]));
  expect((await lib.get(plain))?.recipe.seed).toBe(7);
  expect((await lib.get(withTable))?.recipe.seed).toBe(8);
});
