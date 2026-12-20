// The pond tool's outline: a loop the author traced, made into a lake shore.
// Plain numbers in and out, so the editor and tests share it.
import type { Mark } from "./studio.js";

type Point = [number, number, number];

/** Most points a drawn lake keeps. The stored stroke allows 96. */
export const LAKE_POINTS = 64;

function perimeter(p: readonly (readonly number[])[]) {
  let length = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!;
    length += Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
  }
  return length;
}
function area(p: readonly (readonly number[])[]) {
  let sum = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!;
    sum += a[0]! * b[1]! - b[0]! * a[1]!;
  }
  return Math.abs(sum) / 2;
}

/**
 * Turn a traced loop into a lake's shore: closed back to its start, rounded
 * (two passes of corner cutting) and spaced evenly, with one level at the
 * lowest ground the author traced, so the water never stands above its bank.
 * A dab, a line or a loop that encloses almost nothing stays a round pond:
 * the answer is undefined and the stroke keeps its painted points.
 */
export function lakeOutline(points: readonly Point[], ground: readonly number[], radius: number): Mark["points"] | undefined {
  if (points.length < 4) return;
  const loop = points.map(([x, z]) => [x, z]);
  const length = perimeter(loop);
  // At least 3 m across, and a twentieth of a circle with the same rim.
  if (length < 6000 || area(loop) < Math.max(9e6, 0.05 * length * length / (4 * Math.PI))) return;
  let ring = loop;
  for (let pass = 0; pass < 2; pass++) {
    const next: number[][] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
      next.push([a[0]! * .75 + b[0]! * .25, a[1]! * .75 + b[1]! * .25], [a[0]! * .25 + b[0]! * .75, a[1]! * .25 + b[1]! * .75]);
    }
    ring = next;
  }
  const smooth = perimeter(ring);
  const count = Math.max(12, Math.min(LAKE_POINTS, Math.round(smooth / Math.max(1500, radius * .5))));
  const step = smooth / count;
  const out: Point[] = [];
  const lowest = ground.length ? Math.min(...ground) : points[0]![2];
  const level = Math.max(-8000, Math.min(24000, Math.round(lowest - 65)));
  let i = 0, from = 0;
  for (let n = 0; n < count; n++) {
    const want = n * step;
    while (i < ring.length) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
      const piece = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
      if (from + piece >= want || i === ring.length - 1) {
        const t = piece ? Math.min(1, Math.max(0, (want - from) / piece)) : 0;
        out.push([Math.round(a[0]! + (b[0]! - a[0]!) * t), Math.round(a[1]! + (b[1]! - a[1]!) * t), level]);
        break;
      }
      from += piece;
      i++;
    }
  }
  return out;
}
