/**
 * Smooth under ground: in a cave, a tunnel, below an overhang. There the highest ground at a place is the hill above, and a
 * stroke made for open ground takes roof and floor for one surface. Here the floor is looked for in the hollow that is
 * touched, and the stroke is a ball (a smooth stroke without a profile) that stays clear of its walls, its roof and
 * whatever lies below. Walls and ceilings have to wait for a rule of their own.
 */
export type Ground = ((x: number, y: number, z: number) => number) & { top(x: number, z: number): number };
export type Touched = "open" | "floor" | "other";

/** Two samples of the field on either side of a surface decide where it lies: this far from it nothing moves it. */
const CLEAR = 434, WALL = 250, STEP = 125;
/** The largest ball under ground, and the smallest that still smooths something. */
export const HOLLOW_MAX = 8000, HOLLOW_MIN = 500;
const around = Array.from({ length: 8 }, (_, i) => [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]][i] as [number, number]);

/** How far from the open sky a place counts as under ground, and what one can stand under although the sky is nearer. */
const DEEP = 2000, SHELTER = 1000, STAND = 1500;
/**
 * Air with ground above it: a lip on a cliff, or a cave? The nearest open sky decides. From there the cover is measured
 * straight inwards: a lip ends in rock right behind it, a cave's mouth and an overhang to stand under go on.
 */
function lip(g: Ground, x: number, y: number, z: number): boolean {
  const walls = new Set<number>();
  for (const d of [250, 500, 750, 1000, 1500, 2000]) {
    let deep = 0;
    for (let i = 0; i < 8; i++) {
      if (walls.has(i)) continue;
      const [dx, dz] = around[i]!, a = x + dx * d, c = z + dz * d;
      if (g(a, y, c) <= 0) { walls.add(i); continue; }
      if (g.top(a, c) > y + 250) continue;
      let far = d;
      for (let back = 250; far < DEEP && g(x - dx * back, y, z - dz * back) > 0 && g.top(x - dx * back, z - dz * back) > y + 250; back += 250) far += 250;
      deep = Math.max(deep, far);
    }
    if (!deep) continue;
    if (deep < SHELTER || deep >= DEEP) return deep < SHELTER;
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
