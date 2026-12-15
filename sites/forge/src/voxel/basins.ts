import type { Recipe } from "./recipe.js";
import type { Mark } from "./studio.js";
export const channel = (m: Mark) => m.kind === "pond" || m.kind === "river";
export const channels = (r: Recipe) => r.studio?.marks?.filter(channel) ?? [];
// Channel subtractions commute. Only added or removed cuts can change the mesh.
export function changedChannels(before: Recipe, after: Recipe) {
  const unique = (r: Recipe) => new Map(channels(r).map((m) => [JSON.stringify(m), m]));
  const a = unique(before),
    b = unique(after);
  return [...a, ...b].filter(([id]) => a.has(id) !== b.has(id)).map(([, m]) => m);
}
export const drop = (dy: number, run: number) => dy > Math.max(420, run * 0.8);
const size = 257,
  cell = 250,
  empty = 32767;
const cache = new WeakMap<Recipe, Int16Array | null>();

// A channel is an implicit subtraction from terrain. Compute its target
// bed once per horizontal sample, never once per voxel or per frame.
export function basin(r: Recipe) {
  const prior = cache.get(r);
  if (prior !== undefined) return prior;
  const marks = channels(r);
  if (!marks.length) {
    cache.set(r, null);
    return null;
  }
  const bed = new Int16Array(size * size).fill(empty);
  const at = (mm: number) => Math.min(size - 1, Math.max(0, Math.floor((mm + 32000) / cell)));
  for (const m of marks) {
    const radius = m.radius,
      depth = m.depth ?? 350;
    for (let i = m.points.length > 1 ? 1 : 0; i < m.points.length; i++) {
      const [x, z, h] = m.points[Math.max(0, i - 1)],
        [u, v, w] = m.points[i];
      const dx = u - x,
        dz = v - z,
        len2 = dx * dx + dz * dz || 1;
      const x0 = at(Math.min(x, u) - radius),
        x1 = at(Math.max(x, u) + radius),
        z1 = at(Math.max(z, v) + radius);
      for (let j = at(Math.min(z, v) - radius); j <= z1; j++)
        for (let k = x0; k <= x1; k++) {
          const px = k * cell - 32000 - x,
            pz = j * cell - 32000 - z;
          const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / len2));
          const d = Math.sqrt((px - t * dx) ** 2 + (pz - t * dz) ** 2) / radius;
          if (d >= 1) continue;
          const fall = drop(h - w, Math.sqrt(len2));
          const level = fall ? (t > 0.55 ? w : h) : h + t * (w - h);
          // A raised lip of uncut soil hides the perimeter of the level sheet.
          const bank = Math.max(0, (d - 0.32) / 0.68);
          const y = Math.round(level - depth + (depth + 180) * bank * bank);
          const id = j * size + k;
          bed[id] = Math.min(bed[id], Math.max(-7750, y));
        }
    }
  }
  cache.set(r, bed);
  return bed;
}
export function bedAt(bed: Int16Array, x: number, z: number) {
  const a = (x + 32000) / cell,
    b = (z + 32000) / cell;
  if (a < 0 || b < 0 || a > 256 || b > 256) return empty;
  const i = Math.min(255, Math.floor(a)),
    j = Math.min(255, Math.floor(b)),
    k = j * size + i;
  if (a === i && b === j) return bed[k];
  const u = a - i,
    v = b - j;
  const lo = Math.min(bed[k], bed[k + 1], bed[k + size], bed[k + size + 1]);
  if (lo === empty) return empty;
  const h = (q: number) => (bed[q] === empty ? lo + 1000 : bed[q]);
  return Math.round((1 - v) * ((1 - u) * h(k) + u * h(k + 1)) + v * ((1 - u) * h(k + size) + u * h(k + size + 1)));
}
export function cutBed(f: number, y: number, bed: number) {
  return bed === empty ? f : Math.max(f, Math.min(y - bed, 1000));
}
