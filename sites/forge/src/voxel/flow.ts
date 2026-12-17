import type { Stroke } from "./recipe.js";

// A fixed, bounded patch per gesture. Store only signed displacement (mm).
// Peers interpolate the author's result, never running the simulation again.
export const processes = ["hydraulic", "thermal", "wind", "rainshadow", "frost", "watershed"] as const;
export type Process = (typeof processes)[number];
export const physical = (p: unknown): p is Process => processes.some((v) => v === p);
export const N = 17,
  flowPoints = 32;
export const limit = (radius: number) => Math.min(900, Math.floor(radius * 0.28));
export function patch(s: Stroke) {
  const r = s.radiusMm,
    xs = s.pointsMm.map((p) => p[0]),
    zs = s.pointsMm.map((p) => p[2]);
  // Keep the storm lattice on the map even when the footprint exceeds it.
  const half=xs.some(x=>Math.abs(x)>32000)||zs.some(z=>Math.abs(z)>32000)?160000:32000;
  const clip = (q:number) => r<=4000?q:Math.max(-half,Math.min(half,q));
  const x = clip(Math.min(...xs) - r),
    z = clip(Math.min(...zs) - r);
  return { x, z, dx: (clip(Math.max(...xs) + r) - x) / (N - 1), dz: (clip(Math.max(...zs) + r) - z) / (N - 1) };
}
const bounds = new WeakMap<Stroke, ReturnType<typeof patch>>();
export function displacement(s: Stroke, x: number, z: number) {
  let b = bounds.get(s);
  if (!b) {
    b = patch(s);
    bounds.set(s, b);
  }
  const u = Math.min(N-1,Math.max(0,(x - b.x) / b.dx)),
    v = Math.min(N-1,Math.max(0,(z - b.z) / b.dz));
  const i = Math.min(N - 2, Math.floor(u)),
    j = Math.min(N - 2, Math.floor(v));
  const data = s.flow!,
    k = j * N + i;
  const row = (a: number) => data[a]! + (u - i) * (data[a + 1]! - data[a]!);
  return row(k) + (v - j) * (row(k + N) - row(k));
}
