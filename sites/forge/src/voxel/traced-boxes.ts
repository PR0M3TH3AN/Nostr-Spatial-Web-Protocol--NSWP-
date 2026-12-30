// A traced room, wall or floor as boxes, for what reckons with boxes: contact shade, the lamps' shadows and the light that comes
// back from walls. Without them a room somebody drew by hand was no room to the light, and its lamps shone right through it.
import { distance, isStrip, solids, type Point, type Solid } from "./sketch.js";
import type { Block } from "./studio.js";

/** Millimeters in the block's plan. `along`: where its width runs. `one`: shared by the rows of one floor or roof. */
export type TracedBox = { x: number; z: number; low: number; high: number; w: number; d: number; along: Point; role?: Solid["role"]; one?: object };
/** At most so many for one floor or roof, however it is drawn. */
const most = 64;

/** A piece of wall lies between two long faces. Where walls meet at a slant the box fills the corner, so no light gets through it. */
function piece(whole: Solid): TracedBox | undefined {
  const [a, b, c, d] = whole.rim as [Point, Point, Point, Point], far = distance(a, b) > distance(d, c) ? [a, b] as const : [d, c] as const, long = distance(...far);
  if (long < 1) return;
  const u: Point = [(far[1][0] - far[0][0]) / long, (far[1][1] - far[0][1]) / long];
  const on = whole.rim.map((p) => p[0] * u[0] + p[1] * u[1]), off = whole.rim.map((p) => p[1] * u[0] - p[0] * u[1]);
  const s = (Math.min(...on) + Math.max(...on)) / 2, t = (Math.min(...off) + Math.max(...off)) / 2;
  return { x: s * u[0] - t * u[1], z: s * u[1] + t * u[0], low: whole.bottom, high: whole.top, w: Math.max(...on) - Math.min(...on), d: Math.max(...off) - Math.min(...off), along: u, role: whole.role };
}

/** A floor or roof of any outline, in rows. Where it is square the rows are exact, along a slant they follow it in steps. */
function rows(whole: Solid, step: number): TracedBox[] {
  const { rim } = whole, edges = rim.map((p, i) => [p, rim[(i + 1) % rim.length]!] as const), out: TracedBox[] = [], one = {};
  const levels = [...new Set(rim.map((p) => p[1]))].sort((a, b) => a - b), slants = (lo: number, hi: number) => edges.filter(([p, q]) => Math.min(p[1], q[1]) < hi && Math.max(p[1], q[1]) > lo);
  const asked = (lo: number, hi: number) => Math.max(1, ...slants(lo, hi).map(([p, q]) => p[0] === q[0] ? 1 : Math.ceil(Math.abs((q[0] - p[0]) / (q[1] - p[1])) * (hi - lo) / step)));
  const total = levels.slice(1).reduce((n, hi, i) => n + asked(levels[i]!, hi), 0), share = Math.min(1, most / total);
  let last: TracedBox[] = [];
  levels.slice(1).forEach((hi, i) => {
    const lo = levels[i]!, n = Math.max(1, Math.floor(asked(lo, hi) * share)), deep = (hi - lo) / n;
    for (let k = 0; k < n; k++) {
      const z = lo + (k + .5) * deep, cuts = slants(lo, hi).map(([p, q]) => p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])).sort((a, b) => a - b), here: TracedBox[] = [];
      for (let j = 1; j < cuts.length; j += 2) {
        const w = cuts[j]! - cuts[j - 1]!, x = (cuts[j]! + cuts[j - 1]!) / 2;
        if (w < 1) continue;
        const before = last.find((b) => b.x === x && b.w === w);
        if (before) { before.d += deep; before.z += deep / 2; here.push(before); }
        else { const b: TracedBox = { x, z, low: whole.bottom, high: whole.top, w, d: deep, along: [1, 0], role: whole.role, one }; here.push(b); out.push(b); }
      }
      last = here;
    }
  });
  return out;
}

/** What of it shades and gives light back. A path lies on the ground, and one that follows a slope would lie in the shade of its own steps. */
export function tracedBoxes(b: Block, step: number): TracedBox[] {
  if (!b.sketch || b.sketch.width !== undefined) return [];
  const strip = isStrip(b);
  return solids(b).flatMap((s) => s.role === "trim" || s.role === "band" ? []
    : strip || !(s.role === "foundation" || s.role === "roof" || b.type === "floor") ? piece(s) ?? [] : rows(s, step));
}
