import { strokeBox } from "./field.js";
import type { Recipe } from "./recipe.js";
import type { Studio } from "./studio.js";

/**
 * The exact ground under a large map's shore: its highest surface every metre, in columns of eight by eight metres.
 * The drawn ground gets coarser far away and would let the shore change as one walks. The worker reads whole maps and
 * strokes, and the page only what nobody asked for beforehand. Both come here, so both know the same shore.
 */
export interface ShoreGround {
  /** x + n * z, both counted from the map's corner. */
  columns: Int32Array;
  /** 64 heights in millimetres for each column. -Infinity where there is no ground. */
  tops: Float32Array;
  /** Columns that somebody dug or built in freely: there may be water under a roof of rock. */
  hollow: Uint8Array;
}
export const COLUMN = 8000, SAMPLES = 8;
const step = COLUMN / SAMPLES;

export function shoreGround(r: Recipe, top: (x: number, z: number) => number, columns: ArrayLike<number>): ShoreGround {
  const half = r.boundsMm[3], n = (half * 2) / COLUMN, solid = r.studio?.motion?.ground !== false;
  const out = { columns: Int32Array.from(columns), tops: new Float32Array(columns.length * SAMPLES ** 2).fill(-Infinity), hollow: new Uint8Array(columns.length) };
  if (!solid) return out;
  const free = r.edits.filter((s) => !s.profile).map(strokeBox);
  for (let c = 0, at = 0; c < columns.length; c++) {
    const x = (columns[c]! % n) * COLUMN - half, z = Math.floor(columns[c]! / n) * COLUMN - half;
    out.hollow[c] = Number(free.some((b) => b[0] <= x + COLUMN && b[3] >= x && b[2] <= z + COLUMN && b[5] >= z));
    for (let j = 0; j < SAMPLES; j++)
      for (let i = 0; i < SAMPLES; i++, at++) {
        const y = top(x + step / 2 + i * step, z + step / 2 + j * step);
        if (Number.isFinite(y)) out.tops[at] = y;
      }
  }
  return out;
}

/** Where water may stand: everywhere with a sea, else around the ponds and rivers. What this misses, the page reads itself. */
export function shoreColumns(s: Studio | undefined, half: number, wanted: (column: number) => boolean = () => true): number[] {
  const n = (half * 2) / COLUMN, found = new Set<number>(), cell = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v + half) / COLUMN)));
  if (s?.sea !== undefined) for (let c = 0; c < n * n; c++) found.add(c);
  else for (const m of s?.marks ?? []) {
    if ((m.kind !== "pond" && m.kind !== "river") || m.falls?.layer) continue;
    const reach = m.radius * 2 + 4000;
    m.points.forEach(([x, z], k) => {
      const [u, v] = m.points[k - 1] ?? [x, z];
      for (let j = cell(Math.min(z, v) - reach); j <= cell(Math.max(z, v) + reach); j++)
        for (let i = cell(Math.min(x, u) - reach); i <= cell(Math.max(x, u) + reach); i++) found.add(i + n * j);
    });
  }
  return [...found].filter(wanted);
}
/** The columns of these chunks, whatever their height. */
export function chunkColumns(keys: readonly string[], half: number): Set<number> {
  const n = (half * 2) / COLUMN, out = new Set<number>();
  for (const key of keys) {
    const [x, , z] = key.split(",").map(Number), i = x! + n / 2, j = z! + n / 2;
    if (i >= 0 && j >= 0 && i < n && j < n) out.add(i + n * j);
  }
  return out;
}
/** The columns under these rectangles of the map: west, north, east, south. */
export function boxColumns(boxes: readonly (readonly number[])[], half: number): Set<number> {
  const n = (half * 2) / COLUMN, out = new Set<number>(), cell = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v + half) / COLUMN)));
  for (const [w, north, e, south] of boxes)
    for (let j = cell(north!); j <= cell(south!); j++) for (let i = cell(w!); i <= cell(e!); i++) out.add(i + n * j);
  return out;
}
