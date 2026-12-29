// Finds faces that flicker: two that look the same way, lie in one plane or nearly so, cover the same spot and look
// different. The graphics chip then can't tell which is in front, and picks another one at every step of the eye.
// No browser and no page: it is given triangles. same-plane-scenes.ts gives it the tour's rooms, the furniture and the rifle.

/**
 * How far apart two faces must lie to be told apart at a distance, all in meters.
 *
 * The page's camera reaches from 5 cm to 700 m (sites/shared/world.ts) and three.js hands both to the headset, whose depth
 * picture has 24 bits (WebXRManager: DEPTH_COMPONENT24). One step of it is worth z² (far - near) / (far near) / 2^24: a
 * thousandth of a millimeter at 1 m, half a millimeter at 20 m. Where a face ends up is rounded too, by about one step for
 * the corners (32 bit numbers), one for the slope between them and one for the depth itself. So four steps are safe.
 */
export const near = 0.05, far = 700, bits = 24, steps = 4;
export const depthStep = (z: number) => (z * z * (far - near)) / (far * near) / 2 ** bits;
export const safeGap = (z: number) => steps * depthStep(z);

export type XYZ = readonly [number, number, number];
export type Thing = {
  name: string;
  /** Nine numbers for each triangle. */
  triangles: Float64Array;
  /** What one sees of it, or of each of its triangles: two with the same look can't flicker on each other. */
  look: string | string[];
  /** Nothing can be seen inside it. */
  solid: boolean;
  /** Parts of one group are not compared with each other. */
  group?: string;
  /** A thing that moves is there once for each place it can be at. Only one of them is there at a time. */
  moves?: { what: string; place: number };
  /** Its material's polygonOffsetUnits. */
  offset?: number;
  twoSided?: boolean;
};
export type Clash = { a: string; b: string; at: XYZ; normal: XYZ; /** Square millimeters that can be seen. */ area: number; /** Millimeters between them. */ gap: number; /** How long and wide the spot is, in mm. */ size: [number, number, number] };

type Tri = { look: string; p: Float64Array; n: XYZ; d: number; lo: number[]; hi: number[] };
type Body = Thing & { tris: Tri[]; lo: number[]; hi: number[] };
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

function body(t: Thing): Body {
  const tris: Tri[] = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.triangles.length; i += 9) {
    const p = t.triangles.subarray(i, i + 9), u = [p[3]! - p[0]!, p[4]! - p[1]!, p[5]! - p[2]!], v = [p[6]! - p[0]!, p[7]! - p[1]!, p[8]! - p[2]!];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...n);
    const a = [0, 1, 2].map((k) => Math.min(p[k]!, p[k + 3]!, p[k + 6]!)), b = [0, 1, 2].map((k) => Math.max(p[k]!, p[k + 3]!, p[k + 6]!));
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, a[k]!); hi[k] = Math.max(hi[k]!, b[k]!); }
    if (l < 1e-12) continue;
    const m: XYZ = [n[0]! / l, n[1]! / l, n[2]! / l];
    tris.push({ look: typeof t.look === "string" ? t.look : t.look[i / 9]!, p, n: m, d: dot(m, p), lo: a, hi: b });
  }
  return { ...t, tris, lo, hi };
}
const apart = (a: { lo: number[]; hi: number[] }, b: { lo: number[]; hi: number[] }, by: number) =>
  a.lo[0]! > b.hi[0]! + by || b.lo[0]! > a.hi[0]! + by || a.lo[1]! > b.hi[1]! + by || b.lo[1]! > a.hi[1]! + by || a.lo[2]! > b.hi[2]! + by || b.lo[2]! > a.hi[2]! + by;

/** The part of a flat outline where `side` is not negative. */
function clip(points: number[][], side: (p: number[]) => number) {
  const out: number[][] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!, q = points[(i + 1) % points.length]!, a = side(p), b = side(q);
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push([0, 1, 2].map((k) => p[k]! + (q[k]! - p[k]!) * t)); }
  }
  return out;
}
/** What triangle `t` and triangle `s` have in common, seen from in front of `t`, where they are less than `gap` apart. On `t`. */
function shared(t: Tri, s: Tri, gap: number) {
  // Straight down on the plane of t.
  let points = [0, 3, 6].map((i) => { const q = [s.p[i]!, s.p[i + 1]!, s.p[i + 2]!], h = dot(t.n, q) - t.d; return q.map((v, k) => v - h * t.n[k]!); });
  for (let i = 0; i < 9 && points.length > 2; i += 3) {
    const j = (i + 3) % 9, e = [t.p[j]! - t.p[i]!, t.p[j + 1]! - t.p[i + 1]!, t.p[j + 2]! - t.p[i + 2]!];
    const m = [t.n[1] * e[2]! - t.n[2] * e[1]!, t.n[2] * e[0]! - t.n[0] * e[2]!, t.n[0] * e[1]! - t.n[1] * e[0]!], c = dot(m, [t.p[i]!, t.p[i + 1]!, t.p[i + 2]!]);
    points = clip(points, (p) => dot(m, p) - c);
  }
  const c = dot(t.n, s.n), over = (p: number[]) => (s.d - dot(s.n, p)) / c;
  if (points.length > 2) points = clip(points, (p) => gap - over(p));
  if (points.length > 2) points = clip(points, (p) => gap + over(p));
  return { points, over };
}
/** Whether a point is inside: how much of the view around it the thing fills. Small holes don't matter. */
function inside(b: Body, p: ArrayLike<number>) {
  for (let k = 0; k < 3; k++) if (p[k]! <= b.lo[k]! || p[k]! >= b.hi[k]!) return false;
  let sum = 0;
  for (const { p: q } of b.tris) {
    const v = [0, 3, 6].map((i) => [q[i]! - p[0]!, q[i + 1]! - p[1]!, q[i + 2]! - p[2]!]), [a, c, d] = v as [number[], number[], number[]];
    const la = Math.hypot(...a), lc = Math.hypot(...c), ld = Math.hypot(...d);
    const det = a[0]! * (c[1]! * d[2]! - c[2]! * d[1]!) - a[1]! * (c[0]! * d[2]! - c[2]! * d[0]!) + a[2]! * (c[0]! * d[1]! - c[1]! * d[0]!);
    sum += 2 * Math.atan2(det, la * lc * ld + dot(a, c) * ld + dot(c, d) * la + dot(d, a) * lc);
  }
  return Math.abs(sum) > 2 * Math.PI;
}

