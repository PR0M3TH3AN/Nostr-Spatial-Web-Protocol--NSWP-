import type { Stroke } from "./recipe.js";

type Point = Stroke["pointsMm"][number];

/** Reduce the sampled line by distance from its chords. A pause adds no height
 * and a straight drag has only its two ends, regardless of event frequency.
 * Landscape relief is a column shift, independent of the hit's elevation. */
export function crest(points: Point[], tolerance: number, broad: boolean): Point[] {
  if (points.length < 3) return points.slice();
  const last = points.length - 1, keep = new Uint8Array(points.length);
  keep[0] = keep[last] = 1;
  const stack = [0, last];
  while (stack.length) {
    const hi = stack.pop()!, lo = stack.pop()!, a = points[lo], b = points[hi];
    const dx = b[0]-a[0], dz = b[2]-a[2], len = dx*dx + dz*dz;
    let worst = tolerance*tolerance, at = -1;
    for (let i = lo+1; i < hi; i++) {
      const p = points[i], x = p[0]-a[0], z = p[2]-a[2];
      const t = Math.max(0, Math.min(1, (x*dx + z*dz)/(len || 1)));
      const d = (x-t*dx)**2 + (z-t*dz)**2 + (broad ? 0 : (p[1]-a[1]-t*(b[1]-a[1]))**2);
      if (d > worst) { worst = d; at = i; }
    }
    if (at >= 0) {
      keep[at] = 1;
      stack.push(lo, at, at, hi);
    }
  }
  return points.filter((_, i) => keep[i]);
}

export class Peak {
  private samples: Point[];
  private readonly initial: number;
  private hand?: number;
  readonly limit: number;
  full = false;

  constructor(readonly stroke: Stroke, private readonly scale: number, pull = 1) {
    this.samples = stroke.pointsMm.slice();
    this.initial = stroke.profile!.height;
    const max = stroke.profile!.pitchMm ? Math.min(320000, stroke.radiusMm)
      : Math.min(2000, Math.floor(stroke.radiusMm*.45));
    this.limit = Math.max(10,Math.round(max*pull));
  }

  /** Absolute height from press. A controller moving back to its starting
   * height must undo even a lift that went past the ceiling. */
  lift(metres: number) {
    this.hand ??= metres;
    this.height(this.initial + (metres-this.hand)*1000/this.scale);
  }
  turn(steps: number) {
    this.height(this.stroke.profile!.height + steps * Math.max(10, this.limit/20));
  }
  height(mm: number) {
    this.stroke.profile!.height = Math.max(10, Math.min(this.limit, Math.round(mm)));
  }
  move(p: Point) {
    if (this.full) return;
    const last = this.samples.at(-1)!;
    if (p[0] === last[0] && p[2] === last[2]) return;
    const tolerance = Math.max(10, Math.min(500, this.stroke.radiusMm*.01));
    // Bound the cost of fitting a very slow, long pull.
    if (this.samples.length >= 512) this.samples = this.stroke.pointsMm.slice();
    this.samples.push(p);
    const line = crest(this.samples, tolerance, !!this.stroke.profile!.pitchMm);
    if (line.length > 64) { this.samples.pop(); this.full=true; return; }
    return line;
  }
}
