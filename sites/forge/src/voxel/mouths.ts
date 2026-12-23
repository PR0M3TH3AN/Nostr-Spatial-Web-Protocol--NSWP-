/**
 * River mouths. A river widens where it meets a lake or the sea, and where it leaves a lake, and the shore bends into its
 * bank. Nothing of this is saved: it follows from the marks each time, so moving a lake moves the mouth. The water's
 * surface, the bed below it and its banks all measure from a river's line, and all of them ask here how far off it they are.
 */
import { inPond, pondBounds } from "./pond.js";
import type { Mark } from "./studio.js";

/** One mouth: where along the river it is widest, over what length it opens (mm), by how much more than its width, and
 * from where on the river lies in the sea. */
export type Flare = { at: number; reach: number; more: number; coast?: number };

export const lengths = (points: Mark["points"]) => {
  const all = [0];
  for (let i = 1; i < points.length; i++) all.push(all[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return all;
};

/** Whether a point lies over this lake. */
export function overPool(pool: Mark, [x, z]: readonly number[]) {
  const p = pool.points;
  if (pool.enclosed && inPond(p, x, z)) return true;
  for (let k = p.length > 1 ? 1 : 0; k < p.length; k++) {
    const [a, b] = p[Math.max(0, k - 1)], [u, v] = p[k], dx = u - a, dz = v - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 <= pool.radius ** 2) return true;
  }
  return false;
}

/** Where a river's line crosses from land to water, in mm along it, looked for from one end. */
function crossing(m: Mark, along: number[], wet: (p: readonly number[]) => boolean, fromStart: boolean) {
  const n = m.points.length, end = fromStart ? 0 : n - 1;
  if (!wet(m.points[end])) return undefined;
  for (let i = end; fromStart ? i < n - 1 : i > 0; i += fromStart ? 1 : -1) {
    const j = fromStart ? i + 1 : i - 1;
    if (wet(m.points[j])) continue;
    // Halve the way to the shore: eight times is a few centimetres on a painted river.
    let a = 0, b = 1;
    for (let k = 0; k < 8; k++) {
      const t = (a + b) / 2, p = m.points[i].map((v, q) => v + (m.points[j][q] - v) * t);
      if (wet(p)) a = t; else b = t;
    }
    return along[i] + (along[j] - along[i]) * b;
  }
  return undefined;
}

/** The mouths of a river among these lakes and this sea, or none. `steep` tells a waterfall, which keeps its width. */
export function flares(m: Mark, pools: Mark[], sea: number | undefined, steep: (fall: number, run: number) => boolean): Flare[] | undefined {
  if (m.kind !== "river" || !m.joins || m.points.length < 2) return undefined;
  const along = lengths(m.points), total = along.at(-1)!, found: Flare[] = [];
  // `shore` is the radius of the lake's round end. Its shore curves away from the river's line, so the river has to keep
  // opening a little way in to meet it: otherwise a pocket is left on both sides.
  const add = (shoreAt: number | undefined, inward: number, widths: number, more: number, shore = Infinity) => {
    if (shoreAt === undefined || more < .1) return;
    const half = Math.min(.95 * shore, m.radius * (1 + more)), reach = Math.min(widths * 2 * m.radius, total);
    const at = shoreAt + inward * (Number.isFinite(shore) ? shore - Math.sqrt(shore * shore - half * half) : 0);
    // A fall on the way to the shore keeps its width. What the bed does under the lake or the sea is no matter.
    const [from, to] = inward > 0 ? [shoreAt - reach, shoreAt] : [shoreAt, shoreAt + reach];
    for (let i = 1; i < m.points.length; i++) {
      if (along[i - 1] < to && along[i] > from && steep(m.points[i - 1][2] - m.points[i][2], along[i] - along[i - 1])) return;
    }
    found.push({ at, reach, more, ...(shore === Infinity ? { coast: shoreAt } : {}) });
  };
  // Never wider than most of the lake it opens into.
  const room = (pool: Mark) => {
    const [x, z, u, v] = pool.enclosed ? pondBounds(pool.points) : [0, 0, 0, 0];
    return (pool.radius + Math.min(u - x, v - z) / 2) * .8 / m.radius - 1;
  };
  for (const fromStart of [true, false]) {
    const pool = pools.filter((p) => overPool(p, m.points.at(fromStart ? 0 : -1)!)).at(-1);
    if (pool) add(crossing(m, along, (p) => overPool(pool, p), fromStart), fromStart ? -1 : 1, 3, Math.min(fromStart ? 1.4 : 1.7, room(pool)), pool.radius);
    else if (!fromStart && sea !== undefined) add(crossing(m, along, (p) => p[2] <= sea, false), 1, 3.5, 2);
  }
  return found.length ? found : undefined;
}

/** How a widened river is measured: undefined for every other mark, which costs nothing. */
export function widening(m: Mark) {
  const flare = m.flare;
  if (!flare?.length) return undefined;
  const along = lengths(m.points), base = m.radius;
  const at = (s: number) => flare.reduce((w, f) => {
    const u = Math.abs(s - f.at) / f.reach;
    return u < 1 ? Math.max(w, 1 + f.more * (1 - u) ** 2.8) : w;
  }, 1);
  const most = along.map((s, k) => !k ? at(0) : flare.reduce((w, f) => along[k - 1] <= f.at && s >= f.at ? Math.max(w, 1 + f.more) : w, Math.max(at(along[k - 1]), at(s))));
  const coast = flare.find((f) => f.coast !== undefined)?.coast;
  return {
    /** How far out into the sea a place on the river's line lies: from 0 on land to 1. Out there it has no banks. */
    out(k: number, t: number) {
      if (coast === undefined) return 0;
      const u = Math.min(1, Math.max(0, (along[k - 1] + (along[k] - along[k - 1]) * t - coast) / (2 * base) + .5));
      return u * u * (3 - 2 * u);
    },
    /** How wide it is this far along, as a multiple of its own width. */
    wide: at,
    /** How near a mouth this place along the river is: from 0, away from any, to 1 where it is widest. */
    mouth: (s: number) => flare.reduce((n, f) => Math.max(n, 1 - Math.abs(s - f.at) / (1.2 * f.reach)), 0),
    /** The widest this stretch gets, as a multiple of the river's own width. */
    most: (k: number) => most[k],
    /** A distance from the line, as it would be if the river had its own width here. */
    near(k: number, t: number, distance: number) {
      if (most[k] === 1) return distance;
      const w = at(along[k - 1] + (along[k] - along[k - 1]) * t);
      return w === 1 ? distance : distance <= base * w ? distance / w : base + distance - base * w;
    },
  };
}
export const widest = (m: Mark) => 1 + Math.max(0, ...(m.flare ?? []).map((f) => f.more));
