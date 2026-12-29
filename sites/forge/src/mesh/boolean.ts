import {
  cross,
  dot,
  face,
  length,
  mix,
  need,
  point,
  prune,
  select,
  sub,
  topology,
  unit,
  type Mesh,
  type V,
} from "./core.js";
import { triangles } from "./inspect.js";

type Corner = { p: V; t: V };
type Patch = { v: Corner[]; n: V; source: number };
type Plane = { n: V; o: V };
type Node = { plane: Plane; front?: Node; back?: Node };
export type BooleanOp = ["boolean", "join" | "cut" | "intersect", string, string];
const eps = 1e-6; // millimetres
// Plane partition on two closed shells. Each oriented face of A is clipped
// against B and vice versa. Boundary ownership breaks ties on shared planes.
export function boolean(m: Mesh, [, op, left, right]: BooleanOp) {
  need(["join", "cut", "intersect"].includes(op));
  const topo = topology(m);
  const consumed = new Set<number>();
  function shell(group: string) {
    const { kind, ids } = select(m, { group });
    need(kind === "face" && ids.length >= 4, "Name a closed set of faces");
    const inside = new Set(ids);
    const out: Patch[] = [];
    let volume = 0;
    for (const id of ids) {
      need(!consumed.has(id), "Select disjoint shells");
      consumed.add(id);
      const f = m.faces[id]!;
      for (const k of f.v)
        for (const edge of topo.star[k]) {
          const hs = topo.sides.get(edge)!;
          need(
            hs.length === 2 && hs[0].a !== hs[1].a && hs.every((h) => inside.has(h.face)),
            "Separate and close both operands",
          );
        }
      for (const tri of triangles(m, f.v)) {
        const v = tri.map((i): Corner => ({ p: m.points[i]!, t: m.tint.get(i) ?? [1, 1, 1] }));
        const [a, b, c] = v.map((x) => x.p);
        const n = cross(sub(b, a), sub(c, a));
        need(length(n) > eps, "Degenerate input triangle");
        volume += dot(n, a);
        out.push({ source: id, n: unit(n), v });
        need(out.length <= 4096, "Use at most 4096 triangles per operand");
      }
    }
    need(volume > eps, "Use outward winding");
    return out;
  }
  const A = shell(left),
    B = shell(right);
  let work = 4000000;
  const spend = (n: number) => need((work -= n) >= 0, "Boolean too complex. Split the operands first.");
  function partition(f: Patch, { n, o }: Plane, plus: Patch[], minus: Patch[]) {
    spend(f.v.length);
    const ds = f.v.map(({ p }) => dot(n, sub(p, o)));
    const high = ds.some((d) => d > eps),
      low = ds.some((d) => d < -eps);
    if (!high && !low) return true;
    if (!high) minus.push(f);
    else if (!low) plus.push(f);
    else {
      const a: Corner[] = [],
        b: Corner[] = [];
      f.v.forEach((v, i) => {
        const j = (i + 1) % ds.length;
        if (ds[i] >= -eps) a.push(v);
        if (ds[i] <= eps) b.push(v);
        if ((ds[i] > eps && ds[j] < -eps) || (ds[i] < -eps && ds[j] > eps)) {
          const t = ds[i] / (ds[i] - ds[j]),
            end = f.v[j];
          const q = { p: mix(v.p, end.p, t), t: mix(v.t, end.t, t) };
          a.push(q);
          b.push(q);
        }
      });
      plus.push({ ...f, v: a });
      minus.push({ ...f, v: b });
    }
    return false;
  }
  function tree(faces: Patch[], depth = 0): Node | undefined {
    if (!faces.length) return;
    need(depth < 512, "Too many planes");
    const ref = faces[faces.length >> 1];
    const plane = { n: ref.n, o: ref.v[0].p };
    const p: Patch[] = [],
      q: Patch[] = [];
    for (const f of faces) partition(f, plane, p, q);
    return { plane, front: tree(p, depth + 1), back: tree(q, depth + 1) };
  }
  const result: Patch[] = [];
  function trim(faces: Patch[], node: Node, first: boolean) {
    const inside = op === "intersect" || (!first && op === "cut");
    const p: Patch[] = [],
      q: Patch[] = [];
    for (const f of faces) {
      if (partition(f, node.plane, p, q)) {
        const same = dot(node.plane.n, f.n) > 0;
        // Trace the coincident face into the appropriate half-space.
        // Pretend the second shell is infinitesimally inset on ties.
        const front = first ? (op === "join" ? same : !same) : op !== "join";
        (front ? p : q).push(f);
      }
    }
    if (p.length && node.front) trim(p, node.front, first);
    else if (!inside) for (const f of p) result.push(f);
    if (q.length && node.back) trim(q, node.back, first);
    else if (inside) for (const f of q) result.push(f);
  }
  trim(A, tree(B)!, true);
  const split = result.length;
  trim(B, tree(A)!, false);
  if (op === "cut") for (let i = split; i < result.length; i++) result[i].v = result[i].v.slice().reverse();
  const weld = new Map<string, number>();
  const loops = result.map((f) =>
    f.v.map(({ p, t }) => {
      const key = p.map((x) => Math.round(x / eps)).join("/");
      let i = weld.get(key);
      if (i === undefined) {
        i = point(m, p);
        weld.set(key, i);
        if (t.some((x) => x !== 1)) m.tint.set(i, t);
      }
      return i;
    }),
  );
  // Insert all coplanar split points along neighbouring edges. Welding
  // positions alone would still leave T junctions after a partial cut.
  const all = [...weld.values()],
    selected: number[] = [],
    sources = new Map<number, number[]>();
  const sorted = [0, 1, 2].map((k) => all.slice().sort((a, b) => m.points[a]![k] - m.points[b]![k]));
  loops.forEach((loop, i) => {
    const v: number[] = [];
    loop.forEach((a, k) => {
      const b = loop[(k + 1) % loop.length],
        p = m.points[a]!,
        q = m.points[b]!,
        d = sub(q, p),
        den = dot(d, d);
      need(den > eps * eps, "Sliver in cut");
      const abs = d.map(Math.abs),
        axis = abs.indexOf(Math.max(...abs)),
        order = sorted[axis];
      const lo = Math.min(p[axis], q[axis]) - eps,
        hi = Math.max(p[axis], q[axis]) + eps;
      let l = 0,
        h = order.length;
      while (l < h) {
        const j = (l + h) >> 1;
        if (m.points[order[j]]![axis] < lo) l = j + 1;
        else h = j;
      }
      const extra: [number, number][] = [];
      for (; l < order.length; l++) {
        const j = order[l],
          r = m.points[j]!;
        if (r[axis] > hi) break;
        spend(1);
        if (j === a || j === b) continue;
        const t = dot(d, sub(r, p)) / den;
        if (t > 0 && t < 1 && length(sub(mix(p, q, t), r)) <= eps) extra.push([t, j]);
      }
      v.push(a, ...extra.sort(([x], [y]) => x - y).map((e) => e[1]));
    });
    need(new Set(v).size === v.length, "Degenerate cut loop");
    const source = result[i].source;
    const id = face(m, v, m.faces[source]!);
    triangles(m, v);
    if (!sources.has(source)) sources.set(source, []);
    sources.get(source)!.push(id);
    selected.push(id);
  });
  for (const i of consumed) m.faces[i] = null;
  for (const [name, g] of m.groups)
    if (g.kind === "face") m.groups.set(name, { kind: "face", ids: g.ids.flatMap((i) => sources.get(i) ?? [i]) });
  prune(m);
  const t = topology(m);
  for (const i of all)
    for (const e of t.star[i]) {
      const hs = t.sides.get(e)!;
      need(hs.length === 2 && hs[0].a !== hs[1].a, "Cut would leave an open or non-manifold edge");
    }
  m.selection = { kind: "face", ids: selected };
}
