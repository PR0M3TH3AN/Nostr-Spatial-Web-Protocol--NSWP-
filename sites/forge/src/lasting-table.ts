/**
 * The names of a world's pieces and strokes as they are saved (world format 23): beside the lists, as `made`. Not a field
 * on each piece, because many tools make pieces anew and would lose it.
 *
 * It isn't part of the world. The world's hash is the same with it and without it, a table that doesn't fit never keeps a
 * world from opening, and `normalize` leaves it out: so what is published or exported, which is all made from a recipe,
 * can't carry it. Only `privateFile`, the device and the edits after a version know of it.
 */
import { canonical, sha256Hex, type Canon } from "./voxel/canonical.js";
import { NewerForm } from "./streamed.js";
import { FORMAT, normalize, type Recipe } from "./voxel/recipe.js";
import { allSorts, listOf, type AnySort } from "./workshop-names.js";

export const MADE_FORMAT = 23;
/** A tag, the highest number given for it, whether it is a person (0) or an agent (1), and the name they go by. */
export type Maker = [tag: string, last: number, kind: 0 | 1, name: string];
/** So many in a row of a list: whose they are (the place in `authors`), and the number of the first. */
export type Run = [author: number, first: number, many: number];
export type Made = {
  v: 1;
  /** The world it is the table of. Two worlds may have the same content, and so the same hash. */
  world: string;
  /** The versions this one was made from (`stampOf`), the latest first. */
  from: string[];
  authors: Maker[];
  /** In the order of each list. Empty lists have none. */
  runs: Partial<Record<AnySort, Run[]>>;
};
export type Named = Record<AnySort, string[]>;
/** A table is at most this long, on top of what a world may be. */
export const MADE_BYTES = 524_288;
export const MOST_FROM = 16;
const MOST_MAKERS = 4096;
export const hash = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
export const isTag = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8,16}$/.test(s);
export const isWorld = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);
const count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const only = (o: object, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k)), fields = ["v", "world", "from", "authors", "runs"];

/** The table, if it says exactly one name for every piece there is, and none twice. */
export function fits(input: unknown, r: Recipe): Made | undefined {
  const m = input as Made;
  if (!m || typeof m !== "object" || m.v !== 1 || !only(m, fields) || !isWorld(m.world) || !Array.isArray(m.from) || m.from.length > MOST_FROM || !m.from.every(hash)) return;
  if (!Array.isArray(m.authors) || m.authors.length > MOST_MAKERS || !m.runs || typeof m.runs !== "object" || !only(m.runs, allSorts)) return;
  if (!m.authors.every((a) => Array.isArray(a) && a.length === 4 && isTag(a[0]) && count(a[1]) && (a[2] === 0 || a[2] === 1) && typeof a[3] === "string" && a[3].length <= 64)) return;
  if (new Set(m.authors.map((a) => a[0])).size !== m.authors.length) return;
  const given: [number, number][][] = m.authors.map(() => []);
  for (const sort of allSorts) {
    const runs = m.runs[sort] ?? [];
    let n = 0;
    if (!Array.isArray(runs)) return;
    for (const run of runs) {
      if (!Array.isArray(run) || run.length !== 3 || !run.every(count)) return;
      const [a, first, many] = run;
      if (!m.authors[a] || first < 1 || many < 1 || first + many - 1 > m.authors[a][1]) return;
      given[a].push([first, first + many]);
      n += many;
    }
    if (n !== listOf(r, sort).length) return;
  }
  for (const all of given) if (all.sort((x, y) => x[0] - y[0]).some(([first], i) => i > 0 && first < all[i - 1][1])) return;
  return { v: 1, world: m.world, from: [...m.from], authors: m.authors.map((a) => [...a]), runs: Object.fromEntries(allSorts.flatMap((s) => (m.runs[s]?.length ? [[s, m.runs[s]!.map((run) => [...run])]] : []))) };
}
/** A table with something in it that this Forge doesn't know. It must not be taken for a damaged one: the next save would lose it. */
export function isNewer(raw: unknown): boolean {
  const m = raw as Made | null, more = (n: unknown, most: number) => Number.isSafeInteger(n) && (n as number) > most, longer = (all: unknown, most: number) => Array.isArray(all) && all.some((a) => Array.isArray(a) && a.length > most);
  if (!m || typeof m !== "object" || Array.isArray(m)) return false;
  if (m.v !== 1) return more(m.v, 1);
  if (!only(m, fields) || longer(m.authors, 4) || (Array.isArray(m.authors) && m.authors.some((a) => Array.isArray(a) && more(a[2], 1)))) return true;
  return !!m.runs && typeof m.runs === "object" && (!only(m.runs, allSorts) || Object.values(m.runs).some((runs) => longer(runs, 3)));
}
/** `lacks`: the table isn't here, and why nothing may be saved over this world until it is. */
export type Table = { made?: Made; lacks?: string };
/**
 * The table beside this world, as it was read. Another world's is never used. One that doesn't fit is left out, with a line
 * to the console: the world gets new names. One from a newer Forge is left alone.
 */
