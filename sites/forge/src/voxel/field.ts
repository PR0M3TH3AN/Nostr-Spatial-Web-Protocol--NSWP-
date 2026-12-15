/**
 * The Forge's terrain field: a signed Int16 millimetre value at every corner of a 250 mm grid (the owner's design, v0.2,
 * section 5). Below 0 is solid, above 0 is air, 0 is the surface. Kept sparse, by 32-cell chunks named "x,y,z" (floor
 * division, so negative chunks are named as they lie), each made from the recipe alone, on demand.
 *
 * A sample's value depends only on the recipe and where the sample is, never on which chunk asks or in what order:
 * that is what makes neighbouring chunks agree exactly at their borders, and the same recipe make the same terrain on
 * every device. Only + − × ÷, square roots and whole-number rounding are used (each exact or correctly rounded by
 * IEEE 754, so the same everywhere); never Math.sin, Math.exp or the like, whose last bits are each engine's own.
 *
 * No world, kit or DOM dependency: this file can move into the kit as it is.
 */
import type { Recipe, Stroke } from "./recipe.js";

/** The field's limits: a value saturates here (Int16). */
export const FIELD_MAX = 32767;
/** A stroke reaches every sample within this many millimetres beyond its brush, and no other. */
export const STROKE_MARGIN_MM = 1000;
/** Samples a chunk holds along each axis: its 33 corners and one more each side, for normals. */
export const HALO = 1;

export interface ChunkKey {
  cx: number;
  cy: number;
  cz: number;
}

export const keyOf = (c: ChunkKey): string => `${c.cx},${c.cy},${c.cz}`;
export const parseKey = (k: string): ChunkKey => {
  const [cx, cy, cz] = k.split(",").map(Number) as [number, number, number];
  return { cx, cy, cz };
};

/** Floor division of whole numbers, exact for any safe integers (negative ones too). */
export function idiv(n: number, d: number): number {
  let q = Math.floor(n / d);
  if (q * d > n) q--;
  else if ((q + 1) * d <= n) q++;
  return q;
}

const clamp16 = (v: number): number => (v > FIELD_MAX ? FIELD_MAX : v < -FIELD_MAX ? -FIELD_MAX : v);

/** A 32-bit hash of (seed, i, j, octave): the noise's lattice values. */
function lattice(seed: number, i: number, j: number, octave: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i, 0xc2b2ae35) ^ Math.imul(j, 0x27d4eb2f) ^ Math.imul(octave + 1, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** One octave of value noise at (x, z) mm, lattice spacing `l` mm: 0 to 65535, smooth between lattice points. */
function valueNoise(seed: number, x: number, z: number, l: number, octave: number): number {
  const i = idiv(x, l);
  const j = idiv(z, l);
  const tx = x - i * l;
  const tz = z - j * l;
  // A whole-number smoothstep: 0 to l.
  const sx = idiv(tx * tx * (3 * l - 2 * tx), l * l);
  const sz = idiv(tz * tz * (3 * l - 2 * tz), l * l);
  const v = (a: number, b: number) => lattice(seed, a, b, octave) >>> 16;
  const top = v(i, j) + idiv((v(i + 1, j) - v(i, j)) * sx, l);
  const bottom = v(i, j + 1) + idiv((v(i + 1, j + 1) - v(i, j + 1)) * sx, l);
  return top + idiv((bottom - top) * sz, l);
}

/** The rolling hills' height at (x, z) mm: two octaves of noise over the base. */
export function hillsHeight(r: Recipe, x: number, z: number): number {
  const { baseMm, heightMm } = r.terrain;
  const broad = valueNoise(r.seed, x, z, 16000, 0);
  const fine = valueNoise(r.seed, x, z, 5000, 1);
  return baseMm + idiv(broad * heightMm, 65535) + idiv(fine * idiv(heightMm, 4), 65535) - idiv(heightMm * 5, 8);
}

/** A stroke's box (min and max corners, mm), its brush and margin included: it reaches samples inside, and no others. */
export function strokeBox(s: Stroke): [number, number, number, number, number, number] {
  const reach = s.radiusMm + STROKE_MARGIN_MM;
  const box: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of s.pointsMm) {
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k]!, p[k]! - reach);
      box[k + 3] = Math.max(box[k + 3]!, p[k]! + reach);
    }
  }
  return box;
}

