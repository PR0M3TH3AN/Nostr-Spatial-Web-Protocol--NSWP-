import type { Stroke } from "./recipe.js";
import { smoothReach } from "./smooth.js";

/**
 * Smooth under ground: in a cave, a tunnel, below an overhang. There the highest ground at a place is the hill above, and a
 * stroke made for open ground takes roof and floor for one surface. Here the floor is looked for in the hollow that is
 * touched, and the stroke is a ball (a smooth stroke without a profile) that stays clear of its walls, its roof and
 * whatever lies below. Walls and ceilings have to wait for a rule of their own.
 *
 * On the hill above a cave the stroke for open ground reaches down into it. Where there is one it is a ball as well, that
 * ends above the cave's ceiling.
 */
export type Ground = ((x: number, y: number, z: number) => number) & { top(x: number, z: number): number; column?(x: number, z: number): (y: number) => number };
export type Touched = "open" | "floor" | "other";

/** Two samples of the field on either side of a surface decide where it lies: this far from it nothing moves it. */
const CLEAR = 434, WALL = 250, STEP = 125;
/** The largest ball under ground, and the smallest that still smooths something. */
export const HOLLOW_MAX = 8000, HOLLOW_MIN = 500;
const around = Array.from({ length: 8 }, (_, i) => [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]][i] as [number, number]);

/** How far from the open sky a place counts as under ground, and what one can stand under although the sky is nearer. */
const DEEP = 2000, SHELTER = 1000, STAND = 1500;
/** One upright line of the ground, remembered for the quarter metre round it: every step of a stroke from above asks about the same ones. */
type Line = { top: number; at: (y: number) => number; ceilings?: Ceiling[] };
/** A ceiling under the ground: its height, the middle of the air below it, and whether it is only a lip, once that was asked. */
type Ceiling = { y: number; air: number; lip?: boolean };
const lines = new WeakMap<Ground, Map<string, Line>>();
function columnOf(g: Ground, a: number, c: number): Line {
  const x = Math.round(a / 250) * 250, z = Math.round(c / 250) * 250, key = x + "," + z;
  let known = lines.get(g);
  if (!known) lines.set(g, (known = new Map()));
  let line = known.get(key);
  if (!line) known.set(key, (line = { top: g.top(x, z), at: g.column?.(x, z) ?? ((y) => g(x, y, z)) }));
  return line;
}

/**
 * Air with ground above it: a lip on a cliff, or a cave? The nearest open sky decides. From there the cover is measured
 * straight inwards: a lip ends in rock right behind it, a cave's mouth and an overhang to stand under go on. For a stroke
 * from `above` a niche counts as a lip too, or a rough hillside would be smoothed with tiny brushes only.
 */
function lip(g: Ground, x: number, y: number, z: number, above = false): boolean {
  const walls = new Set<number>();
  const at = (a: number, h: number, c: number) => above ? columnOf(g, a, c).at(h) : g(a, h, c), top = (a: number, c: number) => above ? columnOf(g, a, c).top : g.top(a, c);
  for (const d of [250, 500, 750, 1000, 1500, 2000]) {
    let deep = 0;
    for (let i = 0; i < 8; i++) {
      if (walls.has(i)) continue;
      const [dx, dz] = around[i]!, a = x + dx * d, c = z + dz * d;
      if (at(a, y, c) <= 0) { walls.add(i); continue; }
      if (top(a, c) > y + 250) continue;
      let far = d;
      for (let back = 250; far < DEEP && at(x - dx * back, y, z - dz * back) > 0 && top(x - dx * back, z - dz * back) > y + 250; back += 250) far += 250;
      deep = Math.max(deep, far);
    }
    if (!deep) continue;
    if (above || deep < SHELTER || deep >= DEEP) return deep < (above ? DEEP : SHELTER);
    let high = 0;
    for (const way of [-250, 250]) for (let h = way; high < STAND && g(x, y + h, z) > 0; h += way) high += 250;
    return high < STAND;
  }
  return false;
}

/** What a point on the ground belongs to. Open ground has nothing above it but air, or a lip of its own. */
export function touched(g: Ground, x: number, y: number, z: number): Touched {
  const n = [g(x + 250, y, z) - g(x - 250, y, z), g(x, y + 250, z) - g(x, y - 250, z), g(x, y, z + 250) - g(x, y, z - 250)], long = Math.hypot(n[0]!, n[1]!, n[2]!);
  if (!long) return "open";
  for (const out of [400, 800]) {
    const at = [x + n[0]! / long * out, y + n[1]! / long * out, z + n[2]! / long * out] as const;
    if (g(...at) <= 0) continue;
    if (!(g.top(at[0], at[2]) > at[1] + 250)) return "open";
    if (lip(g, ...at)) return "open";
    return n[1]! / long >= 0.5 ? "floor" : "other";
  }
  return "open";
}

/** The floor of the same hollow near a height, or NaN: a wall stands there, or it falls away. */
export function floorNear(g: Ground, x: number, y: number, z: number, far: number): number {
  const rise = far + 250, drop = 1.5 * far + 250;
  let hi = y + STEP, lo: number;
  if (g(x, hi, z) <= 0) {
    do { lo = hi; hi += STEP; if (hi > y + rise + STEP) return NaN; } while (g(x, hi, z) <= 0);
  } else {
    lo = hi;
    do { hi = lo; lo -= STEP; if (lo < y - drop - STEP) return NaN; } while (g(x, lo, z) > 0);
  }
  while (hi - lo > 1) { const mid = Math.floor((hi + lo) / 2); if (g(x, mid, z) <= 0) lo = mid; else hi = mid; }
  return lo;
}
/** The heights `smoothTarget` asks for, from this hollow's floor. */
export const floorOf = (g: Ground, x: number, y: number, z: number) => (a: number, c: number) => floorNear(g, a, y, c, Math.hypot(a - x, c - z));

