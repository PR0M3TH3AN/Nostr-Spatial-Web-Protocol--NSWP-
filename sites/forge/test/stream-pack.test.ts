import { readFileSync } from "node:fs";
import { afterEach, expect, test } from "vitest";
import { holds, namesIn, numberOf, stampOf, type Made } from "../src/lasting-table.js";
import { MOST_FILES, packVersion, readList, readParts, UnknownForm, type Piece, type Written } from "../src/stream-pack.js";
import { fromPieces, piecesOf, readVersion, writeVersion } from "../src/stream-parts.js";
import { Lasting } from "../src/stream-state.js";
import { NewerForm, streamed } from "../src/streamed.js";
import { palmBay } from "../src/palm-bay.js";
import { partition } from "../src/spatial-pages.js";
import { chunkField, chunksTouched } from "../src/voxel/field.js";
import { rich, walls } from "./rich-world.js";
import { canonical, type Canon } from "../src/voxel/canonical.js";
import { newRecipe, normalize, recipeText, type Recipe, type Stroke } from "../src/voxel/recipe.js";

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

/** Many hands' strokes: over each other, of every kind, large and small, on hills. */
const sculpted = (n: number, from: Recipe = normalize(newRecipe(3))): Recipe => {
  const profile = { curve: "round" as const, core: 35, height: 900, noise: 30, scale: 4000 };
  // All over the map, whatever its size, and up to its edges.
  const far = from.boundsMm[3] / 32000;
  return normalize({ ...from, edits: Array.from({ length: n }, (_, i): Stroke => {
    const x = Math.round(((i * 7919) % 58 - 32) * 1000 * far), z = Math.round(((i * 104729) % 59 - 32) * 1000 * far), radiusMm = [2000, 5000, 9000, 17000][i % 4]!, pointsMm: Stroke["pointsMm"] = [[x, 5000, z], [x + 4000, 5200, z + 1500], [x + 6000, 5100, z + 5000]];
    return { id: i + 1, op: (["add", "dig", "smooth", "add"] as const)[i % 4]!, radiusMm, pointsMm, profile, ...(i % 4 === 2 ? { strength: 2 } : {}) };
  }) });
};
/** The parts as they were cut before: strokes by place too, and the broad ones left in the scene. */
function byPlace(r: Recipe, made: Made): Piece[] {
  const { scene, pages } = partition(r), names = namesIn(made), author = made.authors.map((a) => a[0]), bytes = (v: unknown) => text(canonical(v as Canon)), now = piecesOf(r, made);
  const old = new Map(now.filter((p) => !p.name.startsWith("at/")).map((p) => [p.name, p]));
  old.set("scene", { name: "scene", bytes: bytes({ ...JSON.parse(new TextDecoder().decode(old.get("scene")!.bytes)), base: scene.base }) });
  const strokes = pages.map((p) => [p, p.rows.filter((w) => w[0] === "edits")] as const).filter(([, rows]) => rows.length);
  for (const [p, rows] of strokes) {
    const name = "at/" + p.cell + "/" + (p.layer ?? "all") + "/strokes-" + p.part;
    old.set(name, { name, bytes: bytes(rows.map(([, id, v]) => { const { tag, n } = numberOf(names.stroke[r.edits.findIndex((e) => e.id === id)]!); return ["edits", author.indexOf(tag), n, v]; })) });
  }
  return [...old.values(), ...now.filter((p) => p.name.startsWith("at/") && !p.name.startsWith("at/strokes/"))];
}
const open = async (r: Recipe) => { const names = await Lasting.open(r, undefined, { name: "Robin", kind: "person" }, true, W); return { names, made: names.table(r) }; };

test("Fern Falls, with its Tree Gen plants, designs and mixes, is written and comes back, and so does an edit of one plant", async () => {
  streamed.open = true;
  const r = normalize(JSON.parse(readFileSync(new URL("../examples/fern-falls.json", import.meta.url), "utf8")));
  expect(r.format).toBe(25);
  const { names, made } = await open(r), first = await writeVersion(r, made, []), files = new Map([[first.hash, first.file]]), get = async (hash: string) => files.get(hash)!;
  const got = (await readVersion(first.file, get)).recipe;
  expect(recipeText(got)).toBe(recipeText(r));
  const s = r.studio!, next = normalize({ ...r, studio: { ...s, plants: s.plants!.map((p, i) => (i ? p : { ...p, scale: 140, form: { ...p.form, yaw: 70 } })) } });
  expect(recipeText(next)).not.toBe(recipeText(r));
  const edit = names.change(next, await stampOf(r, made))!;
  expect(edit).toBeTruthy();
  const second = await writeVersion(next, names.table(next), [edit], first);
  files.set(second.hash, second.file);
  expect(recipeText((await readVersion(second.file, get)).recipe)).toBe(recipeText(next));
});

