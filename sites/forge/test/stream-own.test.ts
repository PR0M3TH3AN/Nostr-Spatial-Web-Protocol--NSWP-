// Versions of a world in the person's own folder (stream-own.ts), and how they go together with what this device has (stream-open.ts).
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { madeUpFolder } from "./own-folder.js";
import { covers, holds, stampOf, type Made } from "../src/lasting-table.js";
import { thumbnail } from "../src/library.js";
import { Late } from "../src/sending.js";
import { besideFiled, withFiled } from "../src/stream-open.js";
import { Files, readInFolder, withInFolder, type InFolder } from "../src/stream-own.js";
import { hashOf, packVersion, type Written } from "../src/stream-pack.js";
import { piecesOf, readFront, writeVersion } from "../src/stream-parts.js";
import { Lasting } from "../src/stream-state.js";
import { NewerForm, streamed } from "../src/streamed.js";
import { newRecipe, normalize, stateRoot, type Recipe } from "../src/voxel/recipe.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const W = "a".repeat(24), who = "b".repeat(64), info = { name: "Hills", date: 1_700_000_000_000, thumb: thumbnail([]), parent: null };
const hill = (id: number, x: number) => ({ id, op: "add" as const, radiusMm: 3000, pointsMm: [[x * 1000, 4000, -6000]] as [number, number, number][] });
const world = (...xs: number[]): Recipe => normalize({ ...newRecipe(11), edits: xs.map((x, i) => hill(i + 1, x)) });
const xs = (r: Recipe) => r.edits.map((e) => e.pointsMm[0]![0] / 1000);
const folder = madeUpFolder(), files = () => new Files(() => folder.own);
const write = async (...a: Parameters<typeof writeVersion>) => { streamed.open = true; try { return await writeVersion(...a); } finally { streamed.open = false; } };
beforeEach(() => { folder.reset(); folder.yes = true; small.raw.clear(); large.raw.clear(); });

/** `r` over a version, by somebody on a device of their own. */
async function next(from: { recipe: Recipe; made: Made } | undefined, r: Recipe, name = "Robin") {
  const names = await Lasting.open(from?.recipe ?? r, from?.made, { name, kind: "person" }, true, W), on = from && await stampOf(from.recipe, from.made), edit = on ? names.change(r, on) : undefined;
  return { recipe: r, made: names.table(r), edits: edit ? [edit] : [] };
}
/** Large enough that a save after a small change needs the file before it. */
const FEW = 200;
async function chain(n: number) {
  let v = await next(undefined, world(...Array.from({ length: FEW }, (_, i) => ((i * 7919) % 61) - 30))), last: ({ file: Uint8Array } & Written) | undefined;
  for (let i = 0; i < n; i++) {
    if (i) v = await next(v, world(...xs(v.recipe), i));
    last = await write(v.recipe, v.made, v.edits, last, { info: { ...info, date: info.date + i } });
    await folder.put(W, "Hills", last);
  }
  return { ...v, last: last! };
}

test("a version comes from its own file and those it needs, and each is fetched once", async () => {
  const { recipe, made, last } = await chain(4), its = files(), front = (await its.newest(W))!;
  expect(last.list.files.length).toBeGreaterThan(0);
  expect(front.written.list.holds).toEqual(holds(made));
  const got = await its.open(front);
  expect(got).toMatchObject({ recipe, made, info: { world: W, name: "Hills", root: await stateRoot(recipe), date: info.date + 3, count: FEW + 3 } });
  const before = folder.asked.length;
  await its.open((await its.newest(W))!);
  expect(folder.asked.slice(before)).toEqual(["list:" + W]);
  expect(await its.worlds()).toEqual([{ world: W, name: "Hills", at: expect.any(Number) }]);
});

test("no folder, no yes, or no such world there: nothing, and without their yes not one question", async () => {
  for (const its of [new Files(() => undefined), new Files(() => null)]) expect([its.here, await its.newest(W), await its.worlds()]).toEqual([false, undefined, []]);
  expect(await files().newest(W)).toBeUndefined();
  await chain(1);
  folder.yes = false;
  folder.asked.length = 0;
  expect([files().here, await files().newest(W), await files().worlds(), folder.asked]).toEqual([false, undefined, [], []]);
  // Taken back at BitLogin, and this page hasn't heard of it yet.
  folder.yes = true;
  folder.instead = () => ({ is: "refused", why: "not-allowed" });
  expect([await files().newest(W), await files().worlds()]).toEqual([undefined, []]);
});

