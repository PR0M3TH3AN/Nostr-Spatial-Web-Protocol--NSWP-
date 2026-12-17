import type { Recipe } from "./recipe.js";
import type { Mark } from "./studio.js";
export const channel = (m: Mark) => m.kind === "pond" || m.kind === "river";
export const channels = (r: Recipe) => r.studio?.marks?.filter(channel) ?? [];
// Crossings follow the paint order, including repeated identical strokes.
export function changedChannels(before: Recipe, after: Recipe) {
  const a = channels(before),
    b = channels(after);
  let i = 0;
  while (i < a.length && i < b.length && JSON.stringify(a[i]) === JSON.stringify(b[i])) i++;
  return a.slice(i).concat(b.slice(i));
}
export const drop = (dy: number, run: number) => dy > Math.max(420, run * 0.8);
const size = 257,
  cell = 250,
  empty = 32767;
type Plan = { cut: Int16Array; fill?: Int16Array };
const cache = new WeakMap<Recipe, Plan | null>();
// Earlier worlds predate filled banks. Preserve their flat cuts, but
// steep channels also need support where they cross above the ground.
const supported = (m:Mark) => m.natural || (m.kind==="river" && m.points.some(([x,z,y],i)=>{
  if(!i)return false;
  const [a,b,h]=m.points[i-1];
  return drop(h-y,Math.hypot(x-a,z-b));
}));
export const apron = (m: Mark) => (supported(m) ? Math.min(2750, Math.max(500, m.radius * 0.48)) : 0);
// The visible stream, underwater test and cut bed share the same descent.
// Ease in and out of a cascade. A longer run makes a chute, not a vertical
// wall. Vary its middle across the channel without moving the endpoints.
export function cascade(t: number, side: number) {
  const offset = .044 * Math.sin(side * .0033) + .018 * Math.sin(side * .0091);
  const u = t + 4 * t * (1 - t) * offset;
  return u * (.36 + .64 * u * (3 - 2 * u));
}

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
  const fill = marks.some(supported) ? new Int16Array(bed.length).fill(empty) : undefined;
  // Reuse the scratch maps across strokes. Clear only touched samples.
  const wet = fill ? new Uint8Array(bed.length) : null;
  const closest = fill ? new Float64Array(bed.length).fill(Infinity) : null;
  const localCut = new Int16Array(fill ? bed.length : 0),
    localFill = new Int16Array(localCut.length);
  const touched = new Uint32Array(localCut.length);
  const at = (mm: number) => Math.min(size - 1, Math.max(0, Math.floor((mm + 32000) / cell)));
  for (const m of marks) {
    const shoulder = apron(m), radius = m.radius + shoulder,
      depth = m.depth ?? 350;
    let count = 0;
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
          const distance = Math.sqrt((px - t * dx) ** 2 + (pz - t * dz) ** 2);
          if (distance >= radius) continue;
          const d = distance / m.radius,
            id = j * size + k;
          if (shoulder && closest && closest[id] <= distance) continue;
          const fall = drop(h - w, Math.sqrt(len2));
          const level = h + (w - h) * (fall ? cascade(t, (px * dz - pz * dx) / Math.sqrt(len2)) : t);
          // A raised lip of uncut soil hides the perimeter of the level sheet.
          const bank = Math.min(1, Math.max(0, (d - 0.32) / 0.68));
          // Vary the shelf, leaving an unbroken rim above the still water.
          const uBank = shoulder
            ? Math.max(
                0,
                Math.min(
                  1,
                  (d - 0.14) / 0.86 +
                    bank * (1 - bank) * 0.34 * (Math.sin(k * 0.29 + j * 0.13) + 0.55 * Math.sin(j * 0.47 - k * 0.21)),
                ),
              )
            : bank;
          const y = Math.round(level - depth + (depth + 180) * (shoulder ? uBank * uBank * (3 - 2 * uBank) : bank * bank));
          if (shoulder && closest && fill) {
            // A minimum bed under the wet footprint and a sloping shoulder.
            // At a bend the nearest segment owns the bank, not its end cap.
            const outside = Math.max(0, distance - m.radius);
            const rim = Math.min(1, outside / shoulder);
            const floor = Math.round(y - Math.max(0, rim - 0.16) ** 3 * 55000);
            const ceiling = Math.round(y + rim ** 3 * 36000);
            if (closest[id] === Infinity) touched[count++] = id;
            closest[id] = distance;
            localCut[id] = Math.max(-7750, Math.min(24000, ceiling));
            localFill[id] = Math.max(-8000, Math.min(24000, floor));
          } else {
            bed[id] = Math.min(bed[id], Math.max(-7750, y));
            if (wet && fill) {
              wet[id] = 1;
              fill[id] = empty;
            }
          }
        }
    }
    if (closest && fill && wet)
      for (let n = 0; n < count; n++) {
        const i = touched[n],
          inside = closest[i] < m.radius;
        closest[i] = Infinity;
        // A shoulder can support a neighbouring channel, never displace its bed.
        if (!inside && (wet[i] || (fill[i] !== empty && localFill[i] <= fill[i]))) continue;
        // Preserve the deeper bed under a legacy pool at the river mouth.
        if (!m.natural && wet[i] && bed[i]<localCut[i]) continue;
        if (inside) wet[i] = 1;
        bed[i] = localCut[i];
        fill[i] = localFill[i];
      }
  }
  const plan = { cut: bed, fill };
  cache.set(r, plan);
  return plan;
}
export function bedAt(bed: Int16Array, x: number, z: number, floor = false) {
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
  const h = (q: number) => (bed[q] === empty ? (floor ? -8000 : lo + 1000) : bed[q]);
  return Math.round((1 - v) * ((1 - u) * h(k) + u * h(k + 1)) + v * ((1 - u) * h(k + size) + u * h(k + size + 1)));
}
export function cutBed(f: number, y: number, bed: number, floor = empty) {
  if (bed === empty) return f;
  return Math.max(floor === empty ? f : Math.min(f, y - floor), Math.min(y - bed, 1000));
}