test("maps of 320 and 640 m, low and with a mountain: strokes up to their edges are written and come back", { timeout: 60_000 }, async () => {
  streamed.open = true;
  const mountain: Stroke = { id: 1, op: "add", radiusMm: 32000, pointsMm: [[-12000, 6000, 0], [12000, 6000, 4000]], profile: { curve: "round", core: 35, height: 20000, noise: 0, scale: 8000, pitchMm: 1000 } };
  for (const side of [320, 640] as const) for (const tall of [false, true]) {
    const low = sculpted(90, normalize(newRecipe(3, side))), r = tall ? normalize({ ...low, edits: [mountain, ...low.edits.map((e) => ({ ...e, id: e.id + 1 }))] }) : low;
    expect(Math.min(...r.edits.flatMap((e) => e.pointsMm.map((p) => p[0])))).toBeLessThan(-side * 400);
    expect(r.boundsMm[4] > 24000).toBe(tall);
    const { names, made } = await open(r), first = await writeVersion(r, made, []), got = (await readVersion(first.file, async () => first.file)).recipe;
    expect(recipeText(got)).toBe(recipeText(r));
    // And one more, at the edge, as an edit and in the next version.
    const next = normalize({ ...r, edits: [...r.edits, { ...r.edits.at(-1)!, id: r.edits.at(-1)!.id + 1, pointsMm: [[side * 500, 5000, -side * 500]] }] }), edit = names.change(next, await stampOf(r, made))!;
    expect(edit).toBeTruthy();
    const second = await writeVersion(next, names.table(next), [edit], first);
    const files = new Map([[first.hash, first.file], [second.hash, second.file]]);
    expect(recipeText((await readVersion(second.file, async (hash) => files.get(hash)!)).recipe)).toBe(recipeText(next));
  }
});

test("strokes in the order they were made: the same world and the same ground, to the last bit", { timeout: 60_000 }, async () => {
  streamed.open = true;
  const sculpt = sculpted(150);
  for (const r of [sculpt, rich(), walls(), sculpted(70, palmBay())]) {
    const { made } = await open(r), file = await writeVersion(r, made, []), got = (await readVersion(file.file, async () => file.file)).recipe;
    expect(recipeText(got)).toBe(recipeText(r));
    // Every stroke stands in one of those parts, in its order, and none in the scene.
    const parts = piecesOf(r, made), rows = parts.filter((p) => p.name.startsWith("at/strokes/")).map((p) => JSON.parse(new TextDecoder().decode(p.bytes)));
    expect(rows.flat().map((w) => w[3].id)).toEqual(r.edits.map((e) => e.id));
    expect(Math.max(...rows.map((w) => w.length))).toBeLessThanOrEqual(64);
    expect(JSON.parse(new TextDecoder().decode(parts.find((p) => p.name === "scene")!.bytes)).base.edits).toEqual([]);
    if (r !== sculpt) continue;
    expect(rows.map((w) => w.length)).toEqual([64, 64, 22]);
    const near = new Map([0, 40, 90, 149].flatMap((i) => chunksTouched(r, r.edits[i]!).slice(0, 4)).map((c) => [JSON.stringify(c), c]));
    expect(near.size).toBeGreaterThan(8);
    let solid = 0;
    for (const c of near.values()) { const { values } = chunkField(got, c); expect(values).toEqual(chunkField(r, c).values); if (new Set(values).size > 2) solid++; }
    expect(solid).toBeGreaterThan(3);
  }
});

test("a file with its strokes by place opens as before, and the next one is made after it", { timeout: 60_000 }, async () => {
  streamed.open = true;
  for (const r of [sculpted(150), rich(), palmBay()]) {
    const { names, made } = await open(r), { files, get } = shelf(), old = byPlace(r, made), is = await stampOf(r, made);
    expect(old.some((p) => p.name.startsWith("at/strokes/"))).toBe(false);
    const first = await packVersion(old, { is, from: made.from, holds: holds(made) });
    files.set(first.hash, first.file);
    expect(recipeText((await readVersion(first.file, get)).recipe)).toBe(recipeText(r));
    const next = normalize({ ...r, edits: [...r.edits, { ...sculpted(1).edits[0]!, id: r.edits.at(-1)!.id + 1 }] }), edit = names.change(next, is)!, second = await writeVersion(next, names.table(next), [edit], first);
    files.set(second.hash, second.file);
    const got = await readVersion(second.file, get);
    expect(recipeText(got.recipe)).toBe(recipeText(next));
    expect(got.made).toEqual(names.table(next));
  }
});

test("one more stroke makes one part new, the last; one taken out of the middle, only its own", async () => {
  streamed.open = true;
  const r = sculpted(200), { names, made } = await open(r), on = await stampOf(r, made), first = await writeVersion(r, made, []), fresh = (w: Written) => w.list.parts.filter((p) => p[2] === 0).map((p) => p[0]);
  const more = normalize({ ...r, edits: [...r.edits, { ...r.edits[0]!, id: 201 }] }), added = names.change(more, on)!, second = await writeVersion(more, names.table(more), [added], first);
  expect(fresh(second)).toEqual(["at/strokes/00003", "edits", "made"]);
  expect(second.size).toBeLessThan(first.size / 2);
  const less = normalize({ ...more, edits: more.edits.filter((e) => e.id !== 70) }), cut = names.change(less, on)!, third = await writeVersion(less, names.table(less), [cut], second);
  expect(fresh(third)).toEqual(["at/strokes/00001", "edits", "made"]);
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
