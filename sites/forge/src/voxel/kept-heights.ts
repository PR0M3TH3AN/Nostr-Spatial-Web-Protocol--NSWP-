// What the older strokes made of each column of a surface piece, so that a small stroke on top is worked out alone.
// The search for a height halves the same range every time, so it asks at the same heights again and again. Kept for a
// column: what the older strokes left at the heights asked for, and at a few or all heights close to the ground. The
// stroke under the hand, water and floors are never in it. The heights stay the same to the last bit, which test/kept-heights.test.ts holds.
import { strokeBox } from "./field.js";
import type { Recipe, Stroke } from "./recipe.js";

/** Steps between two heights of the search, in mm, and how many of them are kept around the ground: at first, and for a column asked for again. */
export const STEP = 250, BAND = 16, FEW = 4;
/** Nothing known of this column. */
export const UNKNOWN = 65535;
const LIMIT = 6 * 1024 * 1024, LETTERS = 4_000_000, SIDE = 35, GRID = SIDE * SIDE;

export class Piece {
  /** The strokes over this piece in their order, as numbers. A column has the first `done` of them. */
  of: number[] = [];
  /** The broad strokes over it. Each lifts the ground and all older strokes with it, so another one makes everything here anew. */
  broad: number[] = [];
  /** Filled ahead, and nobody has drawn here yet. */
  guess = false;
  /** Whether there is room to keep what a column knew before beside what it learns. */
  roomy = true;
  /** A worker sharing storage with solid blocks checks growth too. */
  roomFor?: (extra: number) => boolean;
  run = 0;
  private others = new Map<number, number>();
  private size = 0;
  done!: Uint16Array; base!: Int32Array; low!: Int32Array; high!: Int32Array;
  /** For each step of the search: at which height it asked, and the answer. */
  at!: Int16Array; found!: Int16Array;
  /** The first height of the band, how many it has, and its answers. */
  from!: Int16Array; wide!: Uint8Array; band!: Int16Array;
  /** For columns whose ground went somewhere else: the search and the band from before, with a place of their own, counted from 1. */
  aside!: Uint16Array;
  private asides = 0;
  at2 = new Int16Array(0); found2 = new Int16Array(0); from2 = new Int16Array(0); band2 = new Int16Array(0); wide2 = new Uint8Array(0);
  constructor(private readonly x: number, private readonly z: number, private readonly gap: number, readonly depth: number) { this.grow(GRID + 200); }
  get bytes() { return this.size * (19 + 4 * this.depth + 2 * BAND) + this.wide2.length * (3 + 4 * this.depth + 2 * BAND); }
  /**
   * Keeps what a column knows beside what it is about to learn. A stroke and its Undo move the ground to and fro between two
   * heights: both are ready then.
   */
  putAside(c: number) {
    const { depth } = this;
    let k = this.aside[c]!;
    if (!k) {
      if (this.asides+1 >= this.wide2.length && this.roomFor && !this.roomFor(128*(3+4*depth+2*BAND))) return;
      k = this.aside[c] = ++this.asides;
      if (k >= this.wide2.length) {
        const size = this.wide2.length + 128, more = <T extends Uint8Array | Int16Array>(next: T, old: T) => { next.set(old as never); return next; };
        this.at2 = more(new Int16Array(size * depth), this.at2); this.found2 = more(new Int16Array(size * depth), this.found2);
        this.from2 = more(new Int16Array(size), this.from2); this.wide2 = more(new Uint8Array(size), this.wide2); this.band2 = more(new Int16Array(size * BAND), this.band2);
      }
    }
    for (let i = 0; i < depth; i++) { this.at2[k * depth + i] = this.at[c * depth + i]!; this.found2[k * depth + i] = this.found[c * depth + i]!; }
    for (let i = 0; i < BAND; i++) this.band2[k * BAND + i] = this.band[c * BAND + i]!;
    this.from2[k] = this.from[c]!; this.wide2[k] = this.wide[c]!;
  }
  /** What was put aside is no longer true. */
  drop(c: number) { const k = this.aside[c]!; if (k) { this.wide2[k] = 0; this.at2.fill(-1, k * this.depth, (k + 1) * this.depth); } }
  private grow(size: number) {
    const more = <T extends Uint8Array | Uint16Array | Int16Array | Int32Array>(next: T, old?: T) => { if (old) next.set(old as never); return next; }, old = this.size;
    this.done = more(new Uint16Array(size), this.done).fill(UNKNOWN, old);
    this.aside = more(new Uint16Array(size), this.aside);
    this.base = more(new Int32Array(size), this.base);
    this.low = more(new Int32Array(size), this.low);
    this.high = more(new Int32Array(size), this.high);
    this.at = more(new Int16Array(size * this.depth), this.at);
    this.found = more(new Int16Array(size * this.depth), this.found);
    this.wide = more(new Uint8Array(size), this.wide);
    this.from = more(new Int16Array(size), this.from);
    this.band = more(new Int16Array(size * BAND), this.band);
    this.size = size;
  }
  /** Where a column stands in the lists: the piece's own points and one around them by place, the few others of a seam as they come. */
  column(u: number, v: number) {
    const i = (u - this.x) / this.gap + 1, j = (v - this.z) / this.gap + 1;
    if (Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < SIDE && j < SIDE) return j * SIDE + i;
    const key = (u + 1048576) * 2097152 + v + 1048576;
    let c = this.others.get(key);
    if (c === undefined) {
      c = GRID + this.others.size;
      if (c >= this.size) {
        if (this.roomFor && !this.roomFor(400*(19+4*this.depth+2*BAND))) return -1;
        this.grow(this.size + 400);
      }
      this.others.set(key,c);
    }
    return c;
  }
}

