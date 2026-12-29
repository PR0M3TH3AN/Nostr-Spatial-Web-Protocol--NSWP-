import {
  axis,
  dot,
  integer,
  length,
  mix,
  need,
  num,
  select,
  sub,
  vec,
  vertices,
  type Mesh,
  type V,
  type Query,
} from "./core.js";

export type Span = [number, V, V, number]; // bone, start, end, falloff in mm
export type WeightStep =
  | ["pin", Query, number]
  | ["ramp", Query, number, number, V, V, number]
  | ["fade", Query, number, V, V, number]
  | ["dab", Query, number, V, number, number]
  | ["diffuse", number, number]
  | ["reflect", 1 | -1, [number, number][]];
const clamp = (a: number) => Math.max(0, Math.min(1, a));
const smooth = (x: number) => x * x * (3 - 2 * x);

// Generate a field on the welded cage, then spread only along surface
// edges. All edits run before pruning to four influences or splitting seams.
export function bind(m: Mesh, bones: number, spans: Span[], steps: WeightStep[] = []) {
  integer(bones, 32, 1);
  const check = (j: number) => integer(j, bones - 1);
  need(
    Array.isArray(spans) && spans.length > 0 && spans.length <= 128 && Array.isArray(steps) && steps.length <= 512,
  );
  const n = m.points.length,
    field = new Float32Array(n * bones);
  for (const [id, a, b, r] of spans) {
    check(id);
    vec(a);
    vec(b);
    num(r, 0.001);
    const ab = sub(b, a),
      d = dot(ab, ab) || 1;
    m.points.forEach((p, i) => {
      if (!p) return;
      const t = clamp(dot(sub(p, a), ab) / d);
      const distance = length(sub(p, mix(a, b, t)));
      const slot = i * bones + id;
      field[slot] = Math.max(field[slot], 1 / (1 + (distance / r) ** 4));
    });
  }
  function normalize(i: number) {
    let total = 0;
    for (let j = 0; j < bones; j++) total += field[i * bones + j];
    if (total > 0) for (let j = 0; j < bones; j++) field[i * bones + j] /= total;
  }
  m.points.forEach((p, i) => {
    if (p) normalize(i);
  });
  for (const step of steps) {
    need(Array.isArray(step));
    if (step[0] === "diffuse") {
      const [, iterations, reach] = step;
      integer(iterations, 12, 1);
      num(reach, 0.001);
      const edges = new Map<number, number>();
      for (const f of m.faces)
        if (f)
          for (let j = 0; j < f.v.length; j++) {
            const a = f.v[j],
              b = f.v[(j + 1) % f.v.length];
            const w = Math.exp(-length(sub(m.points[a]!, m.points[b]!)) / reach);
            edges.set(a * n + b, w);
            edges.set(b * n + a, w);
          }
      for (let k = 0; k < iterations; k++) {
        const prev = field.slice();
        for (const [e, w] of edges) {
          const i = Math.floor(e / n) * bones,
            j = (e % n) * bones;
          for (let z = 0; z < bones; z++) field[i + z] += prev[j + z] * w;
        }
        for (let i = 0; i < n; i++) normalize(i);
      }
    } else if (step[0] === "reflect") {
      const [, side, pairs] = step;
      need((side === 1 || side === -1) && Array.isArray(pairs) && pairs.length <= 16);
      const map = Array.from({ length: bones }, (_, i) => i);
      for (const [a, b] of pairs) {
        check(a);
        check(b);
        need(a !== b && map[a] === a && map[b] === b);
        map[a] = b;
        map[b] = a;
      }
      const key = (x: number, y: number, z: number) => [x, y, z].map((v) => Math.round(v * 10000)).join(",");
      const left = new Map<string, number>();
      m.points.forEach((p, i) => {
        if (p && side * p[0] > 0) left.set(key(-p[0], p[1], p[2]), i);
      });
      m.points.forEach((p, i) => {
        if (!p || side * p[0] >= 0) return;
        const from = left.get(key(...p));
        if (from === undefined) return;
        for (let j = 0; j < bones; j++) field[i * bones + map[j]] = field[from * bones + j];
      });
    } else {
      const ids = vertices(m, select(m, step[1]));
      const a = check(step[2]);
      if (step[0] === "pin") {
        for (const i of ids) {
          field.fill(0, i * bones, (i + 1) * bones);
          field[i * bones + a] = 1;
        }
      } else if (step[0] === "ramp") {
        const b = check(step[3]),
          origin = vec(step[4]),
          dir = axis(step[5]),
          width = num(step[6], 0.001);
        need(a !== b);
        for (const i of ids) {
          const w = smooth(clamp(0.5 + (0.5 * dot(sub(m.points[i]!, origin), dir)) / width));
          field.fill(0, i * bones, (i + 1) * bones);
          field[i * bones + a] = 1 - w;
          field[i * bones + b] = w;
        }
      } else if (step[0] === "fade") {
        const at = vec(step[3]),
          dir = axis(step[4]),
          width = num(step[5], 0.001);
        for (const i of ids) {
          const t = smooth(clamp(0.5 + (0.5 * dot(sub(m.points[i]!, at), dir)) / width));
          for (let j = 0; j < bones; j++) field[i * bones + j] *= 1 - t;
          field[i * bones + a] += t;
        }
      } else {
        need(step[0] === "dab");
        const at = vec(step[3]),
          r = num(step[4], 0.001),
          pressure = num(step[5], 0, 1);
        for (const i of ids) {
          const t = pressure * smooth(clamp(1 - length(sub(m.points[i]!, at)) / r));
          for (let j = 0; j < bones; j++) field[i * bones + j] *= 1 - t;
          field[i * bones + a] += t;
        }
      }
    }
  }
  const joint = new Uint8Array(n * 4),
    weight = new Uint8Array(n * 4);
  m.points.forEach((p, i) => {
    if (!p) return;
    const w = field.subarray(i * bones, (i + 1) * bones);
    const top = Array.from({ length: bones }, (_, j) => j)
      .filter((j) => w[j] > 0)
      .sort((a, b) => w[b] - w[a])
      .slice(0, 4);
    const total = top.reduce((t, j) => t + w[j], 0);
    need(total > 0, "Unweighted point");
    let remaining = 255;
    for (const [k, j] of top.entries()) {
      const value = Math.floor((255 * w[j]) / total);
      joint[4 * i + k] = j;
      weight[4 * i + k] = value;
      remaining -= value;
    }
    weight[4 * i] += remaining;
  });
  return { joint, weight };
}
