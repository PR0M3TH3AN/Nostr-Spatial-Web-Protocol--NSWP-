/**
 * A world as the parts of a version, and back. Strokes are cut in the order they were made, since nearly every change adds
 * one at the end: only the last part is new then. All else is cut by place, as a published world is (`partition`), so that
 * a change touches few parts. A row says the piece's name instead of its place in the list: taking one out would shift all
 * the others. The order of the lists is in the table of names, a part of its own.
 *
 *   scene          the settings, and what isn't cut by place
 *   model/<hash>   one model
 *   made           the table of names (lasting-table.ts)
 *   info           what My Worlds shows of it: { name, date, thumb, parent }
 *   edits          the edits that went into this version since the one before
 *   at/strokes/<number>          rows [list, author's place, number, piece], 64 strokes at most
 *   at/<cell>/<layer>/<number>   the same for the other lists
 *
 * The list in front says what it takes to read it (`needs`: the world's format), and `from` which versions this one has in it.
 * One without a table is named there by its content's hash: the first version of a world with names comes from such a one,
 * and its own table can't say so.
 *
 * Reading asks only for the names of the rows, so files that have their strokes by place open as well.
 */
import { covers, fits, hash, holds, isNewer, MADE_FORMAT, namesIn, numberOf, stampOf, type Made } from "./lasting-table.js";
import { checked, title, type Revision } from "./library.js";
import { partition } from "./spatial-pages.js";
import { inOrder, readEdit } from "./stream-edits.js";
import { packVersion, readList, readParts, UnknownForm, type List, type Piece, type Written } from "./stream-pack.js";
import { NewerForm, streamed } from "./streamed.js";
import type { Asset, Pose } from "./studio-assets.js";
import { canonical, type Canon } from "./voxel/canonical.js";
import { formOf, needsOf } from "./saving-test.js";
import { needsNewer, normalize, type Recipe } from "./voxel/recipe.js";
import type { AnySort } from "./workshop-names.js";
import type { EditRecord } from "./workshop-records.js";

const bytes = (v: unknown) => new TextEncoder().encode(canonical(v as Canon)), read = (b: Uint8Array | undefined) => { if (!b) throw Error("Damaged version: a part is missing."); return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b)); };
const sortOf: Record<string, AnySort> = { edits: "stroke", plants: "plant", marks: "mark", blocks: "block", lights: "light", poses: "thing", effects: "effect", decals: "decal" };
type Row = [key: string, author: number, n: number, piece: object];
/** What isn't told by the world itself. */
export type About = Pick<Revision, "name" | "date" | "thumb" | "parent">;
type Kept = Omit<Asset, "model" | "poses"> & { slot: number; count: number };