test("nobody can say: that is no answer, and never the same as nothing there", async () => {
  await chain(2);
  for (const answer of [{ is: "unknown" }, { is: "refused", why: "slow", after: 60 }, { is: "refused", why: "unclear" }]) {
    folder.instead = () => answer;
    await expect(files().newest(W)).rejects.toBeInstanceOf(Late);
    await expect(files().worlds()).rejects.toBeInstanceOf(Late);
    // The list answers, and the file doesn't.
    folder.instead = (what) => (what.startsWith("get:") ? answer : undefined);
    await expect(files().newest(W)).rejects.toBeInstanceOf(Late);
  }
  folder.instead = (what) => (what.startsWith("get:") ? { is: "refused", why: "not-allowed" } : undefined);
  await expect(files().newest(W)).rejects.toBeInstanceOf(Late);
  // It has versions and doesn't say which one counts: the latest by the clock may be the older one.
  folder.instead = () => undefined;
  delete folder.worlds.get(W)!.newest;
  await expect(files().newest(W)).rejects.toBeInstanceOf(Late);
});

test("a file that is gone, bent or another world's is said, and never opened as something less", async () => {
  await chain(3);
  const all = folder.worlds.get(W)!.versions, top = all[0], below = all.find((v) => v.file === top!.uses![0]), its = files(), kept = folder.files.get(below!.file)!;
  folder.files.delete(below!.file);
  const front = (await its.newest(W))!;
  await expect(its.open(front)).rejects.toThrow("One part of the save is missing.");
  folder.files.set(below!.file, kept.map((b, i) => (i === kept.length - 1 ? b ^ 1 : b)));
  await expect(its.open(front)).rejects.toThrow("One part of the save is missing.");
  folder.files.set(below!.file, kept);
  expect((await its.open(front)).recipe.edits).toHaveLength(FEW + 2);
  const own = folder.files.get(top!.file)!;
  folder.files.set(top!.file, own.map((b, i) => (i === own.length - 1 ? b ^ 1 : b)));
  await expect(files().newest(W)).rejects.toThrow("Damaged version");
  folder.files.delete(top!.file);
  await expect(files().newest(W)).rejects.toThrow("One part of the save is missing.");
  const other = "c".repeat(24), v = await next(undefined, world(0));
  await folder.put(other, "Other", await write(v.recipe, v.made, []));
  await expect(its.open((await its.newest(other))!)).rejects.toThrow("another world's");
});

/** The same file with another list in front. Where a part begins is counted from the end of the list, so all of them are still found. */
function listed(file: Uint8Array, change: (list: Record<string, unknown>) => void) {
  const end = 9 + new DataView(file.buffer, file.byteOffset).getUint32(5), list = JSON.parse(inflateRawSync(file.subarray(9, end)).toString());
  change(list);
  const front = deflateRawSync(JSON.stringify(list)), out = new Uint8Array(9 + front.length + file.length - end);
  out.set(file.subarray(0, 5));
  new DataView(out.buffer).setUint32(5, front.length);
  out.set(front, 9);
  out.set(file.subarray(end), 9 + front.length);
  return out;
}
test("a list with something more in it than this Forge knows opens all the same", async () => {
  const { recipe, made, last } = await chain(3), file = listed(last.file, (list) => { list.later = { any: ["thing"] }; });
  expect(last.list.files.length).toBeGreaterThan(0);
  folder.files.set(folder.worlds.get(W)!.newest!, file);
  folder.worlds.get(W)!.versions[0]!.sha256 = await hashOf(file);
  const its = files(), got = await its.open((await its.newest(W))!);
  expect([got.recipe, got.made]).toEqual([recipe, made]);
});
test("a list that needs a newer Forge is refused before any part is read, or any other file asked for", async () => {
  const { last } = await chain(3), file = listed(last.file, (list) => { list.needs = 9999; }), newest = folder.worlds.get(W)!.newest!;
  // Every part of it is bent: whoever looked into one would call it damaged.
  file.fill(0, 9 + new DataView(file.buffer).getUint32(5));
  folder.files.set(newest, file);
  folder.worlds.get(W)!.versions[0]!.sha256 = await hashOf(file);
  folder.asked.length = 0;
  await expect(files().newest(W)).rejects.toBeInstanceOf(NewerForm);
  await expect(readFront(file)).rejects.toBeInstanceOf(NewerForm);
  expect(folder.asked).toEqual(["list:" + W, "get:" + newest]);
});

