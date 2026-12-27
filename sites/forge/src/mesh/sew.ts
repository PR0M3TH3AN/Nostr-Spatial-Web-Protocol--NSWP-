import { dot, face, integer, label, mean, need, normal, sub, type Mesh } from "./core.js";
type Cap = [string, "first" | "last"];
export type Sew = ["sew", Cap, Cap] | ["sew", Cap, Cap, Cap, number];
const roll = (v: number[], k: number) => v.slice(k).concat(v.slice(0, k));
// Replace the end faces of two lofts, or fork one trunk onto two
// branches. Inner arcs face each other. Their connectors complete a
// single outer boundary. Choose cyclic alignment by total span cost.
export function sew(m: Mesh, c: Sew) {
  const ids: number[] = [];
  function take(cap: Cap) {
    need(Array.isArray(cap) && cap.length === 2 && (cap[1] === "first" || cap[1] === "last"));
    const group = m.groups.get(label(cap[0]));
    need(group?.kind === "face" && group.ids.length, "Name both ends");
    const id = group.ids.at(cap[1] === "first" ? 0 : -1)!;
    const f = m.faces[id];
    need(f && f.v.length <= 256, "Use distinct caps of at most 256 edges");
    m.faces[id] = null;
    return f;
  }
  const a = take(c[1]),
    b = take(c[2]);
  const dist = (i: number, j: number) => {
    const v = sub(m.points[i]!, m.points[j]!);
    return dot(v, v);
  };
  const emit = (v: number[]) => ids.push(face(m, v, a));
  let outer = b.v;
  if (c.length === 5) {
    const d = take(c[3]),
      n = b.v.length;
    const k = integer(c[4], n - 2, 1);
    need(d.v.length === n && dot(normal(m, b.v), normal(m, d.v)) > 0, "Use two parallel matching branch caps");
    const nearest = (v: number[], other: number[]) => {
      const target = mean(m, other);
      let best = Infinity,
        start = 0;
      for (let i = 0; i < n; i++) {
        const offset = sub(mean(m, roll(v, i).slice(0, k + 1)), target);
        if (dot(offset, offset) < best) {
          best = dot(offset, offset);
          start = i;
        }
      }
      return roll(v, start);
    };
    const x = nearest(b.v, d.v),
      y = nearest(d.v, b.v);
    for (let i = 0; i < k; i++) emit([x[i], x[i + 1], y[k - i - 1], y[k - i]]);
    outer = [...x.slice(k), x[0], ...y.slice(k), y[0]];
  }
  const left = a.v,
    right = outer.slice().reverse(),
    n = left.length,
    l = right.length;
  need(new Set([...left, ...right]).size === n + l, "Separate the ends first");
  // Monotone walk. Spread any necessary triangles over the longer loop.
  const count = Math.max(n, l),
    index = (i: number, len: number) => Math.round((i * len) / count) % len;
  let best = Infinity,
    offset = 0;
  for (let k = 0; k < l; k++) {
    let sum = 0;
    for (let i = 0; i < count; i++) sum += dist(left[index(i, n)], right[(k + index(i, l)) % l]);
    if (sum < best) {
      best = sum;
      offset = k;
    }
  }
  const aligned = roll(right, offset);
  for (let i = 0; i < count; i++) {
    const v = [left[index(i, n)], left[index(i + 1, n)], aligned[index(i + 1, l)], aligned[index(i, l)]];
    emit([...new Set(v)]);
  }
  for (const [name, g] of m.groups)
    if (g.kind === "face") m.groups.set(name, { kind: "face", ids: g.ids.filter((i) => m.faces[i]) });
  m.selection = { kind: "face", ids };
}

// Substitute a single oriented boundary for a disk, then bridge it to
// another end. No stored index depends on where the first section starts.
import { prune, topology } from "./core.js";
export function graft(m: Mesh, cap: Cap) {
  const patch = m.selection;
  need(patch.kind === "face" && patch.ids.length, "Select a patch first");
  const ids = new Set(patch.ids),
    next = new Map<number, number>();
  const neighbours = new Map<number, number[]>();
  const corners = new Set<number>();
  let edges = 0;
  for (const id of ids) neighbours.set(id, []);
  for (const hs of topology(m).sides.values()) {
    const used = hs.filter((h) => ids.has(h.face));
    if (!used.length) continue;
    need(hs.length === 2 && hs[0].a === hs[1].b, "Use a manifold patch");
    edges++;
    corners.add(hs[0].a);
    corners.add(hs[0].b);
    if (used.length === 2) {
      neighbours.get(hs[0].face)!.push(hs[1].face);
      neighbours.get(hs[1].face)!.push(hs[0].face);
    } else {
      const { a, b } = used[0];
      need(!next.has(a), "Patch touches itself");
      next.set(a, b);
    }
  }
  const reached = new Set([patch.ids[0]]);
  for (const i of reached) for (const j of neighbours.get(i)!) reached.add(j);
  need(reached.size === ids.size && corners.size - edges + ids.size === 1, "Select one connected disk");
  const rim: number[] = [];
  let current = next.keys().next().value;
  need(current !== undefined, "Missing rim");
  while (next.has(current)) {
    rim.push(current);
    const to: number = next.get(current)!;
    next.delete(current);
    current = to;
  }
  need(current === rim[0] && !next.size && rim.length >= 3, "Choose one disk");
  need(Array.isArray(cap), "Choose a cap");
  const style = m.faces[patch.ids[0]]!;
  const id = face(m, rim, style);
  const temp = "graft " + id;
  need(!m.groups.has(temp) && cap[0] !== temp, "Name collision");
  m.groups.set(temp, { kind: "face", ids: [id] });
  for (const i of ids) m.faces[i] = null;
  sew(m, ["sew", [temp, "first"], cap]);
  m.groups.delete(temp);
  prune(m);
}
