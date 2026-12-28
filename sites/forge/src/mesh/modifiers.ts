import {
  add,
  copy,
  edge,
  edges,
  ends,
  face,
  integer,
  mean,
  mix,
  mul,
  need,
  point,
  prune,
  topology,
  type Mesh,
  type Modifier,
  type Selection,
  type V,
} from "./core.js";

import { placesOf, setPlaces } from "./places.js";

export function checkedModifier(mod: Modifier): Modifier {
  need(Array.isArray(mod) && mod.length === 2 && ["mirror", "smooth"].includes(mod[0]), "Unknown modifier");
  return [mod[0], integer(mod[1], mod[0] === "mirror" ? 2 : 3, mod[0] === "mirror" ? 0 : 1)];
}

// Retain the original side's groups. Centre-plane points are shared, centre
// caps removed. The input is a half, not an already closed two-sided model.
function mirror(src: Mesh, axis: number) {
  const m = copy(src);
  const ids = src.points.map((p, i) => {
    if (!p || p[axis] === 0) return i;
    const q: V = [...p];
    q[axis] *= -1;
    return point(m, q);
  });
  src.faces.forEach((f, i) => {
    if (!f) return;
    if (f.v.every((a) => a === ids[a])) m.faces[i] = null;
    else {
      const v = f.v.map((a) => ids[a]).reverse(),
        at = placesOf(f.v);
      if (at) setPlaces(v, v.flatMap((_, j) => at.slice(2 * (v.length - 1 - j)).slice(0, 2)));
      face(m, v, f);
    }
  });
  for (const [i, tint] of src.tint) m.tint.set(ids[i], tint);
  for (const [k, w] of src.creases) {
    const [a, b] = ends(k);
    m.creases.set(edge(ids[a], ids[b]), w);
  }
  prune(m);
  return m;
}

// Catmull-Clark. Smooth edge points average endpoints and adjacent face
// points. Boundaries use the same cubic rule as a crease of strength one.
function smooth(src: Mesh) {
  const m = copy(src),
    { star, sides } = topology(src);
  const count = src.faces.reduce((n, f) => n + Number(!!f), 0);
  need(src.points.length + count + sides.size <= 20000, "Subdivision exceeds 20,000 points");
  const centers = src.faces.map((f) => (f ? point(m, mean(src, f.v)) : -1));
  const splits = new Map<number, number>();
  m.creases.clear();
  const sharp = (e: number) => (sides.get(e)!.length === 1 ? 1 : (src.creases.get(e) ?? 0));
  for (const [e, hs] of sides) {
    need(hs.length <= 2, "Separate non-manifold edges before smoothing");
    const { a, b } = hs[0],
      mid = mix(src.points[a]!, src.points[b]!, 0.5);
    const p =
      hs.length === 1
        ? mid
        : mix(mid, mix(m.points[centers[hs[0].face]]!, m.points[centers[hs[1].face]]!, 0.5), 0.5 * (1 - sharp(e)));
    const id = point(m, p);
    splits.set(e, id);
    const w = src.creases.get(e);
    if (w) {
      m.creases.set(edge(a, id), w);
      m.creases.set(edge(b, id), w);
    }
  }
  src.points.forEach((p, i) => {
    if (!p || !star[i].size) return;
    const n = star[i].size,
      incident = new Set<number>(),
      hard: number[] = [];
    let sum: V = [0, 0, 0];
    for (const e of star[i]) {
      const hs = sides.get(e)!;
      for (const h of hs) incident.add(centers[h.face]);
      const { a, b } = hs[0];
      sum = add(sum, src.points[a === i ? b : a]!);
      if (sharp(e) > 0) hard.push(e);
    }
    // (F + 2R + (n-3)P) / n
    const soft = mul(add(add(mean(m, [...incident]), mul(sum, 1 / n)), mul(p, n - 2)), 1 / n);
    hard.sort((a, b) => sharp(b) - sharp(a));
    if (hard.length < 2) {
      m.points[i] = soft;
      return;
    }
    const neighbours = hard.slice(0, 2).map((e) => ends(e).find((a) => a !== i)!);
    const ridge = mix(p, mean(src, neighbours), 0.25);
    m.points[i] = mix(mix(soft, ridge, sharp(hard[1])), p, hard.length > 2 ? sharp(hard[2]) : 0);
  });
  if (src.tint.size) {
    const tint = (i: number): V => src.tint.get(i) ?? [1, 1, 1];
    for (const [e, i] of splits) {
      const [a, b] = ends(e);
      if (src.tint.has(a) || src.tint.has(b)) m.tint.set(i, mix(tint(a), tint(b), 0.5));
    }
    src.faces.forEach((f, i) => {
      if (f?.v.some((a) => src.tint.has(a)))
        m.tint.set(centers[i], mul(f.v.map(tint).reduce(add), 1 / f.v.length));
    });
  }
  const children: number[][] = [];
  src.faces.forEach((f, i) => {
    if (!f) return;
    const es = edges(f.v).map((e) => splits.get(e)!);
    children[i] = f.v.map((a, j) => {
      const v = [a, es[j], centers[i], es[(j + es.length - 1) % es.length]];
      if (j) return face(m, v, f);
      m.faces[i] = { ...f, v };
      return i;
    });
  });
  const expand = (s: Selection): Selection =>
    s.kind === "point"
      ? s
      : {
          kind: s.kind,
          ids: s.ids.flatMap((i) =>
            s.kind === "face"
              ? (children[i] ?? [])
              : splits.has(i)
                ? ends(i).map((a) => edge(a, splits.get(i)!))
                : [],
          ),
        };
  m.selection = expand(m.selection);
  for (const [name, s] of m.groups) m.groups.set(name, expand(s));
  return m;
}
export function evaluate(src: Mesh): Mesh {
  let m = src;
  for (const [kind, n] of src.modifiers) {
    if (kind === "mirror") m = mirror(m, n);
    else for (let i = 0; i < n; i++) m = smooth(m);
  }
  return { ...m, modifiers: [] };
}
