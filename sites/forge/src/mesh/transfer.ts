import { add, cross, dot, mix, mul, num, sub, unit, type Mesh, type V } from "./core.js";
import { PickIndex } from "./pick.js";
import { surface } from "./surface.js";

// Bake once into the normal attribute, no UV chart or runtime sampler.
// Keep both sides of a crease separate and reject back-facing matches.
export function transferNormals(detail: Mesh, light: Mesh, reach: number, strength = 1) {
  num(reach, 0.001);
  num(strength, 0, 1);
  const hi = surface(detail),
    lo = surface(light),
    pick = new PickIndex(detail);
  const spans = new Map<number, number[]>();
  hi.faceIds.forEach((id, i) => {
    if (!spans.has(id)) spans.set(id, []);
    spans.get(id)!.push(i * 3);
  });
  const read = (data: Float32Array, i: number): V => [data[3 * i], data[3 * i + 1], data[3 * i + 2]];
  const cache = new Map<number, ReturnType<PickIndex["touch"]>>();
  let changed = 0;
  lo.pointIds.forEach((id, i) => {
    if (!cache.has(id)) cache.set(id, pick.touch(light.points[id]!, reach));
    const h = cache.get(id);
    if (!h || detail.faces[h.face]!.material !== lo.materials[lo.material[i]]) return;
    for (const slot of spans.get(h.face)!) {
      const ia = hi.index[slot],
        ib = hi.index[slot + 1],
        ic = hi.index[slot + 2];
      const a = detail.points[hi.pointIds[ia]]!,
        b = detail.points[hi.pointIds[ib]]!,
        c = detail.points[hi.pointIds[ic]]!;
      const u = sub(b, a),
        v = sub(c, a),
        r = sub(h.at, a),
        n = cross(u, v),
        den = dot(n, n);
      if (den < 1e-12 || Math.abs(dot(r, n)) > 1e-5 * Math.sqrt(den)) continue;
      const x = dot(cross(r, v), n) / den,
        y = dot(cross(u, r), n) / den;
      if (Math.min(x, y, 1 - x - y) < -1e-6) continue;
      const toward = unit(
        add(mul(read(hi.normal, ia), 1 - x - y), add(mul(read(hi.normal, ib), x), mul(read(hi.normal, ic), y))),
      );
      const before = read(lo.normal, i);
      if (dot(before, toward) > 0.35) {
        lo.normal.set(unit(mix(before, toward, strength * (1 - h.distance / reach))), 3 * i);
        changed++;
      }
      break;
    }
  });
  return { buffers: lo, changed };
}