export type Search = {
  /** Faces closer than this may flicker, in meters: `safeGap` of the farthest place one sees them from. */
  gap: number;
  /** Whether a place can't be seen for something that isn't in the list, such as the ground: a point just in front of a face, and where the face looks. */
  hidden?: (p: XYZ, facing: XYZ) => boolean;
  /** Smaller spots are left out, in square millimeters. */
  least?: number;
};
/** Every two things that flicker on each other, with the spot, largest first. */
export function clashes(list: Thing[], { gap, hidden, least = 1 }: Search): Clash[] {
  const all = list.map(body).filter((b) => b.tris.length).sort((a, b) => a.lo[0]! - b.lo[0]!), solids = all.filter((b) => b.solid && !b.moves), out: Clash[] = [];
  const reach = Math.max(0, ...all.map((b) => b.hi[0]! - b.lo[0]!));
  /** All that lies at a point's place along x, for the question what covers it. */
  const covered = (p: XYZ, n: XYZ) => {
    let i = 0, j = solids.length;
    while (i < j) { const m = (i + j) >> 1; if (solids[m]!.lo[0]! < p[0] - reach) i = m + 1; else j = m; }
    for (; i < solids.length && solids[i]!.lo[0]! <= p[0]; i++) if (inside(solids[i]!, p)) return true;
    return !!hidden?.(p, n);
  };
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j]!.lo[0]! <= all[i]!.hi[0]! + gap; j++) {
    const a = all[i]!, b = all[j]!;
    if (apart(a, b, gap) || (a.group && a.group === b.group) || (a.moves && a.moves.what === b.moves?.what && a.moves.place !== b.moves.place)) continue;
    // Depth given to a material counts by itself, whatever the distance.
    const need = gap * Math.max(0, 1 - Math.abs((a.offset ?? 0) - (b.offset ?? 0)) / steps);
    if (!need) continue;
    const lies = a.tris.filter((t) => !apart(t, b, gap)), over = b.tris.filter((s) => !apart(s, a, gap));
    let area = 0, sum = [0, 0, 0], least_ = Infinity, normal: XYZ | undefined;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const t of lies) for (const s of over) {
      if (t.look === s.look) continue;
      const c = dot(t.n, s.n);
      if (Math.abs(c) < 0.9995 || (c < 0 && !a.twoSided && !b.twoSided) || apart(t, s, gap)) continue;
      const { points, over: height } = shared(t, s, need);
      // The sides from which both show. A pane shows from behind too.
      const sides = [1, -1].filter((side) => (side > 0 || a.twoSided) && (side * c > 0 || b.twoSided));
      for (let k = 2; k < points.length; k++) {
        const [p, q, r] = [points[0]!, points[k - 1]!, points[k]!], u = q.map((v, m) => v - p[m]!), v = r.map((w, m) => w - p[m]!);
        const size = Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
        if (size < 1e-9) continue;
        // Many spots of a large face, one of a small one. A spot counts if nothing lies on it, nor so close that no one sees in.
        const n = Math.min(12, Math.max(1, Math.ceil(Math.sqrt(size) / 0.04)));
        for (let g = 0; g < n; g++) for (let h = 0; h < 2 * (n - g) - 1; h++) {
          const e = ((h >> 1) + (h % 2 ? 2 / 3 : 1 / 3)) / n, f = (g + (h % 2 ? 2 / 3 : 1 / 3)) / n, at = [0, 1, 2].map((m) => p[m]! + u[m]! * e + v[m]! * f);
          const seen = sides.find((side) => {
            const n = t.n.map((v) => v * side) as unknown as XYZ, top = Math.max(0, height(at) * side);
            return ![gap * 0.6 + 2e-5, gap * 1.6 + 2e-4].some((up) => covered([0, 1, 2].map((m) => at[m]! + n[m]! * (top + up)) as unknown as XYZ, n));
          });
          if (!seen) continue;
          const bit = size / (n * n);
          area += bit;
          normal ??= t.n.map((v) => v * seen) as unknown as XYZ;
          least_ = Math.min(least_, Math.abs(height(at)));
          for (let m = 0; m < 3; m++) { sum[m]! += at[m]! * bit; lo[m] = Math.min(lo[m]!, at[m]!); hi[m] = Math.max(hi[m]!, at[m]!); }
        }
      }
    }
    if (area * 1e6 >= least) out.push({ a: a.name, b: b.name, at: sum.map((v) => Math.round((v / area) * 1000) / 1000) as unknown as XYZ, normal: normal!.map((v) => Math.round(v * 100) / 100 || 0) as unknown as XYZ,
      area: Math.round(area * 1e6), gap: Math.round(least_ * 1e6) / 1000, size: hi.map((v, k) => Math.round((v - lo[k]!) * 1000)) as [number, number, number] });
  }
  return out.sort((a, b) => b.area - a.area);
}
