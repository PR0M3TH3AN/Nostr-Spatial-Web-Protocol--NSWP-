/**
 * Wood that holds together. Thinning straightens each limb on its own, so what grew on its curve was left in the air beside it: branches with an open,
 * blunt end and twigs with nothing under them. Here every foot is put back on what carries it. Works on the finished arrays; the growing order has a carrier
 * before what it carries.
 */
type List = ArrayLike<number> & { [i: number]: number };
/** One piece of wood: rings from foot to tip, each with its vertices around. */
export type Tube = { start: number; end: number; rings: number[][] };
type Axis = { at: number[][]; radius: number[] };

/** Splits the wood, up to `end`, into its pieces. A piece that is no plain grid any more has no rings. */
export function tubesOf(index: ArrayLike<number>, end: number): Tube[] {
  const list: Tube[] = [];
  let start = 0, highest = -1;
  for (let t = 0; t <= end; t += 3) {
    if (t === end || (index[t] > highest && index[t + 1] > highest && index[t + 2] > highest)) {
      if (t > start) list.push({ start, end: t, rings: ringsOf(index, start, t) });
      start = t;
      if (t === end) break;
    }
    highest = Math.max(highest, index[t], index[t + 1], index[t + 2]);
  }
  return list;
}
/** Squares go around ring by ring as a, b, c, a, c, d: a and b on the lower ring, d and c above them. */
function ringsOf(index: ArrayLike<number>, start: number, end: number): number[][] {
  let around = 1;
  while (start + around * 6 + 5 < end && index[start + around * 6] === index[start + around * 6 - 5]) around++;
  const rings: number[][] = [];
  let t = start;
  for (; t + around * 6 <= end; t += around * 6) {
    const low = [index[t]], high = [index[t + 5]];
    for (let q = t; q < t + around * 6; q += 6) {
      if (index[q] !== index[q + 3] || index[q + 2] !== index[q + 4] || index[q] !== low.at(-1) || index[q + 5] !== high.at(-1)) return rings.length && q === t ? rings : [];
      low.push(index[q + 1]); high.push(index[q + 2]);
    }
    if (!rings.length) rings.push(low); else if (rings.at(-1)!.some((v, i) => v !== low[i])) return rings;
    rings.push(high);
  }
  return rings;
}
function axisOf(p: ArrayLike<number>, rings: number[][]): Axis {
  const at = rings.map((r) => [0, 1, 2].map((k) => { let n = 0; for (let i = 0; i < r.length - 1; i++) n += p[r[i] * 3 + k]; return n / (r.length - 1); }));
  return { at, radius: rings.map((r, j) => { let n = 0; for (let i = 0; i < r.length - 1; i++) n += Math.hypot(...at[j].map((c, k) => p[r[i] * 3 + k] - c)); return n / (r.length - 1); }) };
}
/** The way from a point to the nearest place in this wood: how far the bark is, and the step that gets it just inside. */
export function toWood(point: number[], wood: Axis[]): { gap: number; step: number[] } {
  let gap = Infinity, step = [0, 0, 0];
  for (const { at, radius } of wood) for (let j = 1; j < at.length; j++) {
    const a = at[j - 1], b = at[j], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [point[0] - a[0], point[1] - a[1], point[2] - a[2]];
    const s = Math.max(0, Math.min(1, (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1)));
    const off = [d[0] * s - w[0], d[1] * s - w[1], d[2] * s - w[2]], far = Math.hypot(...off), r = radius[j - 1] + (radius[j] - radius[j - 1]) * s;
    if (far - r < gap) { gap = far - r; const inside = far > 1e-6 ? Math.max(0, far - r * .5) / far : 0; step = off.map((v) => v * inside); }
  }
  return { gap, step };
}
const shift = (p: List, i: number, step: number[], share = 1) => { for (let k = 0; k < 3; k++) p[i * 3 + k] += step[k] * share; };

/**
 * Sets each piece's foot on the wood grown before it. Its tip stays, and the rings between go along by their share. A root that stands in the ground by itself,
 * as a banyan's do, hangs from above: there the upper end is the one to join. Gives the axes, for the leaves.
 */
export function joinWood(p: List, tubes: Tube[]): Axis[] {
  const wood: Axis[] = [];
  let ground = 0;
  for (const { rings } of tubes) {
    if (rings.length < 2) continue;
    const own = axisOf(p, rings), last = rings.length - 1;
    if (!wood.length) ground = own.at[0][1] + .05 * (own.at[last][1] - own.at[0][1]);
    else {
      const stands = own.at[0][1] < ground && own.at[last][1] > ground && toWood(own.at[0], wood).gap > 0, { gap, step } = toWood(own.at[stands ? last : 0], wood);
      if (gap > 0) rings.forEach((ring, j) => { for (const i of new Set(ring)) shift(p, i, step, stands ? j / last : 1 - j / last); });
    }
    wood.push(axisOf(p, rings));
  }
  return wood;
}
/** Each leaf piece is a set of corners whose foot is the row nearest the wood. */
export function footOf(p: ArrayLike<number>, uv: ArrayLike<number>, corners: Iterable<number>): number[] {
  const list = [...corners], low = Math.max(...list.map((i) => uv[i * 2 + 1])), row = list.filter((i) => low - uv[i * 2 + 1] < 1e-4);
  return [0, 1, 2].map((k) => row.reduce((n, i) => n + p[i * 3 + k], 0) / row.length);
}
export function joinLeaves(p: List, uv: ArrayLike<number>, pieces: Iterable<number>[], wood: Axis[]) {
  if (wood.length) for (const corners of pieces) {
    const { gap, step } = toWood(footOf(p, uv, corners), wood);
    if (gap > 0) for (const i of new Set(corners)) shift(p, i, step);
  }
}

/** The corners of a simpler piece with the same bends: so many rows, and so many sides. One side is a flat strip, upright where the branch lies.
 * `low` over 1 keeps more of the rows near the foot, for a trunk's flare. */
export function simplerTube(p: ArrayLike<number>, { rings }: Tube, rows: number, sides: number, low = 1): number[] {
  const h = Math.min(rows, rings.length - 1), around = rings[0].length - 1, out: number[] = [];
  const picked = Array.from({ length: h + 1 }, (_, j) => rings[Math.round((j / h) ** low * (rings.length - 1))]);
  let columns = Array.from({ length: Math.min(sides, around) + 1 }, (_, i) => Math.round(i * around / Math.min(sides, around)));
  if (sides === 1) {
    const ring = picked[0], up = ring.slice(0, around).map((i) => p[i * 3 + 1]);
    columns = [up.indexOf(Math.min(...up)), up.indexOf(Math.max(...up))];
    if (columns[0] === columns[1]) columns = [0, around >> 1];
  }
  for (let j = 1; j <= h; j++) for (let c = 1; c < columns.length; c++) {
    const a = picked[j - 1][columns[c - 1]], b = picked[j - 1][columns[c]], d = picked[j][columns[c - 1]], e = picked[j][columns[c]];
    out.push(a, b, e, a, e, d);
  }
  return out;
}
export const treeAxes = (p: ArrayLike<number>, tubes: Tube[]) => tubes.filter((t) => t.rings.length > 1).map((t) => axisOf(p, t.rings));