/** How large a ball round a point of the floor may be, up to `radius`. */
export function room(g: Ground, x: number, y: number, z: number, radius: number): number {
  let r = Math.min(radius, HOLLOW_MAX);
  // Walls: outwards, a little upwards, so that a rising floor isn't one.
  for (const [dx, dz] of around) {
    let air = g(x, y + 250, z) > 0;
    for (let d = 250; d - 250 < r; d += 250) {
      const solid = g(x + dx * d, y + 250 + d * 0.5, z + dz * d) <= 0;
      if (solid && air) { r = Math.min(r, d - 250 - WALL); break; }
      air ||= !solid;
    }
  }
  // The roof over it and what is hollow below it, column by column.
  for (let ring = 0; ring <= 3; ring++) for (const [dx, dz] of ring ? around : [[0, 0] as [number, number]]) {
    const far = r * ring / 3, a = x + dx * far, c = z + dz * far, floor = floorNear(g, a, y, c, far);
    if (!Number.isFinite(floor)) continue;
    for (let up = floor + 250; Math.hypot(far, up - y) < r + CLEAR; up += 250) if (g(a, up, c) <= 0) { r = Math.min(r, Math.hypot(far, up - 250 - y) - CLEAR); break; }
    for (let down = floor - 250; Math.hypot(far, down - y) < r + CLEAR; down -= 250) if (g(a, down, c) > 0) { r = Math.min(r, Math.hypot(far, down + 250 - y) - CLEAR); break; }
  }
  return Math.floor(r);
}

/** Only a stroke of the ball brush leaves air under ground: the terrain itself and the brushes of the surface have one height at a place. */
export const mayHollow = (s: Stroke) => !s.profile && (s.op === "dig" || s.op === "add");

/** The ceilings of a column, from above. */
function ceilingsAt(g: Ground, x: number, z: number, bottom: number): Ceiling[] {
  const line = columnOf(g, x, z), { top, at } = line;
  if (line.ceilings) return line.ceilings;
  const out: Ceiling[] = [];
  let y = top - 125, solid = true;
  if (Number.isFinite(y)) while (y > bottom) {
    // The field says how far the next surface is, never less than a cell's quarter.
    const f = at(y), next = y - Math.max(125, Math.floor(Math.abs(f) * 0.7));
    if (f > 0 && solid) {
      let hi = y + 125, lo = y;
      while (hi < top && at(hi) > 0) hi += 125;
      while (hi - lo > 1) { const mid = (hi + lo) >> 1; if (at(mid) > 0) lo = mid; else hi = mid; }
      let floor = y;
      while (lo - floor < 500 && at(floor - 50) > 0) floor -= 50;
      // Judged from the middle of a low gap, or a quarter of a metre below the ceiling.
      out.push({ y: hi, air: (lo + Math.max(floor, lo - 500)) >> 1 });
    }
    solid = f <= 0; y = next;
  }
  return (line.ceilings = out);
}
/**
 * From a point of open ground to the nearest ceiling of a cave below it, within a brush's `radius` sideways and `depth`
 * down; Infinity if there is none. `made` are the strokes that may have hollowed the ground.
 */
export function overCave(g: Ground, made: readonly Stroke[], x: number, y: number, z: number, radius: number, depth: number, bottom: number): number {
  // Half a metre apart, a metre for a large brush: a tunnel one can walk through shows on either.
  const grid = radius > 8000 ? 1000 : 500, wide = radius + CLEAR, columns = new Map<string, [number, number, number]>();
  for (const s of made) for (let i = 0; i < s.pointsMm.length; i++) {
    const [a, , c] = s.pointsMm[Math.max(0, i - 1)]!, [u, , w] = s.pointsMm[i]!, r = s.radiusMm + grid;
    const x0 = Math.max(x - wide, Math.min(a, u) - r), x1 = Math.min(x + wide, Math.max(a, u) + r), z0 = Math.max(z - wide, Math.min(c, w) - r), z1 = Math.min(z + wide, Math.max(c, w) + r);
    for (let i = Math.ceil(x0 / grid); i * grid <= x1; i++) for (let k = Math.ceil(z0 / grid); k * grid <= z1; k++) {
      const p = i * grid, q = k * grid, far = Math.hypot(p - x, q - z), t = Math.max(0, Math.min(1, ((p - a) * (u - a) + (q - c) * (w - c)) / ((u - a) ** 2 + (w - c) ** 2 || 1)));
      if (far <= wide && Math.hypot(p - a - t * (u - a), q - c - t * (w - c)) <= r) columns.set(p + "," + q, [far, p, q]);
    }
  }
  // From the middle outwards, and no farther than the nearest one found.
  let nearest = Infinity;
  for (const [far, p, q] of [...columns.values()].sort((a, b) => a[0] - b[0])) {
    const side = Math.max(0, far - grid * 0.7);
    if (side >= nearest) break;
    for (const h of ceilingsAt(g, p, q, bottom)) {
      const near = Math.hypot(side, y - h.y);
      if (h.y > y - depth && near < nearest && !(h.lip ??= lip(g, p, h.air, q, true))) nearest = near;
    }
  }
  return nearest;
}
/** The largest ball there that leaves the cave alone. */
export const clearOf = (nearest: number, radius: number) => Math.floor(Math.min(radius, nearest - CLEAR));
/** How far down a stroke of the surface's Smooth still moves something. */
export const reachDown = (radius: number) => smoothReach(radius) + CLEAR;
