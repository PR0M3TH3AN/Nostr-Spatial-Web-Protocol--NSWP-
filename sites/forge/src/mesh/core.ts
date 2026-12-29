// IDs are append-only slots. A version shares unmodified tuples, faces and
// selections with its parent. Replace them on write, including face winding.
export type V = [number, number, number];
export type Face = { v: number[]; color: number; material: string };
export type Selection = { kind: "point" | "edge" | "face"; ids: number[] };
export type Modifier = ["mirror", number] | ["smooth", number];
export type Mesh = {
  points: (V | null)[];
  faces: (Face | null)[];
  selection: Selection;
  groups: Map<string, Selection>;
  tint: Map<number, V>;
  creases: Map<number, number>;
  modifiers: Modifier[];
};
export function empty(): Mesh {
  return {
    points: [],
    faces: [],
    selection: { kind: "face", ids: [] },
    groups: new Map(),
    tint: new Map(),
    creases: new Map(),
    modifiers: [],
  };
}
export function copy(m: Mesh): Mesh {
  return {
    ...m,
    points: m.points.slice(),
    faces: m.faces.slice(),
    groups: new Map(m.groups),
    tint: new Map(m.tint),
    creases: new Map(m.creases),
    modifiers: m.modifiers.slice(),
  };
}
export function need(ok: unknown, message = "Invalid mesh value"): asserts ok {
  if (!ok) throw Error(message);
}
export function num(n: number, min = -100000, max = 100000) {
  need(Number.isFinite(n) && n >= min && n <= max, `Expected a number in [${min}, ${max}]`);
  return n;
}
export function integer(n: number, max: number, min = 0) {
  need(Number.isSafeInteger(n));
  return num(n, min, max);
}
export function label(s: string) {
  need(typeof s === "string" && s.trim() && s.length <= 64 && !/[\x00-\x1f]/.test(s), "Use a short name");
  return s;
}
export function vec(v: V, min = -100000, max = 100000) {
  need(Array.isArray(v) && v.length === 3);
  for (const x of v) num(x, min, max);
  return v;
}
export const add = ([x, y, z]: V, [a, b, c]: V): V => [x + a, y + b, z + c];
export const sub = ([x, y, z]: V, [a, b, c]: V): V => [x - a, y - b, z - c];
export const mul = ([x, y, z]: V, k: number): V => [x * k, y * k, z * k];
export const product = ([x, y, z]: V, [a, b, c]: V): V => [x * a, y * b, z * c];
export const dot = ([x, y, z]: V, [a, b, c]: V) => x * a + y * b + z * c;
export const cross = ([x, y, z]: V, [a, b, c]: V): V => [y * c - z * b, z * a - x * c, x * b - y * a];
export const length = (v: V) => Math.sqrt(dot(v, v));
export const unit = (v: V) => mul(v, 1 / (length(v) || 1));
export const mix = (a: V, b: V, t: number) => add(a, mul(sub(b, a), t));
export function axis(v: V) {
  need(length(vec(v)) > 1e-9, "Choose a direction");
  return unit(v);
}
export function rotation(v: V, degrees: number) {
  const a = axis(v),
    r = (num(degrees) * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return (p: V) => add(add(mul(p, c), mul(cross(a, p), s)), mul(a, (1 - c) * dot(a, p)));
}
export function mean(m: Mesh, ids: number[]): V {
  need(ids.length, "Select something first");
  let x = 0,
    y = 0,
    z = 0;
  for (const i of ids) {
    const p = m.points[i]!;
    x += p[0];
    y += p[1];
    z += p[2];
  }
  return [x / ids.length, y / ids.length, z / ids.length];
}
export function areaVector(m: Mesh, v: number[]): V {
  let n: V = [0, 0, 0];
  const o = m.points[v[0]]!;
  for (let i = 2; i < v.length; i++) n = add(n, cross(sub(m.points[v[i - 1]]!, o), sub(m.points[v[i]]!, o)));
  return n;
}
export function normal(m: Mesh, v: number[]) {
  return unit(areaVector(m, v));
}
export function point(m: Mesh, p: V) {
  need(m.points.length < 20000, "20,000 cage point slots used");
  return m.points.push(vec(p)) - 1;
}
export function face(m: Mesh, v: number[], style: Pick<Face, "material" | "color">) {
  need(m.faces.length < 40000, "40,000 face slots used");
  return m.faces.push({ ...style, v }) - 1;
}
export const edge = (a: number, b: number) => Math.min(a, b) * 65536 + Math.max(a, b);
export const ends = (e: number) => [Math.floor(e / 65536), e % 65536];
export function edges(v: number[]) {
  return v.map((a, i) => edge(a, v[(i + 1) % v.length]));
}
export interface Half {
  a: number;
  b: number;
  face: number;
  slot: number;
}
export function topology(m: Mesh) {
  const sides = new Map<number, Half[]>(),
    star = m.points.map(() => new Set<number>());
  m.faces.forEach((f, id) =>
    f?.v.forEach((a, slot) => {
      const b = f.v[(slot + 1) % f.v.length],
        e = edge(a, b);
      const h = { a, b, face: id, slot },
        list = sides.get(e);
      if (list) list.push(h);
      else sides.set(e, [h]);
      star[a].add(e);
      star[b].add(e);
    }),
  );
  return { sides, star };
}
export type Topology = ReturnType<typeof topology>;

// Carry orientation as well as identity. A slide at .2 must stay on the
// same side even where the next face lists its corners in reverse order.
export function ring(m: Mesh, t: Topology, seed: number) {
  need(t.sides.has(seed), "Pick an edge");
  const pairs = new Map([[seed, ends(seed)]]);
  for (const [e, [a]] of pairs) {
    for (const h of t.sides.get(e)!) {
      const v = m.faces[h.face]!.v;
      if (v.length !== 4) continue;
      const c = v[(h.slot + 2) % 4],
        d = v[(h.slot + 3) % 4],
        op = edge(c, d);
      if (!pairs.has(op)) pairs.set(op, h.a === a ? [d, c] : [c, d]);
    }
  }
  return pairs;
}
export function loop(m: Mesh, t: Topology, seed: number) {
  need(t.sides.has(seed), "Pick an edge");
  const result = new Set([seed]);
  for (const e of result)
    for (const i of ends(e)) {
      const fan = t.star[i],
        border = t.sides.get(e)!.length === 1;
      if (!border && fan.size !== 4) continue;
      const adjacent = new Set(t.sides.get(e)!.map((h) => h.face));
      const next = [...fan].filter(
        (k) =>
          k !== e &&
          (border
            ? t.sides.get(k)!.length === 1
            : t.sides.get(k)!.length === 2 && t.sides.get(k)!.every((h) => !adjacent.has(h.face))),
      );
      if (next.length === 1) result.add(next[0]);
    }
  return [...result];
}
export function vertices(m: Mesh, s = m.selection) {
  if (s.kind === "point") return s.ids;
  const set = new Set<number>();
  for (const i of s.ids) for (const j of s.kind === "face" ? m.faces[i]!.v : ends(i)) set.add(j);
  return [...set];
}
export function selectedEdges(m: Mesh, s = m.selection) {
  need(s.kind !== "point", "Select edges or faces");
  return s.kind === "edge" ? s.ids : [...new Set(s.ids.flatMap((i) => edges(m.faces[i]!.v)))];
}
export type Query = {
  around?: number;
  grow?: number;
  bounds?: [V, V];
  kind?: Selection["kind"];
  ids?: number[];
  group?: string;
  facing?: V;
  within?: [V, number];
  material?: string;
  border?: boolean;
  side?: 1 | -1;
  loop?: number;
  ring?: number;
};
export function prune(m: Mesh) {
  const t = topology(m);
  m.points.forEach((p, i) => {
    if (p && !t.star[i].size) m.points[i] = null;
  });
  for (const i of m.tint.keys()) if (!m.points[i]) m.tint.delete(i);
  for (const e of m.creases.keys()) if (!t.sides.has(e)) m.creases.delete(e);
  const retain = (s: Selection) => ({
    ...s,
    ids: s.ids.filter((i) => (s.kind === "face" ? m.faces[i] : s.kind === "point" ? m.points[i] : t.sides.has(i))),
  });
  m.selection = retain(m.selection);
  for (const [k, s] of m.groups) m.groups.set(k, retain(s));
}

export function select(m: Mesh, q: Query): Selection {
  need(
    q &&
      typeof q === "object" &&
      !Array.isArray(q) &&
      Object.keys(q).every((k) =>
        [
          "around",
          "grow",
          "bounds",
          "kind",
          "ids",
          "group",
          "facing",
          "within",
          "material",
          "border",
          "side",
          "loop",
          "ring",
        ].includes(k),
      ),
    "Unknown selection filter",
  );
  let group = q.group === undefined ? undefined : m.groups.get(label(q.group));
  need(q.group === undefined || group, "No such group");
  const chain = q.loop !== undefined || q.ring !== undefined || q.around !== undefined;
  const kind = q.kind ?? (chain ? "edge" : (group?.kind ?? "face"));
  need(["point", "edge", "face"].includes(kind) && (!chain || kind === "edge") && (!group || group.kind === kind));
  need([q.loop, q.ring, q.around].filter((e) => e !== undefined).length <= 1);
  const t = kind === "edge" || q.border !== undefined ? topology(m) : undefined;
  if (q.grow !== undefined) {
    need(group && kind === "face", "Grow a named face selection");
    const count = integer(q.grow, 32, 1),
      connectivity = topology(m);
    let frontier = group.ids;
    const seen = new Set(frontier);
    for (let step = 0; step < count; step++) {
      const next: number[] = [];
      for (const f of frontier)
        for (const e of edges(m.faces[f]!.v))
          for (const h of connectivity.sides.get(e)!)
            if (!seen.has(h.face)) {
              seen.add(h.face);
              next.push(h.face);
            }
      frontier = next;
    }
    group = { kind: "face", ids: [...seen] };
  }
  const direction = q.facing === undefined ? undefined : axis(q.facing);
  need(kind === "face" || (!direction && q.material === undefined), "Use faces for material or direction");
  if (q.material !== undefined) label(q.material);
  if (q.side !== undefined) need(q.side === 1 || q.side === -1);
  if (q.border !== undefined) need(typeof q.border === "boolean");
  if (q.bounds !== undefined) {
    need(Array.isArray(q.bounds) && q.bounds.length === 2);
    vec(q.bounds[0]);
    vec(q.bounds[1]);
  }
  if (q.within !== undefined) {
    need(Array.isArray(q.within) && q.within.length === 2);
    vec(q.within[0]);
    num(q.within[1], 0);
  }
  let chainIds =
    q.loop !== undefined
      ? new Set(loop(m, t!, q.loop))
      : q.ring !== undefined
        ? new Set(ring(m, t!, q.ring).keys())
        : undefined;
  if (q.around !== undefined) {
    const a = integer(q.around, m.points.length - 1);
    need(m.points[a], "Unknown point");
    const incident = new Set<number>();
    for (const e of t!.star[a]) for (const h of t!.sides.get(e)!) incident.add(h.face);
    chainIds = new Set<number>();
    for (const id of incident)
      for (const e of edges(m.faces[id]!.v)) {
        if (ends(e).includes(a)) continue;
        if (!chainIds.delete(e)) chainIds.add(e);
      }
  }
  const slots = kind === "face" ? m.faces : m.points;
  const has = (id: number) => (kind === "edge" ? t!.sides.has(id) : !!slots[id]);
  if (q.ids !== undefined)
    need(
      Array.isArray(q.ids) && q.ids.length <= 120000 && q.ids.every((i) => Number.isInteger(i) && has(i)),
      "Unknown element",
    );
  const member = group && q.ids ? new Set(group.ids) : undefined;
  const candidates =
    q.ids ?? group?.ids ?? (chainIds ? [...chainIds] : kind === "edge" ? [...t!.sides.keys()] : [...slots.keys()]);
  const ids = [...new Set(candidates)].filter((id) => {
    if (!has(id) || (member && !member.has(id)) || (chainIds && !chainIds.has(id))) return false;
    const v = kind === "face" ? m.faces[id]!.v : kind === "edge" ? ends(id) : [id];
    if (direction && dot(normal(m, v), direction) < 0.70710678) return false;
    if (q.material !== undefined && m.faces[id]!.material !== q.material) return false;
    if (q.side !== undefined && mean(m, v)[0] * q.side <= 0) return false;
    if (q.bounds && mean(m, v).some((x, i) => x < q.bounds![0][i] || x > q.bounds![1][i])) return false;
    if (q.within && length(sub(mean(m, v), q.within[0])) > q.within[1]) return false;
    if (q.border !== undefined) {
      const es = kind === "edge" ? [id] : kind === "point" ? [...t!.star[id]] : edges(v);
      if (es.some((e) => t!.sides.get(e)!.length === 1) !== q.border) return false;
    }
    return true;
  });
  return { kind, ids };
}
