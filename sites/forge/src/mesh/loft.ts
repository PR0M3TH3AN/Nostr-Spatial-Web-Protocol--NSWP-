import {
  add,
  axis,
  cross,
  dot,
  face,
  integer,
  length,
  mul,
  need,
  num,
  point,
  rotation,
  select,
  sub,
  unit,
  vertices,
  type Mesh,
  type V,
} from "./core.js";
import { PickIndex } from "./pick.js";

// X sections measure Y,Z. Y sections measure X,Z. Z sections measure X,Y.
// A rail follows the local tangent, keeping the previous section's first
// axis projected onto the next plane to avoid flips near vertical.
export type Station = [number, number, number, number, number, number?, number?];
export type Loft = ["loft", 0 | 1 | 2 | "rail", number, Station[], number?];
export function loft(m: Mesh, [, along, n, rows, power = 1]: Loft) {
  if (along !== "rail") integer(along, 2);
  integer(n, 96, 3);
  num(power, 0.25, 2);
  need(Array.isArray(rows) && rows.length >= 2 && rows.length <= 256);
  const centres = rows.map((r) => {
    need(Array.isArray(r) && r.length >= 5 && r.length <= 7);
    for (const x of r) {
      need(typeof x === "number");
      num(x);
    }
    num(r[3], 0.001);
    num(r[4], 0.001);
    return [r[0], r[1], r[2]] as V;
  });
  const last = rows.length - 1,
    ids: number[] = [];
  const style = { color: 0xada69c, material: "Clay" };
  const polygon = (v: number[]) => ids.push(face(m, v, style));
  let prev: number[] = [],
    guide: V = along === 0 ? [0, 1, 0] : [1, 0, 0];
  for (let i = 0; i <= last; i++) {
    const [, , , r, s, twist = 0, tilt = 0] = rows[i];
    const tangent: V =
      along === "rail"
        ? axis(sub(centres[Math.min(i + 1, last)], centres[Math.max(i - 1, 0)]))
        : along === 0
          ? [1, 0, 0]
          : along === 1
            ? [0, 1, 0]
            : [0, 0, 1];
    if (Math.abs(dot(tangent, guide)) > 0.999) guide = Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
    guide = unit(sub(guide, mul(tangent, dot(tangent, guide))));
    const u = rotation(tangent, twist)(guide),
      v = rotation(u, tilt)(cross(tangent, u));
    const row: number[] = [];
    const curve = (x: number) => (Math.abs(x) < 1e-10 ? 0 : Math.sign(x) * Math.abs(x) ** power);
    for (let j = 0; j < n; j++) {
      const t = (j * 2 * Math.PI) / n;
      row.push(point(m, add(centres[i], add(mul(u, r * curve(Math.cos(t))), mul(v, s * curve(Math.sin(t)))))));
    }
    if (i === 0) polygon(row.slice().reverse());
    else
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        polygon([prev[j], prev[k], row[k], row[j]]);
      }
    prev = row;
  }
  polygon(prev);
  if (along !== "rail" && centres[0][along] > centres[last][along]) {
    for (const i of ids) m.faces[i]!.v.reverse();
  }
  m.selection = { kind: "face", ids };
}

export function wrap(m: Mesh, name: string, gap: number, reach: number) {
  num(gap);
  num(reach, 0.001);
  const target = select(m, { group: name });
  need(target.kind === "face" && target.ids.length, "Name the surface first");
  const faces = new Set(target.ids);
  const source = { ...m, faces: m.faces.map((f, i) => (faces.has(i) ? f : null)) };
  const pick = new PickIndex(source);
  const pinned = new Set(vertices(m, target)),
    changes = new Map<number, V>();
  for (const i of vertices(m)) {
    if (pinned.has(i)) continue;
    const p = m.points[i]!,
      h = pick.touch(p, reach);
    if (!h) continue;
    const d = sub(p, h.at);
    if (length(d)) changes.set(i, add(h.at, mul(unit(d), gap)));
  }
  for (const [i, p] of changes) m.points[i] = p;
}