test("made by a newer Forge, or sealed for several people: said by name", async () => {
  const v = await next(undefined, world(0)), about = { is: await stampOf(v.recipe, v.made), from: [], holds: holds(v.made) };
  const now = await write(v.recipe, v.made, []);
  expect(now.list.needs).toBeGreaterThanOrEqual(23);
  await folder.put(W, "Hills", await packVersion(piecesOf(v.recipe, v.made), { ...about, needs: 99 }));
  await expect(files().newest(W)).rejects.toBeInstanceOf(NewerForm);
  // A list without that number is one like any other.
  expect((await readFront((await packVersion(piecesOf(v.recipe, v.made), about)).file)).list.needs).toBeUndefined();
  const form = now.file.slice();
  form[4] = 2;
  await folder.put(W, "Hills", { file: form, list: now.list });
  await expect(files().newest(W)).rejects.toBeInstanceOf(NewerForm);
  await folder.put(W, "Hills", now, { sealed: "team1" });
  await expect(files().newest(W)).rejects.toBeInstanceOf(NewerForm);
});

test("the words about a world are damaged: it opens all the same", async () => {
  const v = await next(undefined, world(0));
  for (const bad of [{ ...info, thumb: "x" }, { ...info, date: -1 }, undefined]) {
    folder.worlds.clear();
    await folder.put(W, "Hills", await write(v.recipe, v.made, [], undefined, { info: bad }));
    const its = files(), front = (await its.newest(W))!, got = await its.open(front);
    expect(got.info).toMatchObject({ name: "Hills", date: front.at, count: 1 });
  }
});

/** The folder's newest, opened. */
const filed = async () => { const its = files(); return its.open((await its.newest(W))!); };

test("a later version of what is open: it opens, with what was drawn here since put onto it", async () => {
  const one = await next(undefined, world(0)), theirs = await next(one, world(0, 10), "Ada");
  await folder.put(W, "Hills", await write(theirs.recipe, theirs.made, theirs.edits));
  const got = (await withFiled(who, W, one, one, await filed()))!;
  expect([xs(got.recipe), got.shut]).toEqual([[0, 10], undefined]);
  // One stroke of this device's, from the version that both have.
  const ours = await next(one, world(0, 20), "Lee"), edit = ours.edits[0]!;
  large.raw.set("forge-edits:" + who + ":" + W + ":" + edit.by + ":" + edit.n.split("-")[1]!.padStart(9, "0"), JSON.stringify({ v: 1, edit }));
  const both = (await withFiled(who, W, one, ours, await filed()))!;
  expect([xs(both.recipe).sort((a, b) => a - b), both.shut]).toEqual([[0, 10, 20], undefined]);
  expect(covers(holds(both.made), { ...holds(ours.made), ...holds(theirs.made) })).toBe(true);
  expect(both.kept!.made).toEqual(theirs.made);
  // And one that lies in the account's slot.
  const slot = await next(theirs, world(0, 10, 30), "Sam");
  expect(xs((await withFiled(who, W, one, one, await filed(), slot.edits))!.recipe)).toContain(30);
});

