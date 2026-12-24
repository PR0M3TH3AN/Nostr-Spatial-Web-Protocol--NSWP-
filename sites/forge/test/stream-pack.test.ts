import { afterEach, expect, test } from "vitest";
import { stampOf } from "../src/lasting-table.js";
import { MOST_FILES, packVersion, readList, readParts, UnknownForm, type Piece, type Written } from "../src/stream-pack.js";
import { fromPieces, piecesOf, readVersion, writeVersion } from "../src/stream-parts.js";
import { Lasting } from "../src/stream-state.js";
import { NewerForm, streamed } from "../src/streamed.js";
import { palmBay } from "../src/palm-bay.js";
import { rich, walls } from "./rich-world.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";

/** The world the tables here are for, where it doesn't matter which. */
const W = "a".repeat(24);

afterEach(() => { streamed.open = false; });
const text = (s: string) => new TextEncoder().encode(s), is = (n: number) => String(n).padStart(64, "0"), about = (n: number) => ({ is: is(n), from: n ? [is(n - 1)] : [], holds: { bbbbbbbb: n, aaaaaaaa: 1 } });
/** Doesn't pack, so that sizes count. */
const noise = (n: number, seed: number) => Uint8Array.from({ length: n }, () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24);
const pieces = (over: Record<string, number> = {}): Piece[] => Array.from({ length: 12 }, (_, i) => ({ name: "p" + String(i).padStart(2, "0"), bytes: noise(400, over["p" + i] ?? i + 1) }));
const shelf = () => { const files = new Map<string, Uint8Array>(); return { files, get: async (h: string) => { const f = files.get(h); if (!f) throw Error("No such file"); return f; } }; };

test("the same content gives the same bytes, in whatever order it comes", async () => {
  const a = await packVersion(pieces(), about(1)), b = await packVersion(pieces().reverse(), { ...about(1), holds: { aaaaaaaa: 1, bbbbbbbb: 1 } });
  expect(b.file).toEqual(a.file);
  expect(b.hash).toBe(a.hash);
  const got = await readList(a.file);
  expect(got).toEqual({ list: a.list, hash: a.hash, size: a.size, body: a.body });
  const { parts } = await readParts(a.file, got, async () => { throw Error("needs none"); });
  expect([...parts]).toEqual(pieces().map((p) => [p.name, p.bytes]));
});

test("a save holds only what changed; the list never needs more than ten files, nor files mostly out of use", async () => {
  const { files, get } = shelf();
  let last: Written | undefined, over: Record<string, number> = {}, whole = 0, small = 0;
  for (let n = 0; n < 60; n++) {
    if (n) over = { ...over, ["p" + (n * 5) % 12]: 1000 + n };
    const { file, ...written } = await packVersion(pieces(over), about(n), last);
    files.set(written.hash, file);
    last = written;
    expect(written.list.files.length).toBeLessThan(MOST_FILES);
    if (!written.list.files.length) whole++; else { small++; expect(written.list.parts.filter((p) => p[2] === 0)).toHaveLength(1); }
    const held = written.list.files.reduce((s, f) => s + f[1], 0), used = written.list.parts.reduce((s, p) => s + (p[2] ? p[4] : 0), 0);
    expect(used).toBeGreaterThanOrEqual(held / 2);
    const read = await readList(file), { parts } = await readParts(file, read, get);
    expect([...parts.values()]).toEqual(pieces(over).map((p) => p.bytes));
    // From a list that was read again the next one is the same as from the one that was kept.
    expect((await packVersion(pieces({ ...over, p3: 77 }), about(99), read)).hash).toBe((await packVersion(pieces({ ...over, p3: 77 }), about(99), last)).hash);
  }
  expect(whole).toBeGreaterThan(2);
  expect(small).toBeGreaterThan(30);
});

