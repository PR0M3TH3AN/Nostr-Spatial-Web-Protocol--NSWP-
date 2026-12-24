/**
 * A number for every piece of a world, and who made it. A piece's name is `<tag>-<n>`: the tag is drawn at random once for
 * each author on each device, `n` counts up for that tag and is never used again. Two builders never give the same name.
 *
 * Names live in this page's memory only: nothing here is saved. `layout` makes every piece anew with each change, so a
 * piece is known again by the place its command gave it (`carry`), else by equal content (`follow`). Lasting names saved
 * in the world can take the place of this file.
 */
import type { Studio } from "./voxel/studio.js";

export type Author = { name: string; kind: "person" | "agent" };
export const sorts = ["block", "light", "plant", "sign", "thing", "decal"] as const;
export type Sort = (typeof sorts)[number];
export type Content = Record<string, unknown>;
/** `piece` is the object in the studio's own list. `content` is all that makes it what it is: a thing's model too. */
export type Item = { sort: Sort; piece: object; content: Content };

function list(s: Studio, sort: Sort): Item[] {
  if (sort === "thing") return (s.models ?? []).flatMap((a) => a.poses.map((p) => ({ sort, piece: p, content: { hash: a.hash, ...p } })));
  const all: object[] = (sort === "block" ? s.blocks : sort === "light" ? s.lights : sort === "plant" ? s.plants : sort === "sign" ? s.signs : s.decals) ?? [];
  return all.map((piece) => ({ sort, piece, content: piece as Content }));
}
export const items = (s: Studio) => sorts.flatMap((sort) => list(s, sort));
/** The same text for the same content, whatever the order of its fields. */
export const text = (v: unknown) => JSON.stringify(v, (_, o) => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))) : o));

const equal = (a: unknown, b: unknown) => a === b || (typeof a === "object" && typeof b === "object" && text(a) === text(b));
export function same(a: Content, b: Content) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => equal(a[k], b[k]));
}
/** How much of two pieces is alike, 0 to 1. A sign has an id of its own, which settles it. */
function alike(a: Content, b: Content) {
  if (a.id !== undefined || b.id !== undefined) return a.id === b.id ? 1 : 0;
  if (a.type !== b.type || a.kind !== b.kind) return 0;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => equal(a[k], b[k])).length / keys.size;
}
const drawn = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");

export class Names {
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
  private give(piece: object, name: string) { this.names.set(piece, name); }

  /** Another world: its pieces are new ones, whatever they look like. */
  start(s: Studio, tag: string) {
    this.former.clear();
    for (const { piece } of items(s)) this.give(piece, this.next(tag));
  }
  /** `to` came from `before` by a command: these names, in this order. `touched` are those it made, changed or removed. */
  carry(before: Studio, order: string[], touched: ReadonlySet<string>, to: Studio) {
    this.leave(items(before).filter((i) => touched.has(this.of(i.piece)!)));
    items(to).forEach((i, n) => this.give(i.piece, order[n]));
  }
  /** A change made elsewhere: by hand, Undo, Redo. What is new in it belongs to `tag`. */
  follow(before: Studio, after: Studio, tag: string) {
    for (const sort of sorts) this.match(list(before, sort), list(after, sort), tag);
  }

  private leave(gone: Item[]) {
    for (const { content, piece } of gone) {
      const key = text(content), name = this.of(piece)!;
      this.former.set(key, [...(this.former.get(key) ?? []).filter((n) => n !== name), name]);
    }
  }
  private match(a: Item[], b: Item[], tag: string) {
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
    this.leave(left);
    // 2. Content that was here before, as after Undo: the name it had then, unless another piece has it now.
    const used = news.length ? new Set(b.map((i) => this.of(i.piece))) : new Set();
    news = news.filter((i) => {
      const name = this.former.get(text(i.content))?.filter((f) => !used.has(f)).at(-1);
      if (!name) return true;
      this.give(i.piece, name);
      used.add(name);
      left = left.filter((o) => this.of(o.piece) !== name);
      return false;
    });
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