/** One worker's pieces. Undo and other people's strokes can use a number again, so strokes are told apart by their whole text. */
export class KeptHeights {
  private readonly pieces = new Map<string, Piece>();
  private names = new WeakMap<Stroke, number>();
  private readonly texts = new Map<string, number>();
  private letters = 0;
  private named = 0;
  private ground = "";
  private readonly lands = new WeakMap<object, string>();
  private recipe?: Recipe;
  private broad: { box: ReturnType<typeof strokeBox>; s: Stroke }[] = [];
  private run = 0;
  /** The piece given out last. */
  last?: Piece;
  /** Columns answered from what was kept, and those worked out whole. */
  hits = 0; misses = 0;
  constructor(private readonly limit = LIMIT, private readonly available?: () => number) {}
  get kept() { let n = 0; for (const p of this.pieces.values()) n += p.bytes; return n; }
  forget() { this.last = undefined; this.pieces.clear(); this.texts.clear(); this.names = new WeakMap(); this.letters = 0; this.recipe = undefined; }
  /** With `add` false a stroke nobody has seen is 0: the one under the hand is another at every step, and would fill the list. */
  private name(s: Stroke, add = true) {
    let n = this.names.get(s);
    if (!n && (add || n === undefined)) {
      const text = JSON.stringify(s);
      n = this.texts.get(text) ?? 0;
      if (!n && add) { this.texts.set(text, (n = ++this.named)); this.letters += text.length; }
      this.names.set(s, n);
    }
    return n!;
  }
  /**
   * What is kept of this piece, begun where the newest stroke reaches it. `strokes`: those over it, without the broad ones.
   * With `ahead` nobody draws yet. All strokes in that revision are settled.
   */
  piece(r: Recipe, x: number, z: number, span: number, strokes: readonly Stroke[], ahead = false): Piece | undefined {
    this.last = undefined;
    const steps = (r.boundsMm[4] - r.boundsMm[1]) / STEP, depth = Math.log2(steps);
    if (!strokes.length || !Number.isInteger(depth) || strokes.length >= UNKNOWN) return;
    if (this.recipe !== r) {
      if (this.letters > LETTERS) this.forget();
      let land = this.lands.get(r.terrain);
      if (land === undefined) this.lands.set(r.terrain, land = JSON.stringify(r.terrain));
      const ground = land + JSON.stringify([r.seed, r.district, r.grid, r.boundsMm]);
      if (ground !== this.ground) this.pieces.clear();
      this.ground = ground;
      this.recipe = r;
      this.run++;
      this.broad = r.edits.filter((s) => s.profile?.pitchMm).map((s) => ({ box: strokeBox(s), s }));
    }
    const size = span * 1000, margin = size / 16;
    const lifts = this.broad.filter(({ box: b }) => b[0] <= x * 1000 + size + margin && b[3] >= x * 1000 - margin && b[2] <= z * 1000 + size + margin && b[5] >= z * 1000 - margin);
    // While a broad stroke is the newest here, its ground is worked out whole. What was kept stays for the Undo.
    if (!ahead && lifts.length && r.edits.at(-1)?.profile?.pitchMm && lifts.at(-1) === this.broad.at(-1)) return;
    const key = [x, z, span].join();
    let p = this.pieces.get(key);
    if (!p) {
      if (!ahead && strokes.at(-1) !== r.edits.at(-1)) return;
      if (ahead && this.available && this.kept+(GRID+200)*(19+4*depth+2*BAND)>this.available()) return;
      p = new Piece(x * 1000, z * 1000, span * 1000 / 32, depth);
      p.guess = ahead;
      // The longest unused goes first, but never one drawn on by the same stroke: one piece too many would cost all of them.
      // What is made ahead gets a third of the room at most, so ground somebody drew on always keeps the rest.
      const most = this.limit / 3;
      let room = Math.min(this.limit,this.available?.() ?? Infinity) - this.kept, guesses = p.bytes;
      if (this.available && ahead && room < p.bytes) return;
      if (ahead) for (const old of this.pieces.values()) if (old.guess) guesses += old.bytes;
      if (ahead && p.bytes > most) return;
      for (const [k, old] of this.pieces) {
        const over = ahead && guesses > most;
        if (room >= p.bytes && !over) break;
        if (!old.guess && (over || old.run === this.run)) continue;
        this.pieces.delete(k);
        room += old.bytes;
        if (old.guess) guesses -= old.bytes;
      }
      if (room < p.bytes) return;
    } else this.pieces.delete(key);
    this.pieces.set(key, p);
    p.run = this.run;
    p.guess &&= ahead;
    const of = strokes.map((s, i) => this.name(s, ahead || i < strokes.length - 1)), broad = lifts.map(({ s }) => this.name(s));
    if (broad.length !== p.broad.length || broad.some((n, i) => n !== p!.broad[i])) p.done.fill(UNKNOWN);
    p.broad = broad;
    let same = 0;
    while (same < of.length && same < p.of.length && of[same] && of[same] === p.of[same]) same++;
    if (same < p.of.length) for (let c = 0; c < p.done.length; c++) if (p.done[c]! > same) p.done[c] = UNKNOWN;
    p.of = of;
    p.roomy = this.kept < this.limit;
    if (this.available) p.roomFor = bytes => this.kept + bytes <= Math.min(this.limit,this.available!());
    return (this.last = p);
  }
}