test("saved here on the way there, and theirs came first: both are put together, as long as nothing here is missing then", async () => {
  const one = await next(undefined, world(0)), theirs = await next(one, world(0, 10), "Ada"), ours = await next(one, world(0, 20), "Lee"), edit = ours.edits[0]!;
  await folder.put(W, "Hills", await write(theirs.recipe, theirs.made, theirs.edits));
  // A press on Save made a version of it. The stroke itself is still kept beside it.
  large.raw.set("forge-edits:" + who + ":" + W + ":" + edit.by + ":" + edit.n.split("-")[1]!.padStart(9, "0"), JSON.stringify({ v: 1, edit }));
  const both = (await withFiled(who, W, ours, ours, await filed()))!;
  expect([xs(both.recipe).sort((a, b) => a - b), both.shut, both.apart]).toEqual([[0, 10, 20], undefined, undefined]);
  // A later stroke that isn't there any more: a person chooses, and what is open stays.
  const more = await next(ours, world(0, 20, -20), "Lee"), got = (await withFiled(who, W, more, more, await filed()))!;
  expect([got.apart, xs(got.recipe)]).toEqual([true, [0, 20, -20]]);
});

test("older than what is open, or the same: nothing", async () => {
  const one = await next(undefined, world(0)), two = await next(one, world(0, 10));
  await folder.put(W, "Hills", await write(one.recipe, one.made, []));
  expect(await withFiled(who, W, two, two, await filed())).toBeUndefined();
  expect(await withFiled(who, W, one, one, await filed())).toBeUndefined();
});

test("two versions that don't come from each other: both sides, and going on with one knows the other", async () => {
  const one = await next(undefined, world(0)), theirs = await next(one, world(0, 10), "Ada"), ours = await next(one, world(0, 20), "Lee");
  await folder.put(W, "Hills", await write(theirs.recipe, theirs.made, theirs.edits));
  const there = await filed(), got = (await withFiled(who, W, ours, ours, there))!;
  expect([got.apart, xs(got.recipe), !!got.shut]).toEqual([true, [0, 20], true]);
  const { side, names, at } = await besideFiled(who, W, ours, there);
  expect([xs(side.recipe), at]).toEqual([[0, 10], there.info.date]);
  const made = names.table(ours.recipe);
  expect(covers(holds(made), holds(theirs.made))).toBe(true);
  // So the next look finds nothing new.
  expect(await withFiled(who, W, { recipe: ours.recipe, made }, { recipe: ours.recipe, made }, there)).toBeUndefined();
});

test("a version without names: known to be in the folder's where its list says so, and else a choice", async () => {
  const plain = { recipe: world(0) }, root = await stateRoot(plain.recipe), theirs = await next(undefined, world(0, 10));
  await folder.put(W, "Hills", await write(theirs.recipe, theirs.made, []));
  expect((await withFiled(who, W, plain, plain, await filed()))!.apart).toBe(true);
  await folder.put(W, "Hills", await write(theirs.recipe, theirs.made, [], undefined, { also: [root] }));
  const got = (await withFiled(who, W, plain, plain, await filed()))!;
  expect([got.apart, xs(got.recipe)]).toEqual([undefined, [0, 10]]);
  // An older Forge saved over it, without names: nobody's work is dropped for the other's.
  const over = { recipe: world(0, -20) };
  expect((await withFiled(who, W, over, over, await filed()))!.apart).toBe(true);
});

test("a list of the past stays short, and names the version before it and those without names first", async () => {
  const v = await next(undefined, world(0)), is = (n: number) => String(n).padStart(64, "0"), made = { ...v.made, from: Array.from({ length: 16 }, (_, i) => is(i)) };
  const { list } = await write(v.recipe, made, [], undefined, { also: Array.from({ length: 60 }, (_, i) => is(100 + i)) });
  expect([list.from.length, list.from[0], list.from[1]]).toEqual([40, is(0), is(100)]);
});

test("what this device knows to be in the folder: the latest first, and only what can be read", () => {
  const it = (n: number): InFolder => [W, String(n).padStart(64, "0"), "f".repeat(64), n];
  expect(readInFolder(JSON.stringify([it(1), [W, "x", "y", 1], null, it(2)]))).toEqual([it(1), it(2)]);
  for (const bad of [null, "", "{", "{}"]) expect(readInFolder(bad)).toEqual([]);
  const again: InFolder = [W, it(1)[1], "e".repeat(64), 9];
  expect(withInFolder([it(2), it(1)], again)).toEqual([again, it(2)]);
  expect(withInFolder(Array.from({ length: 600 }, (_, i) => it(i)), it(700))).toHaveLength(512);
});
