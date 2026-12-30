/**
 * A number for every piece of a world, and who made it. A piece's name is `<tag>-<n>`: the tag is drawn at random once for
 * each author on each visit of a page, `n` counts up for that tag. No tag is ever taken up again, after a reload or in a
 * second tab, so there is no counter that two pages could share or a browser could lose: no name is given twice.
 *
 * `layout` makes every piece anew with each change, so a piece is known again by the place its command gave it (`carry`),
 * else by equal content (`follow`). How names are saved with a world: lasting-table.ts.
 */
import type { Recipe } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";

export type Author = { name: string; kind: "person" | "agent" };
export const sorts = ["block", "light", "plant", "sign", "thing", "decal"] as const;
export const sceneSorts = [...sorts, "effect", "mark"] as const;
export type Sort = (typeof sceneSorts)[number];
/** Keep the order of the full list independent of the tools open for this visit. `stroke`: of the ground. `mark`: painted. */
const others = ["stroke", "mark", "entrance", "volume", "effect", "water"] as const;
export const allSorts = [...sorts, ...others] as const;
export type AnySort = (typeof allSorts)[number];
/** Where each list stands in the studio. Things stand under their models, and strokes beside the studio. */
export const listed = { block: "blocks", light: "lights", plant: "plants", sign: "signs", decal: "decals", mark: "marks", entrance: "entities", volume: "zones", effect: "effects", water: "waters" } as const;
export type Content = Record<string, unknown>;
/** `piece` is the object in the studio's own list. `content` is all that makes it what it is: a thing's model too. */
export type Item<S extends AnySort = AnySort> = { sort: S; piece: object; content: Content };

function list<S extends AnySort>(s: Studio | undefined, sort: S, strokes?: object[]): Item<S>[] {
  if (sort === "thing") return (s?.models ?? []).flatMap((a) => a.poses.map((p) => ({ sort, piece: p, content: { hash: a.hash, ...p } })));
  const all: object[] = (sort === "stroke" ? strokes : s?.[listed[sort as keyof typeof listed]]) ?? [];
  return all.map((piece) => ({ sort, piece, content: piece as Content }));
}
export const items = (s: Studio, active: readonly Sort[] = sorts) => active.flatMap((sort) => list(s, sort));
/** One list of a whole world, in its order. */
export const listOf = (r: Recipe, sort: AnySort) => list(r.studio, sort, r.edits);
/** The same text for the same content, whatever the order of its fields. */
export const text = (v: unknown) => JSON.stringify(v, (_, o) => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))) : o));

const equal = (a: unknown, b: unknown) => a === b || (typeof a === "object" && typeof b === "object" && text(a) === text(b));
export function same(a: Content, b: Content) {
  if (a === b) return true;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => equal(a[k], b[k]));
}
/** How much of two pieces is alike, 0 to 1. A sign has an id of its own, which settles it. */
function alike(a: Content, b: Content) {
  // A stroke of the ground is made once. Its number is given again after Undo, to another one.
  if (a.pointsMm) return a.id === b.id && a.op === b.op && equal(a.pointsMm, b.pointsMm) ? 1 : 0;
  if (a.id !== undefined || b.id !== undefined) return a.id === b.id ? 1 : 0;
  if (a.type !== b.type || a.kind !== b.kind) return 0;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => equal(a[k], b[k])).length / keys.size;
}
/** 48 bits: with thousands of visits to one world, two of the same are still not to be expected. */
const drawn = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");

export class Names {
  /** A rehearsal also follows effects and landscape strokes. Saved names keep their usual order. */
  active: readonly Sort[] = sorts;
  /** Tag → who it stands for. */
  readonly authors = new Map<string, Author>();
  private counts = new Map<string, number>();
  private names = new WeakMap<object, string>();
  /** Content that went away → the names it had, newest last. Undo and Redo bring the same content back. */
  private former = new Map<string, string[]>();
  constructor(private draw = drawn) {}

