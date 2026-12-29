import {
  add,
  axis,
  dot,
  length,
  mean,
  mul,
  need,
  normal,
  num,
  sub,
  topology,
  unit,
  vec,
  vertices,
  type Mesh,
  type V,
} from "./core.js";

export type Stroke = {
  tool: "grab" | "smooth" | "clay" | "inflate" | "crease" | "flatten" | "pinch";
  at: V;
  direction: V;
  radius: number;
  pressure: number;
  mirror?: boolean;
};

// Evaluate against one snapshot. Even where the two stamps overlap, a
// point takes one stroke. Points on the symmetry plane stay on it.
export function brush(m: Mesh, s: Stroke) {
  need(s && ["grab", "smooth", "clay", "inflate", "crease", "flatten", "pinch"].includes(s.tool));
  need(s.mirror === undefined || typeof s.mirror === "boolean");
  const o = vec(s.at),
    r = num(s.radius, 0.001),
    w = num(s.pressure, 0, 1);
  const v = s.tool === "grab" ? vec(s.direction) : axis(s.direction);
  const connectivity = s.tool === "smooth" ? topology(m) : null;
  const normals = m.points.map((): V => [0, 0, 0]);
  if (s.tool === "inflate")
    for (const f of m.faces)
      if (f) {
        const n = normal(m, f.v);
        for (const a of f.v) normals[a] = add(normals[a], n);
      }
  const changes = new Map<number, V>();
  for (const a of vertices(m)) {
    const p = m.points[a]!;
    const flip = s.mirror && p[0] * o[0] < 0;
    const centre: V = flip ? [-o[0], o[1], o[2]] : o;
    const n: V = flip ? [-v[0], v[1], v[2]] : v;
    const delta = sub(p, centre),
      t = 1 - length(delta) / r;
    if (t <= 0) continue;
    const height = dot(n, delta),
      plane = mul(n, -height);
    let shift: V;
    switch (s.tool) {
      case "grab":
        shift = n;
        break;
      case "smooth": {
        const neighbours = [...connectivity!.star[a]].map((e) => {
          const { a: i, b: j } = connectivity!.sides.get(e)![0];
          return a === i ? j : i;
        });
        shift = sub(mean(m, neighbours), p);
        break;
      }
      case "inflate":
        shift = mul(unit(normals[a]), r * 0.18);
        break;
      case "clay":
        shift = mul(n, Math.max(0, r * 0.15 - height));
        break;
      case "flatten":
        shift = plane;
        break;
      case "pinch":
        shift = mul(add(delta, plane), -0.65);
        break;
      case "crease":
        shift = add(mul(add(delta, plane), -0.42), mul(n, -r * 0.14));
        break;
    }
    const q = add(p, mul(shift, w * t * t * (3 - 2 * t)));
    if (s.mirror && p[0] === 0) q[0] = 0;
    changes.set(a, vec(q));
  }
  for (const [i, q] of changes) m.points[i] = q;
}
