import { add, edge, normal, topology, unit, type Mesh, type V } from "./core.js";
import { triangles } from "./inspect.js";
import { placesOf } from "./places.js";

// Transfer buffers, with one corner per face vertex. Neighbouring faces can
// carry different finishes without unwelding the editable point.
export function surface(m: Mesh) {
  const count = m.faces.reduce((n, f) => n + (f?.v.length ?? 0), 0);
  const indices = m.faces.reduce((n, f) => n + (f ? 3 * (f.v.length - 2) : 0), 0);
  const position = new Float32Array(count * 3),
    shading = new Float32Array(count * 3);
  const color = new Uint8Array(count * 3),
    material = new Uint16Array(count);
  const index = new Uint32Array(indices),
    pointIds = new Uint32Array(count),
    faceIds = new Uint32Array(indices / 3);
  // Places on a picture, only where some face has them.
  const uv = m.faces.some((f) => f && placesOf(f.v)) ? new Float32Array(count * 2) : undefined;
  const materials: string[] = [],
    names = new Map<string, number>();
  const normals = m.faces.map((f) => (f ? normal(m, f.v) : ([0, 0, 0] as V)));
  const fan = m.points.map((): V => [0, 0, 0]);
  const sharp = new Set<number>();
  m.faces.forEach((f, i) => {
    if (f) for (const a of f.v) fan[a] = add(fan[a], normals[i]);
  });
  const smooth = fan.map(unit);
  for (const [k, w] of m.creases)
    if (w === 1) {
      sharp.add(Math.floor(k / 65536));
      sharp.add(k % 65536);
    }
  const links = sharp.size ? topology(m) : undefined;
  function corner(a: number, id: number) {
    if (!sharp.has(a)) return smooth[a];
    const seen = new Set([id]);
    let n: V = [0, 0, 0];
    for (const f of seen) {
      n = add(n, normals[f]);
      const v = m.faces[f]!.v,
        i = v.indexOf(a);
      for (const b of [v[(i + 1) % v.length], v[(i + v.length - 1) % v.length]]) {
        const k = edge(a, b);
        if (m.creases.get(k) !== 1) for (const h of links!.sides.get(k)!) seen.add(h.face);
      }
    }
    return unit(n);
  }
  const linear = (channel: number, gain: number) => Math.round(255 * Math.min(1, ((channel * gain) / 255) ** 2.2));
  let slot = 0,
    next = 0;
  const local = new Uint32Array(m.points.length);
  m.faces.forEach((f, id) => {
    if (!f) return;
    if (!names.has(f.material)) names.set(f.material, materials.push(f.material) - 1);
    const places = placesOf(f.v);
    if (places) uv!.set(places, slot * 2);
    for (const a of f.v) {
      local[a] = slot;
      const p = m.points[a]!,
        n = corner(a, id),
        t = m.tint.get(a);
      for (let i = 0; i < 3; i++) {
        position[slot * 3 + i] = p[i] * 0.001;
        shading[slot * 3 + i] = n[i];
        color[slot * 3 + i] = linear((f.color >> (16 - i * 8)) & 255, t?.[i] ?? 1);
      }
      material[slot] = names.get(f.material)!;
      pointIds[slot++] = a;
    }
    for (const tri of triangles(m, f.v)) {
      faceIds[next / 3] = id;
      for (const a of tri) index[next++] = local[a];
    }
  });
  return { position, normal: shading, color, material, materials, index, pointIds, faceIds, uv };
}
