import { cross, dot, sub, type Mesh, type V } from "./core.js";
import { triangles } from "./inspect.js";

interface Triangle {
  id: number;
  v: number[];
  p: V[];
  lo: V;
  hi: V;
}
function hits(a: Triangle, b: Triangle) {
  // Strict segment through triangle interior. Shared seams, tangent
  // contacts and wholly coplanar overlaps aren't crossings.
  const [p, q, r] = b.p,
    e = sub(q, p),
    f = sub(r, p),
    eps = 1e-8;
  for (let i = 0; i < 3; i++) {
    const from = a.p[i],
      dir = sub(a.p[(i + 1) % 3], from),
      n = cross(dir, f),
      det = dot(e, n);
    if (Math.abs(det) < 1e-12) continue;
    const offset = sub(from, p),
      s = dot(offset, n) / det;
    if (s <= eps || s >= 1 - eps) continue;
    const side = cross(offset, e),
      t = dot(dir, side) / det;
    if (t <= eps || s + t >= 1 - eps) continue;
    const d = dot(f, side) / det;
    if (d > eps && d < 1 - eps) return true;
  }
  return false;
}
export function crossings(m: Mesh) {
  const list: Triangle[] = [];
  const lo: V = [Infinity, Infinity, Infinity],
    hi: V = [-Infinity, -Infinity, -Infinity];
  m.faces.forEach((f, id) => {
    if (!f) return;
    for (const v of triangles(m, f.v)) {
      const p = v.map((i) => m.points[i]!);
      const low: V = [...p[0]],
        high: V = [...p[0]];
      for (let a = 0; a < 3; a++) {
        low[a] = Math.min(low[a], p[1][a], p[2][a]);
        high[a] = Math.max(high[a], p[1][a], p[2][a]);
        lo[a] = Math.min(lo[a], low[a]);
        hi[a] = Math.max(hi[a], high[a]);
      }
      list.push({ id, v, p, lo: low, hi: high });
    }
  });
  const size = sub(hi, lo),
    x = size.indexOf(Math.max(...size)),
    y = (x + 1) % 3,
    z = (x + 2) % 3;
  const pairs = new Set<number>(),
    faces: number[][] = [];
  list.sort((a, b) => a.lo[x] - b.lo[x]);
  let budget = 12000000;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (b.lo[x] > a.hi[x]) break;
      if (--budget < 0 || faces.length >= 1000) return { faces, truncated: true };
      if (b.lo[y] > a.hi[y] || b.hi[y] < a.lo[y] || b.lo[z] > a.hi[z] || b.hi[z] < a.lo[z]) continue;
      if (a.id === b.id || a.v.some((k) => b.v.includes(k))) continue;
      const key = Math.min(a.id, b.id) * 65536 + Math.max(a.id, b.id);
      if (!pairs.has(key) && (hits(a, b) || hits(b, a))) {
        pairs.add(key);
        faces.push([a.id, b.id]);
      }
    }
  }
  return { faces, truncated: false };
}