/** How far (mm, rounded to whole) a point is from a stroke's surface: below 0 inside its brush. */
export function strokeDistance(s: Stroke, x: number, y: number, z: number): number {
  const pts = s.pointsMm;
  let best = Infinity;
  if (pts.length === 1) {
    const [ax, ay, az] = pts[0]!;
    best = (x - ax) * (x - ax) + (y - ay) * (y - ay) + (z - az) * (z - az);
  }
  for (let n = 0; n + 1 < pts.length; n++) {
    const [ax, ay, az] = pts[n]!;
    const [bx, by, bz] = pts[n + 1]!;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const px = x - ax, py = y - ay, pz = z - az;
    const len2 = ux * ux + uy * uy + uz * uz;
    let t = (px * ux + py * uy + pz * uz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.round(Math.sqrt(best)) - s.radiusMm;
}

/** One chunk's samples, its halo included: (n + 1 + 2·HALO)³ Int16 values, x fastest, then y, then z. */
export interface ChunkField {
  key: string;
  /** Samples along each axis. */
  size: number;
  /** The global sample index of this array's first sample along each axis (the halo's). */
  origin: [number, number, number];
  values: Int16Array;
  /** Whether any sample is solid and any is air: whether there is a surface to mesh. */
  crosses: boolean;
}

/** The samples a chunk spans, as global indices: [lo, hi] along each axis, halo included. */
export function chunkSpan(r: Recipe, c: ChunkKey): { origin: [number, number, number]; size: number } {
  const n = r.grid.chunkCells;
  return { origin: [c.cx * n - HALO, c.cy * n - HALO, c.cz * n - HALO], size: n + 1 + 2 * HALO };
}

/** Whether a stroke's box meets a chunk's samples (halo included): the chunks a stroke changes, and must re-mesh. */
export function strokeTouches(r: Recipe, s: Stroke, c: ChunkKey): boolean {
  const { origin, size } = chunkSpan(r, c);
  const cell = r.grid.cellMm;
  const b = strokeBox(s);
  for (let k = 0; k < 3; k++) if (origin[k]! * cell > b[k + 3]! || (origin[k]! + size - 1) * cell < b[k]!) return false;
  return true;
}

/** Every chunk inside the recipe's bounds whose samples a stroke reaches. */
export function chunksTouched(r: Recipe, s: Stroke): ChunkKey[] {
  const span = r.grid.chunkCells * r.grid.cellMm;
  const b = strokeBox(s);
  const out: ChunkKey[] = [];
  // The last sample at (chunk + 1) * span + halo is inclusive, even at a negative border.
  const halo = HALO * r.grid.cellMm;
  const lo = (k: number) => Math.max(idiv(r.boundsMm[k]!, span), idiv(b[k]! - halo - 1, span));
  const hi = (k: number) => Math.min(idiv(r.boundsMm[k + 3]!, span) - 1, idiv(b[k + 3]! + halo, span));
  for (let cz = lo(2); cz <= hi(2); cz++) for (let cy = lo(1); cy <= hi(1); cy++) for (let cx = lo(0); cx <= hi(0); cx++) {
    out.push({ cx, cy, cz });
  }
  return out;
}

function heightTile(r: Recipe, origin: number[], size: number): Int32Array {
  const heights = new Int32Array(size * size);
  const cell = r.grid.cellMm;
  for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) {
    heights[i + k * size] = hillsHeight(r, (origin[0]! + i) * cell, (origin[2]! + k) * cell);
  }
  return heights;
}

/** Only the immutable hills are shared across revisions. One bounded cache per worker. */
export class HillCache {
  private readonly tiles = new Map<string, Int32Array>();
  private base = "";
  hits = 0;
  get(r: Recipe, origin: number[], size: number): Int32Array {
    const base = [r.seed, r.terrain.preset, r.terrain.baseMm, r.terrain.heightMm, r.grid.cellMm, size].join("/");
    if (base !== this.base) {
      this.tiles.clear();
      this.base = base;
    }
    const key = origin[0] + "," + origin[2];
    const existing = this.tiles.get(key);
    if (existing) {
      this.hits++;
      this.tiles.delete(key);
      this.tiles.set(key, existing);
      return existing;
    }
    const heights = heightTile(r, origin, size);
    // 64 default tiles are ~306 KiB. Bound custom grids to the same order of memory.
    const limit = Math.min(64, Math.floor(320 * 1024 / heights.byteLength));
    if (this.tiles.size >= limit) this.tiles.delete(this.tiles.keys().next().value!);
    this.tiles.set(key, heights);
    return heights;
  }
}

/** One chunk's field, from the recipe alone: the hills, then every stroke that reaches it, in the recipe's order. */
export function chunkField(r: Recipe, c: ChunkKey, cache?: HillCache): ChunkField {
  const { origin, size } = chunkSpan(r, c);
  const cell = r.grid.cellMm;
  const values = new Int16Array(size * size * size);
  const heights = cache ? cache.get(r, origin, size) : heightTile(r, origin, size);
  for (let k = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) values[i + size * (j + size * k)] = clamp16((origin[1] + j) * cell - heights[i + k * size]!);
  // The strokes that reach it, each only where its box reaches.
  for (const s of r.edits) {
    if (!strokeTouches(r, s, c)) continue;
    const b = strokeBox(s);
    const range = (axis: number) => [Math.max(0, Math.ceil(b[axis]! / cell) - origin[axis]!), Math.min(size - 1, Math.floor(b[axis + 3]! / cell) - origin[axis]!)] as const;
    const [i0, i1] = range(0), [j0, j1] = range(1), [k0, k1] = range(2);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = i + size * (j + size * k);
      const d = strokeDistance(s, (origin[0] + i) * cell, (origin[1] + j) * cell, (origin[2] + k) * cell);
      const f = values[at]!;
      values[at] = clamp16(s.op === "add" ? Math.min(f, d) : Math.max(f, -d));
    }
  }
  // A surface only where the chunk's own corners (not its halo) hold both solid and air.
  let solid = false, air = false;
  const n = r.grid.chunkCells;
  for (let k = HALO; k <= HALO + n && !(solid && air); k++) for (let j = HALO; j <= HALO + n; j++) for (let i = HALO; i <= HALO + n; i++) {
    if (values[i + size * (j + size * k)]! < 0) solid = true;
    else air = true;
  }
  return { key: keyOf(c), size, origin, values, crosses: solid && air };
}

