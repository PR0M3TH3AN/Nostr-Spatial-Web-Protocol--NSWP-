// What the older strokes made of each column of a surface piece, so that a small stroke on top is worked out alone.
// The search for a height halves the same range every time, so it asks at the same heights again and again. Kept for a
// column: what the older strokes left at the heights asked for, and at a few or all heights close to the ground. The
// stroke under the hand, water and floors are never in it. The heights stay the same to the last bit, which test/kept-heights.test.ts holds.
import type { Recipe, Stroke } from "./recipe.js";

/** Steps between two heights of the search, in mm, and how many of them are kept around the ground: at first, and for a column asked for again. */
export const STEP = 250, BAND = 16, FEW = 4;
/** Every sixteenth step round the ground, four metres apart: where ground crosses a round height, the search goes there by other ones. */
export const COARSE = 16, FAR = 9;
/** Nothing known of this column. */
export const UNKNOWN = 65535;
const LIMIT = 6 * 1024 * 1024, LETTERS = 4_000_000, SIDE = 35, GRID = SIDE * SIDE;

export class Piece {
  /** The strokes over this piece in their order, as numbers. A column has the first `done` of them. */
  of: number[] = [];
  run = 0;
  private others = new Map<number, number>();
  private size = 0;
  done!: Uint16Array; base!: Int32Array; low!: Int32Array; high!: Int32Array;
  /** For each step of the search: at which height it asked, and the answer. */
  at!: Int16Array; found!: Int16Array;
  /** The first height of the band, how many it has, and its answers. */
  from!: Int16Array; wide!: Uint8Array; band!: Int16Array;
  /** The first coarse height, in fours of metres, and the answers. */
  farFrom!: Int16Array; far!: Int16Array;
  constructor(private readonly x: number, private readonly z: number, private readonly gap: number, readonly depth: number) { this.grow(GRID + 200); }
  get bytes() { return this.size * (19 + 4 * this.depth + 2 * BAND + 2 * FAR); }
  private grow(size: number) {
    const more = <T extends Uint8Array | Uint16Array | Int16Array | Int32Array>(next: T, old?: T) => { if (old) next.set(old as never); return next; }, old = this.size;
    this.done = more(new Uint16Array(size), this.done).fill(UNKNOWN, old);
    this.base = more(new Int32Array(size), this.base);
    this.low = more(new Int32Array(size), this.low);
    this.high = more(new Int32Array(size), this.high);
    this.at = more(new Int16Array(size * this.depth), this.at);
    this.found = more(new Int16Array(size * this.depth), this.found);
    this.wide = more(new Uint8Array(size), this.wide);
    this.from = more(new Int16Array(size), this.from);
    this.band = more(new Int16Array(size * BAND), this.band);
    this.farFrom = more(new Int16Array(size), this.farFrom);
    this.far = more(new Int16Array(size * FAR), this.far);
    this.size = size;
  }
  /** Where a column stands in the lists: the piece's own points and one around them by place, the few others of a seam as they come. */
  column(u: number, v: number) {
    const i = (u - this.x) / this.gap + 1, j = (v - this.z) / this.gap + 1;
    if (Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < SIDE && j < SIDE) return j * SIDE + i;
    const key = (u + 1048576) * 2097152 + v + 1048576;
    let c = this.others.get(key);
    if (c === undefined) {
      this.others.set(key, c = GRID + this.others.size);
      if (c >= this.size) this.grow(this.size + 400);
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
  private run = 0;
  /** Columns answered from what was kept, and those worked out whole. */
  hits = 0; misses = 0;
  constructor(private readonly limit = LIMIT) {}
  get kept() { let n = 0; for (const p of this.pieces.values()) n += p.bytes; return n; }
  forget() { this.pieces.clear(); this.texts.clear(); this.names = new WeakMap(); this.letters = 0; this.recipe = undefined; }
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
  /** What is kept of this piece, begun where the newest stroke reaches it. `strokes`: those over it, without the broad ones. */
  piece(r: Recipe, x: number, z: number, span: number, strokes: readonly Stroke[]): Piece | undefined {
    const steps = (r.boundsMm[4] - r.boundsMm[1]) / STEP, depth = Math.log2(steps);
    if (!strokes.length || !Number.isInteger(depth) || strokes.length >= UNKNOWN) return;
    if (this.recipe !== r) {
      if (this.letters > LETTERS) this.forget();
      // A broad stroke moves the ground and every older stroke with it.
      let land = this.lands.get(r.terrain);
      if (land === undefined) this.lands.set(r.terrain, land = JSON.stringify(r.terrain));
      const ground = land + JSON.stringify([r.seed, r.district, r.grid, r.boundsMm, r.edits.filter((s) => s.profile?.pitchMm).map((s) => this.name(s))]);
      if (ground !== this.ground) this.pieces.clear();
      this.ground = ground;
      this.recipe = r;
      this.run++;
    }
    const key = [x, z, span].join();
    let p = this.pieces.get(key);
    if (!p) {
      if (strokes.at(-1) !== r.edits.at(-1)) return;
      p = new Piece(x * 1000, z * 1000, span * 1000 / 32, depth);
      // The longest unused goes first, but never one of the same stroke: one piece too many would cost all of them.
      let room = this.limit - this.kept;
      for (const [k, old] of this.pieces) {
        if (room >= p.bytes || old.run === this.run) break;
        this.pieces.delete(k);
        room += old.bytes;
      }
      if (room < p.bytes) return;
    } else this.pieces.delete(key);
    this.pieces.set(key, p);
    p.run = this.run;
    const of = strokes.map((s, i) => this.name(s, i < strokes.length - 1));
    let same = 0;
    while (same < of.length && same < p.of.length && of[same] && of[same] === p.of[same]) same++;
    if (same < p.of.length) for (let c = 0; c < p.done.length; c++) if (p.done[c]! > same) p.done[c] = UNKNOWN;
    p.of = of;
    return p;
  }
}
