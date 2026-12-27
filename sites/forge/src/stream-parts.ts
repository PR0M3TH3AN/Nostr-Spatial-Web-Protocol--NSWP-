/**
 * A world as the parts of a version, and back. Strokes are cut in the order they were made, since nearly every change adds
 * one at the end: only the last part is new then. All else is cut by place, as a published world is (`partition`), so that
 * a change touches few parts. A row says the piece's name instead of its place in the list: taking one out would shift all
 * the others. The order of the lists is in the table of names, a part of its own.
 *
 *   scene          the settings, and what isn't cut by place
 *   model/<hash>   one model
 *   made           the table of names (lasting-table.ts)
 *   edits          the edits that went into this version since the one before
 *   at/strokes/<number>          rows [list, author's place, number, piece], 64 strokes at most
 *   at/<cell>/<layer>/<number>   the same for the other lists
 *
 * Reading asks only for the names of the rows, so files that have their strokes by place open as well.
 */
import { covers, fits, holds, isNewer, namesIn, numberOf, stampOf, type Made } from "./lasting-table.js";
import { checked } from "./library.js";
import { partition } from "./spatial-pages.js";
import { inOrder, readEdit } from "./stream-edits.js";
import { packVersion, readList, readParts, UnknownForm, type List, type Piece, type Written } from "./stream-pack.js";
import { NewerForm, streamed } from "./streamed.js";
import type { Asset, Pose } from "./studio-assets.js";
import { canonical, type Canon } from "./voxel/canonical.js";
import type { Recipe } from "./voxel/recipe.js";
import type { AnySort } from "./workshop-names.js";
import type { EditRecord } from "./workshop-records.js";

const bytes = (v: unknown) => new TextEncoder().encode(canonical(v as Canon)), read = (b: Uint8Array | undefined) => { if (!b) throw Error("Damaged version: a part is missing."); return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b)); };
const sortOf: Record<string, AnySort> = { edits: "stroke", plants: "plant", marks: "mark", blocks: "block", lights: "light", poses: "thing", effects: "effect", decals: "decal" };
type Row = [key: string, author: number, n: number, piece: object];
type Kept = Omit<Asset, "model" | "poses"> & { slot: number; count: number };

