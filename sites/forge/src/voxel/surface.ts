import type { Mark } from "./studio.js";
import { surfaces3D } from "../geology.js";
import type { Recipe } from "./recipe.js";
import { keyOf, type ChunkKey } from "./field.js";

function ease(t: number) {
  return t >= 1 ? 1 : t * t * (3 - 2 * t);
}

// Keep surface marks separate from old overhead masks. Replaying a paint edit
// changes only the chunks under the added/removed segments, including seams.
export function changedSurfaces(before: Recipe, after: Recipe) {
  const a = before.studio?.marks?.filter((m) => m.facing) ?? [],
    b = after.studio?.marks?.filter((m) => m.facing) ?? [];
  const keys = new Set<string>();
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (JSON.stringify(a[i]) === JSON.stringify(b[i])) continue;
    for (const m of [a[i], b[i]])
      if (m)
        for (const [x, z, y] of m.points) {
          const lo = (v: number) => Math.max(after.boundsMm[0] / 8000, Math.floor((v - m.radius - 1) / 8000)),
            hi = (v: number) => Math.min(after.boundsMm[3] / 8000 - 1, Math.floor((v + m.radius) / 8000));
          // Adaptive worlds invalidate columns. One layer is enough even
          // when a wide paint stamp spans the entire vertical range.
          const tall=after.boundsMm[4]>24000;
          const first=tall ? Math.floor(y/8000) : Math.max(-1,lo(y));
          const last=tall ? first : Math.min(2,hi(y));
          for (let cx = lo(x); cx <= hi(x); cx++)
            for (let cy=first; cy<=last; cy++) for (let cz = lo(z); cz <= hi(z); cz++) keys.add(keyOf({ cx, cy, cz }));
        }
  }
  return keys;
}

// A 3D stamp on the contacted side. Never connect a ray jump across a gap.
// Two normalized vertex attributes preserve mixtures across triangle edges.
// Channels 0..4 = kit slot weights, 5 = coverage over legacy paint.
export function surfaceWeights(marks: Mark[] | undefined, c: ChunkKey, pos: Float32Array, normal: Float32Array, span = 8, surface=false) {
  const n = pos.length / 3,
    result = new Uint8Array(n * 8);
  if (!marks?.length) return result;
  const cx = (c.cx + .5) * span,
    cy = c.cy * 8 + 4,
    cz = (c.cz + .5) * span;
  let best: Float32Array | undefined;
  for (const m of marks) {
    if (!m.facing) continue;
    const pigment = surfaces3D.findIndex((k) => k === m.kind) - 1;
    const r = m.radius * 0.001,
      feather = Math.max(0.12, r * m.softness! * 0.01),
      limitDepth = Math.min(0.65, 0.16 + r * 0.16);
    let touched = false;
    for (let p = 0; p < m.points.length; p++) {
      const [x, z, y] = m.points[p],
        a = x * 0.001,
        b = y * 0.001,
        d = z * 0.001;
      const limit = span / 2 + r;
      if (Math.abs(cx - a) > limit || (!surface && span === 8 && Math.abs(cy - b) > limit) || Math.abs(cz - d) > limit) continue;
      if (!touched) {
        best ??= new Float32Array(n);
        best.fill(0);
        touched = true;
      }
      const axis = m.facing[p] >> 1,
        sign = m.facing[p] % 2 ? -1 : 1;
      for (let i = 0; i < pos.length; i += 3) {
        const dx = pos[i] - a,
          dy = pos[i + 1] - b,
          dz = pos[i + 2] - d;
        const dist = dx * dx + dy * dy + dz * dz;
        if (dist >= r * r) continue;
        const facing = normal[i + axis] * sign;
        if (facing <= 0.23) continue;
        const depth = Math.abs(dx * normal[i] + dy * normal[i + 1] + dz * normal[i + 2]);
        if (depth >= limitDepth) continue;
        // Taper as the terrain rolls away, keeping the stamp off the
        // reverse side of walls and the underside of overhangs.
        const contact = ease((facing - 0.23) / 0.29) * ease((limitDepth - depth) / (0.35 * limitDepth));
        const t = ease((r - Math.sqrt(dist)) / feather);
        best![i / 3] = Math.max(best![i / 3], t * contact);
      }
    }
    if (!touched) continue;
    for (let i = 0; i < n; i++) {
      const t = best![i];
      if (!t) continue;
      const offset = i * 8;
      for (let k = 0; k < 6; k++) {
        const u = result[offset + k];
        result[offset + k] = Math.round(u * (1 - t) + (k === pigment || k === 5 ? 255 * t : 0));
      }
    }
  }
  return result;
}