  author(who: Author): string {
    let tag = this.draw();
    while (this.authors.has(tag)) tag = this.draw();
    this.authors.set(tag, { ...who });
    return tag;
  }
  next(tag: string): string {
    const n = (this.counts.get(tag) ?? 0) + 1;
    this.counts.set(tag, n);
    return tag + "-" + n;
  }
  of(piece: object) { return this.names.get(piece); }
  /** The highest number given for this tag so far. */
  last(tag: string) { return this.counts.get(tag) ?? 0; }
  /** An author of before, by the tag they had. Their numbers go on after `last`. */
  known(tag: string, who: Author, last: number) {
    this.authors.set(tag, { ...who });
    this.counts.set(tag, Math.max(last, this.last(tag)));
  }
  /** Names that were saved with a world, in the order of its list. */
  put(r: Recipe, sort: AnySort, names: readonly string[]) { listOf(r, sort).forEach((i, at) => this.give(i.piece, names[at])); }
  /** `follow` for every list of a world. */
  followAll(before: Recipe, after: Recipe, tag: string) {
    for (const sort of allSorts) this.match(listOf(before, sort), listOf(after, sort), tag);
  }
  followStrokes(before: Recipe, after: Recipe, tag: string) { this.match(listOf(before, "stroke"), listOf(after, "stroke"), tag); }
  /** A name it had on an earlier page. */
  call(piece: object, name: string) { this.give(piece, name); }
  private give(piece: object, name: string) { this.names.set(piece, name); }

  /** Another world: its pieces are new ones, whatever they look like. */
  start(s: Studio, tag: string) {
    this.former.clear();
    for (const { piece } of items(s, this.active)) this.give(piece, this.next(tag));
  }
  /** Apply a command's exact order. Only its history snapshot keeps retired names. */
  carry(order: string[], to: Studio) {
    items(to, this.active).forEach((i, n) => this.give(i.piece, order[n]));
  }
  /** A change made elsewhere: by hand, Undo, Redo. What is new in it belongs to `tag`. */
  follow(before: Studio, after: Studio, tag: string) {
    for (const sort of this.active) this.match(list(before, sort), list(after, sort), tag, false);
  }

  /** These went away or are changed now. Brought back as they were, they are the same pieces again. */
  leave(gone: Item[]) {
    for (const { content, piece } of gone) {
      const key = text(content), name = this.of(piece)!;
      this.former.set(key, [...(this.former.get(key) ?? []).filter((n) => n !== name), name]);
    }
  }
  private match(a: Item[], b: Item[], tag: string, remember = true) {
    let head = 0, tail = 0;
    const n = Math.min(a.length, b.length), pass = (from: Item, to: Item) => this.give(to.piece, this.of(from.piece)!);
    while (head < n && same(a[head].content, b[head].content)) pass(a[head], b[head++]);
    while (tail < n - head && same(a[a.length - 1 - tail].content, b[b.length - 1 - tail].content)) { pass(a[a.length - 1 - tail], b[b.length - 1 - tail]); tail++; }
    const olds = new Map<string, Item[]>();
    let news = b.slice(head, b.length - tail);
    for (const i of a.slice(head, a.length - tail)) {
      const key = text(i.content), alikes = olds.get(key);
      if (alikes) alikes.push(i); else olds.set(key, [i]);
    }
    // 1. The same content at another place in the list.
    news = news.filter((i) => { const from = olds.get(text(i.content))?.shift(); if (from) pass(from, i); return !from; });
    let left = [...olds.values()].flat();
    // Only the persistent stream table needs to look back by content.
    // Command history explicitly supplies the snapshot instead.
    if (remember) {
      this.leave(left);
      const fresh = new Set(news), used = new Set(news.length ? b.filter(i => !fresh.has(i)).map(i => this.of(i.piece)) : []);
      news = news.filter(i => {
        const name = this.former.get(text(i.content))?.filter(f => !used.has(f)).at(-1);
        if (!name) return true;
        this.give(i.piece, name);
        used.add(name);
        left = left.filter(o => this.of(o.piece) !== name);
        return false;
      });
    }
    // 3. A changed piece: at the same place in a list that kept its length, or by far the most alike.
    const old = new Set(left), place = a.length === b.length ? new Map(b.map((i, at) => [i, a[at]])) : undefined;
    const few = left.length * news.length <= 10_000;
    for (const i of news) {
      let best = place?.get(i);
      if (!best || !old.has(best) || !alike(best.content, i.content)) {
        best = undefined;
        let most = 0.7;
        if (few && i.sort !== "plant") for (const o of old) { const share = alike(o.content, i.content); if (share >= most) { most = share + 1e-9; best = o; } }
      }
      if (best) { pass(best, i); old.delete(best); }
      else this.give(i.piece, this.next(tag));
    }
  }
}