/** So many strokes to a part. By their ids, which only rise: one taken out from the middle changes its own part and no later one. */
const TOGETHER = 64;
export function piecesOf(r: Recipe, made: Made, edits: readonly EditRecord[] = []): Piece[] {
  const { scene, pages } = partition({ ...r, edits: [] }), names = namesIn(made), author = new Map(made.authors.map((a, i) => [a[0], i])), first: number[] = [], strokes = new Map<number, Row[]>();
  let n = 0;
  for (const a of r.studio?.models ?? []) { first.push(n); n += a.poses.length; }
  const place = (key: string, i: number) => (key === "poses" ? first[Math.floor(i / 64)] + (i % 64) : i);
  const row = (key: string, i: number, v: object): Row => { const { tag, n } = numberOf(names[sortOf[key]][i]); return [key, author.get(tag)!, n, v]; };
  r.edits.forEach((e, i) => { const part = Math.floor((e.id - 1) / TOGETHER), rows = strokes.get(part); if (rows) rows.push(row("edits", i, e)); else strokes.set(part, [row("edits", i, e)]); });
  return [
    { name: "scene", bytes: bytes({ base: scene.base, assets: (scene.assets ?? []).map(({ hash, slot, count }) => ({ hash, slot, count })) }) },
    { name: "made", bytes: bytes(made) },
    ...(edits.length ? [{ name: "edits", bytes: bytes(edits) }] : []),
    ...(scene.assets ?? []).map(({ hash, model }) => ({ name: "model/" + hash, bytes: bytes(model) })),
    ...pages.map((p) => ({ name: "at/" + p.cell + "/" + (p.layer ?? "all") + "/" + p.part, bytes: bytes(p.rows.map(([key, i, v]) => row(key, place(key, i), v))) })),
    ...[...strokes].map(([part, rows]) => ({ name: "at/strokes/" + String(part).padStart(5, "0"), bytes: bytes(rows) })),
  ];
}
export function fromPieces(parts: ReadonlyMap<string, Uint8Array>): { recipe: Recipe; made: Made; edits: EditRecord[] } {
  const { base, assets } = read(parts.get("scene")) as { base: Recipe; assets: Kept[] }, raw = read(parts.get("made")) as Made, s = base.studio, cut = new Map<string, object>();
  for (const [name, b] of parts) if (name.startsWith("at/")) for (const [key, a, n, v] of read(b) as Row[]) cut.set(sortOf[key] + "/" + raw.authors[a][0] + "-" + n, v);
  const names = namesIn(raw);
  // What isn't in a part stayed in the scene, in the same order.
  const whole = <T>(sort: AnySort, rest: readonly T[] = []) => { let i = 0; return names[sort].map((name) => (cut.get(sort + "/" + name) ?? rest[i++]) as T); };
  const some = (key: string, all: unknown[]) => (all.length ? { [key]: all } : {});
  let studio = s;
  if (s) {
    const pinned = [...(s.models ?? [])], at = new Map(assets.map((a) => [a.slot, a])), models: Asset[] = [];
    let n = 0;
    for (let slot = 0, all = pinned.length + assets.length; slot < all; slot++) {
      const a = at.get(slot), poses = a ? names.thing.slice(n, n + a.count).map((name) => cut.get("thing/" + name) as Pose) : [];
      const one = a ? { hash: a.hash, model: read(parts.get("model/" + a.hash)), poses } : pinned.shift()!;
      models.push(one);
      n += one.poses.length;
    }
    studio = { ...s, blocks: whole("block", s.blocks), lights: whole("light", s.lights), ...some("plants", whole("plant", s.plants)), ...some("marks", whole("mark", s.marks)), ...some("decals", whole("decal", s.decals)), ...some("effects", whole("effect", s.effects)), ...some("models", models) } as typeof s;
  }
  const recipe = checked({ ...base, edits: whole("stroke", base.edits), ...(studio ? { studio } : {}) }), made = fits(raw, recipe);
  if (isNewer(raw)) throw new NewerForm();
  if (!made) throw Error("Damaged version: the names don't fit.");
  return { recipe, made, edits: parts.has("edits") ? (read(parts.get("edits")) as unknown[]).map(readEdit) : [] };
}

/** The next version's file. Off in this Forge: see streamed.ts. */
export async function writeVersion(r: Recipe, made: Made, edits: readonly EditRecord[], before?: Written) {
  if (!streamed.open) throw Error("Versions in parts aren't written by this Forge.");
  if (!covers(holds(made), Object.fromEntries(edits.map((e) => [e.by, numberOf(e.n).n])))) throw Error("These edits aren't in this version.");
  // Once they are folded nobody can check it any more: all they were built on is in it, and none in the middle is left out.
  const all = inOrder([...edits]), last = new Map<string, number>();
  for (const e of all) {
    if (!covers(holds(made), e.knew ?? {}) || (last.has(e.by) && last.get(e.by) !== e.prev)) throw Error("An edit that these were built on isn't in this version.");
    last.set(e.by, numberOf(e.n).n);
  }
  return packVersion(piecesOf(r, made, all), { is: await stampOf(r, made), from: made.from, holds: holds(made) }, before);
}
/** A version from its newest file, and those it names. It is what it says it is, or this throws. */
export async function readVersion(file: Uint8Array, get: (hash: string) => Promise<Uint8Array>): Promise<{ recipe: Recipe; made: Made; edits: EditRecord[]; written: Written; list: List }> {
  try {
    const written = await readList(file), { parts, closed } = await readParts(file, written, get);
    if (closed.length) throw new NewerForm("This world has a part this Forge can't open yet.");
    const got = fromPieces(parts);
    if (await stampOf(got.recipe, got.made) !== written.list.is) throw Error("Damaged version: it isn't the world it says.");
    return { ...got, written, list: written.list };
  } catch (e) {
    throw e instanceof UnknownForm ? new NewerForm() : e;
  }
}