/** The same file with another list in front. */
async function forged(from: { file: Uint8Array } & Written, change: (list: any) => void) {
  const list = structuredClone(from.list);
  change(list);
  const head = new Uint8Array(await new Response(new Blob([JSON.stringify(list)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()), out = new Uint8Array(9 + head.length + from.size - from.body);
  out.set(from.file.subarray(0, 5));
  new DataView(out.buffer).setUint32(5, head.length);
  out.set(head, 9);
  out.set(from.file.subarray(from.body), 9 + head.length);
  return out;
}
test("clear refusals: an unknown form, a part that isn't what it should be, a list that points outside a file", async () => {
  const one = await packVersion(pieces(), about(1)), two = await packVersion(pieces({ p4: 900 }), about(2), one);
  const form = one.file.slice();
  form[4] = 2;
  await expect(readList(form)).rejects.toBeInstanceOf(UnknownForm);
  await expect(readVersion(form, async () => form)).rejects.toThrow("This world has newer changes that this Forge can't read yet. Reload to get the newest Forge.");
  await expect(readList(text("hello, this is no version"))).rejects.toThrow("Damaged version");
  for (const n of [0, 5, 20, one.body - 1]) await expect(readList(one.file.slice(0, n)), String(n)).rejects.toThrow("Damaged version");
  // Cut short: the last part would lie outside.
  await expect(readList(one.file.slice(0, -1))).rejects.toThrow("outside its file");
  for (const change of [(l: any) => (l.parts[11][3] += 1), (l: any) => (l.parts[0][4] = 1e9), (l: any) => (l.parts[4][2] = 5), (l: any) => (l.files[0][1] = 10)])
    await expect(readList(await forged(two, change))).rejects.toThrow("outside its file");
  for (const change of [(l: any) => (l.parts[0][3] = -1), (l: any) => l.parts.reverse(), (l: any) => (l.parts[1] = l.parts[0]), (l: any) => (l.is = "x"), (l: any) => (l.files = Array(10).fill(l.files[0])), (l: any) => delete l.holds])
    await expect(readList(await forged(two, change))).rejects.toThrow("Damaged version");
  expect(await readList(await forged(two, () => {}))).toMatchObject({ list: two.list });
  const get = async () => one.file, read = await readList(two.file);
  expect((await readParts(two.file, read, get)).parts.size).toBe(12);
  const bent = one.file.slice();
  bent[one.body + 30] ^= 1;
  await expect(readParts(two.file, read, async () => bent)).rejects.toThrow("Damaged version");
  await expect(readParts(two.file, read, async () => one.file.slice(1))).rejects.toThrow("as long as it should be");
  const swapped = await readList(await forged(one, (l) => { [l.parts[0][1], l.parts[1][1]] = [l.parts[1][1], l.parts[0][1]]; }));
  await expect(readParts(await forged(one, (l) => { [l.parts[0][1], l.parts[1][1]] = [l.parts[1][1], l.parts[0][1]]; }), swapped, get)).rejects.toThrow("isn't what the list says");
});

test("a part with a key of its own: said by name where it can't be opened", async () => {
  const turn = async (b: Uint8Array) => b.map((x) => x ^ 0x5a), all = [...pieces().slice(0, 2), { name: "q", bytes: text("for some"), key: "k1" }], got = await packVersion(all, about(1), undefined, turn);
  const read = await readList(got.file), none = async () => got.file;
  expect((await readParts(got.file, read, none)).closed).toEqual(["q"]);
  expect((await readParts(got.file, read, none, turn)).parts.get("q")).toEqual(text("for some"));
});

test("a world as parts and back: the same world, with its names, and a small change is a small file", { timeout: 60_000 }, async () => {
  streamed.open = true;
  for (const r of [normalize(newRecipe(1)), rich(), walls(), palmBay()]) {
    const names = await Lasting.open(r, undefined, { name: "Robin", kind: "person" }, true, W), made = names.table(r), { files, get } = shelf();
    expect(fromPieces(new Map(piecesOf(r, made).map((p) => [p.name, p.bytes])))).toEqual({ recipe: r, made, edits: [] });
    const first = await writeVersion(r, made, []);
    files.set(first.hash, first.file);
    const s = structuredClone(r);
    s.edits.push({ id: (s.edits.at(-1)?.id ?? 0) + 1, op: "dig", radiusMm: 1500, pointsMm: [[1000, 0, 1000]] });
    s.studio?.plants?.splice(3, 1);
    const next = normalize(s), edit = names.change(next, await stampOf(r, made))!, then = names.table(next), second = await writeVersion(next, then, [edit], first);
    files.set(second.hash, second.file);
    const got = await readVersion(second.file, get);
    expect(got.recipe).toEqual(next);
    expect(got.made).toEqual(then);
    expect(got.edits).toEqual([edit]);
    expect((await writeVersion(next, then, [edit], first)).file).toEqual(second.file);
    if (r.studio?.plants && r.studio.plants.length > 1000) expect(second.size).toBeLessThan(first.size / 3);
  }
});

test("a version isn't written without all that its edits were built on", async () => {
  streamed.open = true;
  const line = (n: number) => normalize({ ...newRecipe(1), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, radiusMm: 1500, pointsMm: [[i * 1000, 0, 0]] as [number, number, number][] })) });
  const names = await Lasting.open(line(0), undefined, { name: "Robin", kind: "person" }, true, W), bot = names.names.author({ name: "Builder", kind: "agent" }), on = await stampOf(line(0), names.table(line(0)));
  const edits = [1, 2, 3].map((n) => names.change(line(n), on)!), built = names.change(line(4), on, bot)!, made = names.table(line(4));
  await writeVersion(line(4), made, [...edits, built]);
  await expect(writeVersion(line(4), made, [edits[0]!, edits[2]!, built])).rejects.toThrow("built on");
  await expect(writeVersion(line(4), made, [...edits, { ...built, knew: { aaaaaaaaaaaa: 5 } }])).rejects.toThrow("built on");
  // Those folded in the version before needn't come along again.
  await writeVersion(line(4), made, [edits[2]!, built]);
});

test("parts with a table from a newer Forge: said as that, and not as damage", async () => {
  const r = rich(), made = (await Lasting.open(r, undefined, { name: "x", kind: "person" }, false, W)).table(r);
  for (const newer of [{ ...made, v: 2 }, { ...made, places: [] }]) {
    const parts = new Map(piecesOf(r, made).map((p) => [p.name, p.bytes]));
    parts.set("made", text(JSON.stringify(newer)));
    expect(() => fromPieces(parts)).toThrow(NewerForm);
  }
});

test("this Forge writes none of it", async () => {
  const r = normalize(newRecipe(1)), made = (await Lasting.open(r, undefined, { name: "x", kind: "person" }, false, W)).table(r);
  expect(streamed.open).toBe(false);
  await expect(writeVersion(r, made, [])).rejects.toThrow("aren't written");
  void NewerForm;
});