/** So many strokes to a part. By their ids, which only rise: one taken out from the middle changes its own part and no later one. */
const TOGETHER = 64;
export function piecesOf(r: Recipe, made: Made, edits: readonly EditRecord[] = [], info?: About): Piece[] {
  const { scene, pages } = partition({ ...r, edits: [] }), names = namesIn(made), author = new Map(made.authors.map((a, i) => [a[0], i])), first: number[] = [], strokes = new Map<number, Row[]>();
  let n = 0;
  for (const a of r.studio?.models ?? []) { first.push(n); n += a.poses.length; }
  const place = (key: string, i: number) => (key === "poses" ? first[Math.floor(i / 64)] + (i % 64) : i);
  const row = (key: string, i: number, v: object): Row => { const { tag, n } = numberOf(names[sortOf[key]][i]); return [key, author.get(tag)!, n, v]; };
  r.edits.forEach((e, i) => { const part = Math.floor((e.id - 1) / TOGETHER), rows = strokes.get(part); if (rows) rows.push(row("edits", i, e)); else strokes.set(part, [row("edits", i, e)]); });
  return [
    { name: "scene", bytes: bytes({ base: scene.base, assets: (scene.assets ?? []).map(({ hash, slot, count }) => ({ hash, slot, count })) }) },
    { name: "made", bytes: bytes(made) },
    ...(info ? [{ name: "info", bytes: bytes({ name: info.name, date: info.date, thumb: info.thumb, parent: info.parent }) }] : []),
    ...(edits.length ? [{ name: "edits", bytes: bytes(edits) }] : []),
    ...(scene.assets ?? []).map(({ hash, model }) => ({ name: "model/" + hash, bytes: bytes(model) })),
    ...pages.map((p) => ({ name: "at/" + p.cell + "/" + (p.layer ?? "all") + "/" + p.part, bytes: bytes(p.rows.map(([key, i, v]) => row(key, place(key, i), v))) })),
    ...[...strokes].map(([part, rows]) => ({ name: "at/strokes/" + String(part).padStart(5, "0"), bytes: bytes(rows) })),
  ];
}
/** Damaged or not there: the world opens all the same, and whoever opens it has a name for it. */
function aboutIn(b: Uint8Array | undefined): About | undefined {
  try {
    const { name, date, thumb, parent } = read(b) as About;
    if (typeof thumb !== "string" || !/^[A-Za-z0-9+/]{192}$/.test(thumb) || !Number.isSafeInteger(date) || date < 0 || date > 8640000000000000) return;
    return { name: title(name) || "World", date, thumb, parent: hash(parent) ? parent : null };
  } catch {
    return;
  }
}
export function fromPieces(parts: ReadonlyMap<string, Uint8Array>): { recipe: Recipe; made: Made; edits: EditRecord[]; info?: About } {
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
  const info = aboutIn(parts.get("info"));
  return { recipe, made, edits: parts.has("edits") ? (read(parts.get("edits")) as unknown[]).map(readEdit) : [], ...(info ? { info } : {}) };
}

/** The versions that are in one, as its list says. `also`: those its table can't name. */
export const MOST_PAST = 40;
const past = (made: Made, also: readonly string[]) => [...new Set([...made.from.slice(0, 1), ...also, ...made.from])].slice(0, MOST_PAST);
/** The next version's file. Off in this Forge: see streamed.ts. `also`: versions that are in it and have no table, by their content's hash. */
export async function writeVersion(r: Recipe, made: Made, edits: readonly EditRecord[], before?: Written, { info, also = [] }: { info?: About; also?: readonly string[] } = {}) {
  if (!streamed.open) throw Error("Versions in parts aren't written by this Forge.");
  if (!covers(holds(made), Object.fromEntries(edits.map((e) => [e.by, numberOf(e.n).n])))) throw Error("These edits aren't in this version.");
  // Once they are folded nobody can check it any more: all they were built on is in it, and none in the middle is left out.
  const all = inOrder([...edits]), last = new Map<string, number>();
  for (const e of all) {
    if (!covers(holds(made), e.knew ?? {}) || (last.has(e.by) && last.get(e.by) !== e.prev)) throw Error("An edit that these were built on isn't in this version.");
    last.set(e.by, numberOf(e.n).n);
  }
  return packVersion(piecesOf(r, made, all, info), { is: await stampOf(r, made), from: past(made, also), holds: holds(made), needs: needsOf(Math.max(MADE_FORMAT, normalize(r).format ?? 0)) }, before);
}
/** The list of a version, and that this Forge can read what it names. */
export async function readFront(file: Uint8Array): Promise<Written> {
  let written: Written;
  try { written = await readList(file); } catch (e) { throw e instanceof UnknownForm ? new NewerForm() : e; }
  if (needsNewer({ format: formOf(written.list.needs) })) throw new NewerForm();
  return written;
}
/** A version from its newest file, and those it names. It is what it says it is, or this throws. */
export async function readVersion(file: Uint8Array, get: (hash: string) => Promise<Uint8Array>): Promise<{ recipe: Recipe; made: Made; edits: EditRecord[]; info?: About; written: Written; list: List }> {
  const written = await readFront(file), { parts, closed } = await readParts(file, written, get);
  if (closed.length) throw new NewerForm("This world has a part this Forge can't open yet.");
  const got = fromPieces(parts);
  if (await stampOf(got.recipe, got.made) !== written.list.is) throw Error("Damaged version: it isn't the world it says.");
  return { ...got, written, list: written.list };
}