export function madeOf(input: unknown, r: Recipe, world: string): Table {
  const raw = (input as { made?: unknown } | null)?.made;
  if (raw === undefined) return {};
  if (isNewer(raw)) return { lacks: new NewerForm().message };
  const made = fits(raw, r);
  if (made?.world === world) return { made };
  if (!made) console.warn("Forge: the names saved with this world don't fit it. Its pieces get new ones.");
  return {};
}
export const namesIn = (m: Made): Named => Object.fromEntries(allSorts.map((s) => [s, (m.runs[s] ?? []).flatMap(([a, first, many]) => Array.from({ length: many }, (_, i) => m.authors[a][0] + "-" + (first + i)))])) as Named;
export const numberOf = (name: string) => { const at = name.lastIndexOf("-"); return { tag: name.slice(0, at), n: Number(name.slice(at + 1)) }; };
export function runsOf(names: Named, authors: Maker[]): Made["runs"] {
  const at = new Map(authors.map((a, i) => [a[0], i]));
  return Object.fromEntries(allSorts.flatMap((s) => {
    const runs: Run[] = [];
    for (const name of names[s]) {
      const { tag, n } = numberOf(name), a = at.get(tag), last = runs.at(-1);
      if (a === undefined) throw Error("A piece has no author.");
      if (last && last[0] === a && last[1] + last[2] === n) last[2]++; else runs.push([a, n, 1]);
    }
    return runs.length ? [[s, runs]] : [];
  }));
}
/** Up to which number each author's work is in this version: of the pieces, and of the edits, which count along. */
export const holds = (m?: Made): Record<string, number> => Object.fromEntries((m?.authors ?? []).map((a) => [a[0], a[1]]));
/** Whether all of `b` is in `a`. */
export const covers = (a: Record<string, number>, b: Record<string, number>) => Object.keys(b).every((tag) => (Object.hasOwn(a, tag) ? a[tag] : 0) >= b[tag]);

/** A world as it is kept privately. Without a table these are the same bytes as ever. */
export function worldText(r: Recipe, made?: Made): string {
  const world = normalize(r);
  return canonical(made ? { ...world, format: Math.max(MADE_FORMAT, world.format ?? 0), made: made as unknown as Canon } : world);
}
/**
 * The name of a version with its table: what the edits after it say they were made on. The world's own hash wouldn't do.
 * Two versions that look the same can have other names, and the edits speak of names. Without a table it is that hash.
 */
export const stampOf = (r: Recipe, made?: Made) => sha256Hex(worldText(r, made));
const MARK = '"made":{';
/**
 * A version with its table stands on the device under the world's hash and its name. The one that is there isn't written over
 * by one whose table doesn't know all the work it does, nor is one from a newer Forge: another page may be adding edits to it.
 */
export function keepsNames(now: string | null, text: string): string {
  // In a sign's words the quotes would have a stroke before them.
  if (!now?.includes(MARK)) return text;
  if (!text.includes(MARK)) return now;
  try {
    const was = JSON.parse(now).made;
    if (isNewer(was)) return now;
    const [a, b] = [was, JSON.parse(text).made].map(holds);
    return covers(b, a) ? text : now;
  } catch {
    return text;
  }
}

/**
 * Which of two versions of one world is the newer one: `a`, `b`, the `same`, or neither (`apart`): then a person chooses.
 * By what each was made from, and by whose edits up to which number are in it. Never by the clock: another device's may be wrong.
 */
export type Side = { stamp: string; from: readonly string[]; holds?: Record<string, number> };
export function newer(a: Side, b: Side): "a" | "b" | "same" | "apart" {
  if (a.stamp === b.stamp) return "same";
  const ab = a.from.includes(b.stamp), ba = b.from.includes(a.stamp);
  if (ab !== ba) return ab ? "a" : "b";
  if (a.holds && b.holds) {
    const all = covers(a.holds, b.holds), none = covers(b.holds, a.holds);
    if (all !== none) return all ? "a" : "b";
  }
  return "apart";
}