/**
 * The chunks that may hold a surface: in each column, those the hills' heights (and a margin) reach, and every chunk a
 * stroke touches. Only these are made; the rest of the patch is solid rock or open air and costs nothing.
 */
export function candidateChunks(r: Recipe): ChunkKey[] {
  const n = r.grid.chunkCells;
  const cell = r.grid.cellMm;
  const span = n * cell;
  const [x0, y0, z0, x1, y1, z1] = r.boundsMm.map((v) => idiv(v, span)) as [number, number, number, number, number, number];
  const keys = new Map<string, ChunkKey>();
  for (let cz = z0; cz < z1; cz++) for (let cx = x0; cx < x1; cx++) {
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k <= n; k += 4) for (let i = 0; i <= n; i += 4) {
      const h = hillsHeight(r, (cx * n + i) * cell, (cz * n + k) * cell);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    // Sampled every fourth corner: a margin of a metre either side covers what lies between.
    for (let cy = Math.max(y0, idiv(lo - 1000, span)); cy <= Math.min(y1 - 1, idiv(hi + 1000, span)); cy++) keys.set(keyOf({ cx, cy, cz }), { cx, cy, cz });
  }
  for (const s of r.edits) for (const c of chunksTouched(r, s)) keys.set(keyOf(c), c);
  return [...keys.values()].sort((a, b) => a.cz - b.cz || a.cy - b.cy || a.cx - b.cx);
}

/** The value at a point (mm), read from the recipe directly: whether the visitor's head is in rock, say. */
export function fieldAt(r: Recipe, x: number, y: number, z: number): number {
  let f = clamp16(y - hillsHeight(r, x, z));
  for (const s of r.edits) {
    const b = strokeBox(s);
    if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
    const d = strokeDistance(s, x, y, z);
    f = clamp16(s.op === "add" ? Math.min(f, d) : Math.max(f, -d));
  }
  return f;
}

/**
 * Hot point queries on a fixed revision. Bucket by ground column, preserving the order of operations.
 * A long sweep could span thousands of columns in a custom grid. Bound the index and fall back to
 * scanning precomputed boxes in that case. Include points outside the patch (aim and eye clearance).
 */
type Sample = (x: number, y: number, z: number) => number;

export function fieldReader(r: Recipe, base?: Sample): Sample {
  const span = r.grid.chunkCells * r.grid.cellMm;
  const entries = r.edits.map(s => ({ s, b: strokeBox(s) }));
  const columns = new Map<number, typeof entries>();
  // Bounds are ±1,000,000 mm, minimum span 200 mm plus the outer brush margin.
  const key = (cx: number, cz: number) => cx * 16384 + cz;
  let budget = 16384;
  for (const entry of entries) {
    const { b } = entry;
    const x0 = idiv(b[0], span), x1 = idiv(b[3], span);
    const z0 = idiv(b[2], span), z1 = idiv(b[5], span);
    budget -= (x1 - x0 + 1) * (z1 - z0 + 1);
    if (budget < 0) {
      columns.clear();
      break;
    }
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = key(cx, cz);
      const bucket = columns.get(k);
      if (bucket) bucket.push(entry);
      else columns.set(k, [entry]);
    }
  }
  return (x, y, z) => {
    let f = base ? base(x, y, z) : clamp16(y - hillsHeight(r, x, z));
    const nearby = budget < 0 ? entries : columns.get(key(idiv(x, span), idiv(z, span)));
    if (nearby) for (const { s, b } of nearby) {
      if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
      const d = strokeDistance(s, x, y, z);
      f = clamp16(s.op === "add" ? Math.min(f, d) : Math.max(f, -d));
    }
    return f;
  };
}
