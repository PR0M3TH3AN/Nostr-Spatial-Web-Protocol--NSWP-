// How near a column is to a stroke's path, for many columns of one patch: `contact` of field.ts with everything that
// doesn't depend on the column worked out once. It gives the same numbers to the last bit, which test/surface-heights.test.ts
// holds; a change to one of the two has to be made in both.
import { influence, type Contact } from "./field.js";
import type { Stroke } from "./recipe.js";

const ease = (t: number) => t * t * (3 - 2 * t);
// Per segment: its start, its run, its length squared (1 for a point), how it leaves for the next one, its height, the scale of its side.
const N = 13;

/** Undefined where no part of the path can reach the square from (x, z) in mm. The answer is one object, used again each time. */
export function pathContact(s: Stroke, x: number, z: number, span: number): ((x: number, z: number) => Contact | undefined) | undefined {
  const pts = s.pointsMm, radius = s.radiusMm, r2 = radius * radius, p = s.profile!, x0 = pts[0]![0];
  const ids: number[] = [];
  for (let n = pts.length > 1 ? 1 : 0; n < pts.length; n++) {
    const a = pts[Math.max(0, n - 1)]!, b = pts[n]!;
    if (Math.max(a[0], b[0]) >= x - radius && Math.min(a[0], b[0]) <= x + span + radius &&
        Math.max(a[2], b[2]) >= z - radius && Math.min(a[2], b[2]) <= z + span + radius) ids.push(n);
  }
  if (!ids.length) return;
  const count = ids.length, d = new Float64Array(count * N);
  ids.forEach((n, k) => {
    const a = pts[n ? n - 1 : 0]!, b = pts[n]!, next = pts[n + 1], dx = b[0] - a[0], dz = b[2] - a[2], len2 = dx * dx + dz * dz;
    d.set([a[0], a[2], dx, dz, len2 || 1, n > 1 ? 1 : 0, next ? 1 : 0, b[0], b[2], next ? next[0] - b[0] : 0, next ? next[2] - b[2] : 0, a[1], b[1] - a[1]], k * N);
  });
  // A brush without a form never looks at the side, so only a form pays for its square root.
  const sides = p.form ? Float64Array.from(ids, (n) => { const a = pts[n ? n - 1 : 0]!, b = pts[n]!, dx = b[0] - a[0], dz = b[2] - a[2], len2 = dx * dx + dz * dz; return len2 && radius * Math.sqrt(len2); }) : undefined;
  const out: Contact = { target: 0, weight: 0, side: 0, best: 0 };
  return (u, v) => {
    let best = r2, target = 0, side = (u - x0) / radius, second = r2, otherY = 0, otherSide = 0;
    for (let k = 0, i = 0; k < count; k++, i += N) {
      const px = u - d[i]!, pz = v - d[i + 1]!, dx = d[i + 2]!, dz = d[i + 3]!;
      let t = (px * dx + pz * dz) / d[i + 4]!;
      if (!(t > 0)) { if (d[i + 5]) continue; t = 0; } else if (t > 1) t = 1;
      const dist = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
      if (dist >= second) continue;
      if (t === 1 && d[i + 6] && (u - d[i + 7]!) * d[i + 9]! + (v - d[i + 8]!) * d[i + 10]! > 0) continue;
      const height = d[i + 11]! + d[i + 12]! * t, offset = sides && sides[k] ? (px * dz - pz * dx) / sides[k]! : (u - x0) / radius;
      if (dist < best) {
        second = best; otherY = target; otherSide = side;
        best = dist; target = height; side = offset;
      } else {
        second = dist; otherY = height; otherSide = offset;
      }
    }
    if (best >= r2) return;
    if (second < r2 && (target !== otherY || side !== otherSide)) {
      const ratio = second ? (best / second) * ((r2 - second) / (r2 - best)) : 1;
      const share = ratio / (1 + ratio) * ease(Math.min(1, Math.max(0, 2 - 2 * Math.abs(target - otherY) / radius)));
      target += (otherY - target) * share;
      side += (otherSide - side) * share;
    }
    out.target = target; out.weight = influence(Math.sqrt(best) / radius, p.core, p.curve); out.side = side; out.best = best;
    return out;
  };
}
