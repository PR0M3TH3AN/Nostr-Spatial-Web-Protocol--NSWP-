import { expandFeature, type Feature, furEdge, type FurEdge } from "./features.js";
import { boolean, type BooleanOp } from "./boolean.js";
import { graft, sew, type Sew } from "./sew.js";
import {
  add,
  copy,
  dot,
  empty,
  edge,
  edges,
  ends,
  face,
  integer,
  label,
  length,
  mean,
  mix,
  mul,
  need,
  normal,
  num,
  point,
  product,
  prune,
  ring,
  rotation,
  select,
  selectedEdges,
  sub,
  topology,
  unit,
  vec,
  vertices,
  type Face,
  type Mesh,
  type Modifier,
  type Query,
  type Selection,
  type V,
} from "./core.js";
import { brush, type Stroke } from "./brush.js";
import { slide, detach, recalculate, grid } from "./seams.js";
import { checkedModifier, evaluate } from "./modifiers.js";

import { inlay, type Inlay, loft, wrap, type Loft } from "./loft.js";
export type Section = [number, V, V];
export type Command =
  | ["part", string, Command[]]
  | BooleanOp
  | Sew
  | Feature
  | FurEdge
  | ["graft", [string, "first" | "last"]]
  | Loft
  | Inlay
  | ["wrap", string, number, number]
  | ["snapTo", number | V]
  | ["brush", Stroke]
  | ["shape", number, Section[]]
  | ["box", V, V, V?]
  | ["select", Query]
  | ["name" | "collect", string]
  | ["move", V]
  | ["scale", V, V?]
  | ["turn", V, number, V?]
  | ["normal", number]
  | ["tint", V, number, V]
  | ["pull", V, number, V]
  | ["snap", number]
  | ["relax", number]
  | ["extrude", V, V?, [V, number]?]
  | ["inset", number]
  | ["bevel", number, number, number?]
  | ["slide", number, number]
  | ["split" | "recalculate"]
  | ["grid", number, number?]
  | ["knife", number, number, number, number]
  | ["individual", number]
  | ["path", V[]]
  | ["cut", number]
  | ["crease", number]
  | ["paint", number, string]
  | ["delete" | "flip" | "merge" | "fill" | "dissolve" | "apply"]
  | ["bridge", number?]
  | ["modifier", Modifier]
  | ["replace", number, Modifier | null];
const arity: Record<Command[0], number[]> = {
  boolean: [4],
  eye: [5, 6],
  hair: [4, 5, 6],
  paw: [4, 5, 6],
  dress: [6, 7],
  furEdge: [5],
  inlay: [6],
  graft: [2],
  sew: [3, 5],
  part: [3],
  loft: [4, 5],
  wrap: [4],
  slide: [3],
  split: [1],
  recalculate: [1],
  grid: [2, 3],
  knife: [5],
  individual: [2],
  path: [2],
  snapTo: [2],
  brush: [2],
  shape: [3],
  box: [3, 4],
  select: [2],
  collect: [2],
  name: [2],
  move: [2],
  scale: [2, 3],
  turn: [3, 4],
  normal: [2],
  tint: [4],
  pull: [4],
  snap: [2],
  relax: [2],
  extrude: [2, 3, 4],
  inset: [2],
  bevel: [3, 4],
  cut: [2],
  crease: [2],
  paint: [3],
  delete: [1],
  flip: [1],
  merge: [1],
  fill: [1],
  dissolve: [1],
  apply: [1],
  bridge: [1, 2],
  modifier: [2],
  replace: [3],
};
const base = { color: 0xada69c, material: "Clay" };
function box(m: Mesh, c: V, size: V, div: V = [1, 1, 1]) {
  vec(c);
  vec(size, 0.001);
  vec(div, 1, 256);
  for (const d of div) integer(d, 256, 1);
  const [x, y, z] = div;
  need(m.points.length + 2 * (x * y + y * z + x * z) + 2 <= 20000, "Box exceeds point limit");
  const slots = new Map<number, number>(),
    ids: number[] = [];
  for (let a = 0; a < 3; a++)
    for (const sign of [-1, 1]) {
      const b = (a + 1) % 3,
        d = (a + 2) % 3;
      function at(u: number, v: number) {
        const p: V = [0, 0, 0];
        p[a] = sign === 1 ? div[a] : 0;
        p[b] = u;
        p[d] = v;
        const key = (p[0] * 257 + p[1]) * 257 + p[2];
        if (!slots.has(key)) slots.set(key, point(m, p.map((n, i) => c[i] + (n / div[i] - 0.5) * size[i]) as V));
        return slots.get(key)!;
      }
      for (let u = 0; u < div[b]; u++)
        for (let v = 0; v < div[d]; v++) {
          const corners = [at(u, v), at(u + 1, v), at(u + 1, v + 1), at(u, v + 1)];
          ids.push(face(m, sign > 0 ? corners : corners.reverse(), base));
        }
    }
  m.selection = { kind: "face", ids };
}
function faces(m: Mesh) {
  need(m.selection.kind === "face" && m.selection.ids.length, "Select faces");
  return m.selection.ids;
}
function transform(m: Mesh, fn: (p: V, i: number) => V) {
  const ids = vertices(m);
  need(ids.length, "Select something first");
  for (const i of ids) m.points[i] = vec(fn(m.points[i]!, i));
}
function remap(m: Mesh, fn: (s: Selection) => Selection) {
  m.selection = fn(m.selection);
  for (const [k, s] of m.groups) m.groups.set(k, fn(s));
}
// A selected region owns only its perimeter walls. Keep its interior point
// IDs, move its cap faces in place, and leave the old rim for the neighbours.
function extrude(m: Mesh, delta: V, factors: V = [1, 1, 1], turn?: [V, number]) {
  vec(delta);
  vec(factors, 0.001, 100);
  if (turn !== undefined) need(Array.isArray(turn) && turn.length === 2);
  const rotate = turn ? rotation(...turn) : (p: V) => p;
  const ids = faces(m),
    rim = new Map<number, { a: number; b: number; style: Face }>();
  for (const id of ids) {
    const f = m.faces[id]!;
    f.v.forEach((a, j) => {
      const b = f.v[(j + 1) % f.v.length],
        e = edge(a, b);
      if (rim.has(e)) {
        need(rim.get(e)!.b === a, "Check winding");
        rim.delete(e);
      } else rim.set(e, { a, b, style: f });
    });
  }
  need(rim.size, "Select a region with a boundary");
  const selected = vertices(m),
    pivot = mean(m, selected),
    outer = new Set<number>();
  for (const { a } of rim.values()) {
    need(!outer.has(a), "Separate regions touching at a corner");
    outer.add(a);
  }
  const cap = new Map<number, number>();
  for (const i of selected) {
    const p = vec(add(add(pivot, delta), rotate(product(sub(m.points[i]!, pivot), factors))));
    if (outer.has(i)) {
      cap.set(i, point(m, p));
      if (m.tint.has(i)) m.tint.set(cap.get(i)!, m.tint.get(i)!);
    } else {
      m.points[i] = p;
      cap.set(i, i);
    }
  }
  for (const id of ids) {
    const f = m.faces[id]!;
    m.faces[id] = { ...f, v: f.v.map((i) => cap.get(i)!) };
  }
  for (const { a, b, style } of rim.values()) {
    face(m, [a, b, cap.get(b)!, cap.get(a)!], style);
    const w = m.creases.get(edge(a, b));
    if (w) m.creases.set(edge(cap.get(a)!, cap.get(b)!), w);
  }
}

function inset(m: Mesh, fraction: number) {
  num(fraction, 0.001, 0.999);
  for (const id of faces(m)) {
    const f = m.faces[id]!,
      c = mean(m, f.v),
      v = f.v.map((a) => point(m, mix(m.points[a]!, c, fraction)));
    f.v.forEach((a, i) => {
      if (m.tint.has(a)) m.tint.set(v[i], m.tint.get(a)!);
      const j = (i + 1) % v.length;
      face(m, [a, f.v[j], v[j], v[i]], f);
    });
    m.faces[id] = { ...f, v };
  }
}

// Round the lip of a cap with one outgoing edge per corner. Each arc is
// sampled on a superellipse. Keep its upper endpoint as the named cap.
function bevel(m: Mesh, width: number, segments: number, profile = 1) {
  num(width, 0.001);
  integer(segments, 16, 1);
  num(profile, 0.25, 2);
  const { star } = topology(m),
    used = new Set<number>();
  for (const id of faces(m)) {
    const f = m.faces[id]!,
      n = f.v.length;
    const corners = f.v.map((a, i) => {
      need(!used.has(a) && star[a].size === 3, "Choose separate caps with side walls");
      used.add(a);
      const prev = f.v[(i + n - 1) % n],
        next = f.v[(i + 1) % n];
      const out = [...star[a]].flatMap(ends).find((b) => b !== a && b !== prev && b !== next)!;
      const p = m.points[a]!,
        dirs = [prev, next, out].map((b) => sub(m.points[b]!, p));
      need(
        dirs.every((d) => length(d) > width * 2),
        "Bevel exceeds half edge",
      );
      const [u, v, w] = dirs.map(unit),
        k = width / Math.sqrt(1 - dot(u, v) ** 2);
      return { p, down: mul(w, width), inside: mul(add(u, v), k) };
    });
    let row = f.v;
    for (let j = 0; j <= segments; j++) {
      const angle = ((j / segments) * Math.PI) / 2;
      const next = corners.map(({ p, down, inside }, i) => {
        const q = vec(
          add(p, add(mul(down, 1 - Math.sin(angle) ** profile), mul(inside, 1 - Math.cos(angle) ** profile))),
        );
        if (j) {
          const id = point(m, q);
          if (m.tint.has(f.v[i])) m.tint.set(id, m.tint.get(f.v[i])!);
          return id;
        }
        m.points[row[i]] = q;
        return row[i];
      });
      if (j) row.forEach((a, i) => face(m, [a, row[(i + 1) % n], next[(i + 1) % n], next[i]], f));
      row = next;
    }
    m.faces[id] = { ...f, v: row };
  }
}
function cut(m: Mesh, fraction: number, knife?: [number, number, number]) {
  num(fraction, 0.001, 0.999);
  const t = topology(m),
    target = m.selection.ids[0];
  need(m.selection.ids.length === 1 && m.selection.kind === (knife ? "face" : "edge"), "Choose one element");
  if (knife) {
    const [a, b, w] = knife,
      es = edges(m.faces[target]!.v);
    need(a !== b && es.includes(a) && es.includes(b), "Choose two different edges of the face");
    num(w, 0.001, 0.999);
  }
  const pairs = knife ? new Map([knife[0], knife[1]].map((e) => [e, ends(e)])) : ring(m, t, target);
  const splits = new Map<number, number>();
  const touched = new Set<number>(),
    ids: number[] = [];
  for (const [e, [a, b]] of pairs) {
    const weight = knife && knife[1] === e ? knife[2] : fraction;
    const i = point(m, mix(m.points[a]!, m.points[b]!, weight));
    splits.set(e, i);
    if (m.tint.has(a) || m.tint.has(b))
      m.tint.set(i, mix(m.tint.get(a) ?? [1, 1, 1], m.tint.get(b) ?? [1, 1, 1], weight));
    for (const h of t.sides.get(e)!) touched.add(h.face);
    const w = m.creases.get(e);
    if (w) {
      m.creases.delete(e);
      m.creases.set(edge(a, i), w);
      m.creases.set(edge(i, b), w);
    }
  }
  const children = new Map<number, number>();
  for (const id of touched) {
    const f = m.faces[id]!,
      v = f.v,
      es = edges(v),
      k = es.findIndex((e) => splits.has(e));
    if (knife || v.length !== 4) {
      const row = v.flatMap((a, i) => (splits.has(es[i]) ? [a, splits.get(es[i])!] : [a]));
      if (knife && id === target) {
        const x = splits.get(knife[0])!,
          y = splits.get(knife[1])!;
        const a = row.indexOf(x),
          b = row.indexOf(y),
          l = Math.min(a, b),
          r = Math.max(a, b);
        m.faces[id] = { ...f, v: row.slice(l, r + 1) };
        children.set(id, face(m, row.slice(r).concat(row.slice(0, l + 1)), f));
        ids.push(edge(x, y));
      } else m.faces[id] = { ...f, v: row };
      continue;
    }
    need(!splits.has(es[(k + 1) % 4]), "Ring crosses itself");
    const [a, b, c, d] = v.map((_, i) => v[(i + k) % 4]),
      x = splits.get(es[k])!,
      y = splits.get(es[(k + 2) % 4])!;
    m.faces[id] = { ...f, v: [a, x, y, d] };
    children.set(id, face(m, [x, b, c, y], f));
    ids.push(edge(x, y));
  }
  need(ids.length, "Choose a quad ring");
  remap(m, (s) =>
    s.kind === "point"
      ? s
      : {
          ...s,
          ids: s.ids.flatMap((i) =>
            s.kind === "face"
              ? children.has(i)
                ? [i, children.get(i)!]
                : [i]
              : splits.has(i)
                ? ends(i).map((a) => edge(a, splits.get(i)!))
                : [i],
          ),
        },
  );
  m.selection = { kind: "edge", ids };
}

function boundaries(m: Mesh) {
  need(m.selection.kind === "edge", "Choose border edges");
  const t = topology(m),
    next = new Map<number, number>(),
    loops: number[][] = [];
  for (const id of m.selection.ids) {
    const hs = t.sides.get(id)!;
    need(hs.length === 1 && !next.has(hs[0].b), "Choose simple open borders");
    next.set(hs[0].b, hs[0].a);
  }
  while (next.size) {
    const start = next.keys().next().value!,
      v: number[] = [];
    let a = start;
    do {
      need(next.has(a), "Complete the loop");
      v.push(a);
      const b = next.get(a)!;
      next.delete(a);
      a = b;
    } while (a !== start);
    loops.push(v);
  }
  return loops;
}
function join(m: Mesh, bridge: boolean, offset = 0) {
  const loops = boundaries(m),
    ids: number[] = [];
  if (bridge) {
    const [a, b] = loops;
    need(loops.length === 2 && a.length === b.length, "Choose two equal borders");
    const n = a.length;
    integer(offset, n - 1);
    a.forEach((p, i) =>
      ids.push(face(m, [p, a[(i + 1) % n], b[(offset + n - i - 1) % n], b[(offset + n - i) % n]], base)),
    );
  } else {
    need(loops.length, "Choose a border");
    for (const v of loops) ids.push(face(m, v, base));
  }
  m.selection = { kind: "face", ids };
}
function merge(m: Mesh) {
  const ids = vertices(m),
    set = new Set(ids),
    target = ids[0];
  need(ids.length >= 2);
  m.points[target] = mean(m, ids);
  const to = (i: number) => (set.has(i) ? target : i);
  m.faces.forEach((f, i) => {
    if (!f || !f.v.some((a) => set.has(a))) return;
    const vs = f.v.map(to),
      v = vs.filter((a, j) => a !== vs[(j + 1) % vs.length]);
    need(new Set(v).size === v.length, "Merge would pinch a face");
    m.faces[i] = v.length < 3 ? null : { ...f, v };
  });
  const mapped = (e: number) => {
    const [a, b] = ends(e);
    return edge(to(a), to(b));
  };
  remap(m, (s) =>
    s.kind === "face" ? s : { ...s, ids: [...new Set(s.ids.map(s.kind === "point" ? to : mapped))] },
  );
  m.creases = new Map([...m.creases].map(([e, w]) => [mapped(e), w]));
  prune(m);
  need(m.points[target], "Merge would remove this part");
  m.selection = { kind: "point", ids: [target] };
}
function dissolve(m: Mesh) {
  need(m.selection.kind === "edge" && m.selection.ids.length === 1, "Choose a shared edge");
  const hs = topology(m).sides.get(m.selection.ids[0])!;
  need(hs.length === 2 && hs[0].a === hs[1].b, "Choose a shared edge with consistent winding");
  const v = hs.flatMap((h) => {
    const vs = m.faces[h.face]!.v;
    return vs.slice(h.slot + 1).concat(vs.slice(0, h.slot));
  });
  need(new Set(v).size === v.length, "Faces share multiple edges");
  const id = hs[0].face;
  m.faces[id] = { ...m.faces[id]!, v };
  m.faces[hs[1].face] = null;
  prune(m);
  m.selection = { kind: "face", ids: [id] };
}

// Piecewise lattice. Stations run from 0 to 1 across the selected bounds.
// Transverse scale is relative to the original centreline.
function shape(m: Mesh, a: number, rows: Section[]) {
  integer(a, 2);
  need(Array.isArray(rows) && rows.length >= 2 && rows.length <= 128);
  let last = -1;
  for (const row of rows) {
    need(Array.isArray(row) && row.length === 3 && num(row[0], 0, 1) > last);
    last = row[0];
    vec(row[1]);
    vec(row[2], 0.001, 100);
  }
  need(rows[0][0] === 0 && last === 1, "Include both ends");
  const ids = vertices(m),
    o = mean(m, ids);
  let lo = Infinity,
    hi = -Infinity;
  for (const i of ids) {
    const x = m.points[i]![a];
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  need(hi > lo, "Select more than one section");
  transform(m, (p) => {
    const t = (p[a] - lo) / (hi - lo);
    let j = 1;
    while (rows[j][0] < t) j++;
    const l = rows[j - 1],
      r = rows[j],
      w = (t - l[0]) / (r[0] - l[0]);
    const centre: V = [...o];
    centre[a] = p[a];
    return add(add(centre, product(sub(p, centre), mix(l[2], r[2], w))), mix(l[1], r[1], w));
  });
}

function step(m: Mesh, c: Command) {
  need(
    Array.isArray(c) && typeof c[0] === "string" && Object.hasOwn(arity, c[0]) && arity[c[0]].includes(c.length),
    "Unknown command or wrong number of values",
  );
  switch (c[0]) {
    case "brush":
      brush(m, c[1]);
      break;
    case "part": {
      const prefix = label(c[1]);
      need(
        Array.isArray(c[2]) && c[2].length <= 1024 && c[2].every((x) => Array.isArray(x) && x[0] !== "part"),
        "Use one level of parts",
      );
      const part = evaluate(new MeshDesk().preview(c[2]));
      const ids = part.points.map((p) => (p ? point(m, p) : -1));
      const faceIds = part.faces.map((f) =>
        f
          ? face(
              m,
              f.v.map((i) => ids[i]),
              f,
            )
          : -1,
      );
      const remap = (e: number) => {
        const [a, b] = ends(e);
        return edge(ids[a], ids[b]);
      };
      for (const [e, w] of part.creases) m.creases.set(remap(e), w);
      for (const [i, v] of part.tint) m.tint.set(ids[i], v);
      for (const [key, g] of part.groups) {
        const name = label(prefix + "/" + key);
        need(!m.groups.has(name), "Duplicate part group");
        m.groups.set(name, {
          kind: g.kind,
          ids: g.ids.map((i) => (g.kind === "point" ? ids[i] : g.kind === "face" ? faceIds[i] : remap(i))),
        });
      }
      m.selection = { kind: "face", ids: faceIds.filter((i) => i >= 0) };
      need(!m.groups.has(prefix) && m.groups.size < 128, "Use a fresh part name and at most 128 groups");
      m.groups.set(prefix, m.selection);
      break;
    }
    case "boolean":
      boolean(m, c);
      break;
    case "dress":
    case "hair":
    case "paw":
    case "eye": {
      const start = m.faces.length;
      for (const part of expandFeature(c)) step(m, part);
      m.selection = { kind: "face", ids: Array.from({ length: m.faces.length - start }, (_, i) => i + start) };
      break;
    }
    case "furEdge":
      furEdge(m, c);
      break;
    case "inlay":
      inlay(m, c);
      break;
    case "graft":
      graft(m, c[1]);
      break;
    case "sew":
      sew(m, c);
      break;
    case "loft":
      loft(m, c);
      break;
    case "wrap":
      wrap(m, c[1], c[2], c[3]);
      break;
    case "shape":
      shape(m, c[1], c[2]);
      break;
    case "box":
      box(m, c[1], c[2], c[3]);
      break;
    case "select":
      m.selection = select(m, c[1]);
      break;
    case "collect": {
      const key = label(c[1]),
        old = m.groups.get(key);
      need(old || m.groups.size < 128);
      need(!old || old.kind === m.selection.kind, "Use one selection type per group");
      m.groups.set(key, { kind: m.selection.kind, ids: [...new Set([...(old?.ids ?? []), ...m.selection.ids])] });
      break;
    }
    case "name":
      need(m.groups.size < 128 || m.groups.has(c[1]), "128 named groups maximum");
      m.groups.set(label(c[1]), m.selection);
      break;
    case "move": {
      const d = vec(c[1]);
      transform(m, (p) => add(p, d));
      break;
    }
    case "turn": {
      const rotate = rotation(c[1], c[2]),
        o = c[3] === undefined ? mean(m, vertices(m)) : vec(c[3]);
      transform(m, (p) => add(o, rotate(sub(p, o))));
      break;
    }
    case "scale": {
      const s = vec(c[1], 0.001, 100),
        o = c[2] === undefined ? mean(m, vertices(m)) : vec(c[2]);
      transform(m, (p) => add(o, product(sub(p, o), s)));
      break;
    }
    case "snapTo": {
      const target = typeof c[1] === "number" ? m.points[integer(c[1], m.points.length - 1)] : vec(c[1]);
      need(target, "Unknown point");
      const delta = sub(target, mean(m, vertices(m)));
      transform(m, (p) => add(p, delta));
      break;
    }
    case "snap": {
      const d = num(c[1], 0.001);
      transform(m, (p) => p.map((x) => Math.round(x / d) * d) as V);
      break;
    }
    case "tint": {
      const o = vec(c[1]),
        r = num(c[2], 0.001),
        rgb = vec(c[3], 0, 4);
      for (const i of vertices(m)) {
        const t = Math.max(0, 1 - length(sub(m.points[i]!, o)) / r);
        if (t) m.tint.set(i, mix(m.tint.get(i) ?? [1, 1, 1], rgb, t * t * (3 - 2 * t)));
      }
      break;
    }
    case "pull": {
      const o = vec(c[1]),
        r = num(c[2], 0.001),
        d = vec(c[3]);
      transform(m, (p) => {
        const t = Math.max(0, 1 - length(sub(p, o)) / r);
        return add(p, mul(d, t * t * (3 - 2 * t)));
      });
      break;
    }
    case "relax": {
      const t = topology(m),
        src = copy(m),
        w = num(c[1], 0, 1);
      transform(m, (p, i) =>
        mix(
          p,
          mean(
            src,
            [...t.star[i]].map((e) => ends(e).find((a) => a !== i)!),
          ),
          w,
        ),
      );
      break;
    }
    case "normal": {
      const ns = m.points.map((): V => [0, 0, 0]),
        d = num(c[1]);
      for (const f of m.faces)
        if (f) {
          const n = normal(m, f.v);
          for (const i of f.v) ns[i] = add(ns[i], n);
        }
      transform(m, (p, i) => add(p, mul(unit(ns[i]), d)));
      break;
    }
    case "extrude":
      extrude(m, c[1], c[2], c[3]);
      break;
    case "inset":
      inset(m, c[1]);
      break;
    case "bevel":
      bevel(m, c[1], c[2], c[3]);
      break;
    case "grid":
      grid(m, boundaries(m), c[1], c[2]);
      break;
    case "split":
      detach(m, faces(m));
      break;
    case "recalculate":
      recalculate(m);
      break;
    case "slide":
      slide(m, c[1], c[2]);
      break;
    case "knife":
      cut(m, c[2], [c[1], c[3], c[4]]);
      break;
    case "individual": {
      const ids = faces(m),
        w = num(c[1]);
      for (const id of ids) {
        m.selection = { kind: "face", ids: [id] };
        extrude(m, mul(normal(m, m.faces[id]!.v), w));
      }
      m.selection = { kind: "face", ids };
      break;
    }
    case "path":
      need(Array.isArray(c[1]) && c[1].length > 0 && c[1].length <= 128);
      for (const delta of c[1]) extrude(m, delta);
      break;
    case "cut":
      cut(m, c[1]);
      break;
    case "fill":
    case "bridge":
      join(m, c[0] === "bridge", c[1]);
      break;
    case "merge":
      merge(m);
      break;
    case "dissolve":
      dissolve(m);
      break;
    case "crease": {
      const w = num(c[1], 0, 1);
      for (const e of selectedEdges(m)) {
        if (w) m.creases.set(e, w);
        else m.creases.delete(e);
      }
      break;
    }
    case "paint": {
      const color = integer(c[1], 0xffffff),
        material = label(c[2]);
      for (const i of faces(m)) m.faces[i] = { ...m.faces[i]!, color, material };
      break;
    }
    case "flip":
      for (const i of faces(m)) {
        const f = m.faces[i]!;
        m.faces[i] = { ...f, v: f.v.slice().reverse() };
      }
      break;
    case "delete":
      for (const i of faces(m)) m.faces[i] = null;
      prune(m);
      break;
    case "modifier":
      need(m.modifiers.length < 8);
      m.modifiers.push(checkedModifier(c[1]));
      break;
    case "replace": {
      const i = integer(c[1], m.modifiers.length - 1);
      if (c[2] === null) m.modifiers.splice(i, 1);
      else m.modifiers[i] = checkedModifier(c[2]);
      break;
    }
    case "apply":
      Object.assign(m, evaluate(m));
      break;
  }
}

export class MeshDesk {
  private past: Mesh[] = [];
  private future: Mesh[] = [];
  private current: Mesh;
  constructor(initial: Mesh = empty()) {
    this.current = initial;
  }
  get state() {
    return this.current;
  }
  private execute(commands: Command[], log?: string[]) {
    need(Array.isArray(commands) && commands.length > 0 && commands.length <= 1024, "Use 1–1,024 commands");
    need(
      commands.reduce((n, c) => n + (c?.[0] === "part" ? c[2]?.length : 1), 0) <= 1024,
      "Use at most 1024 steps including parts",
    );
    const m = copy(this.current);
    for (const [i, c] of commands.entries()) {
      const n = m.points.length,
        k = m.faces.length,
        selected = m.selection.ids.length;
      try {
        step(m, c);
      } catch (e) {
        throw Error(`Step ${i + 1}: ${(e as Error).message}`);
      }
      log?.push(
        c[0] === "name"
          ? `group '${c[1]}' (${selected})`
          : `${c[0] === "extrude" ? "extruded " + selected + " faces" : c[0]}, ${m.points.length - n} new points, ${m.faces.length - k} new faces, ${m.selection.ids.length} selected`,
      );
    }
    return m;
  }
  preview(commands: Command[]) {
    return this.execute(commands);
  }
  run(commands: Command[], beforeCommit?: (draft: Mesh) => void) {
    const log: string[] = [],
      result = this.execute(commands, log);
    if (beforeCommit) beforeCommit(result);
    else if (result.modifiers.length) evaluate(result);
    this.past.push(this.current);
    if (this.past.length > 64) this.past.shift();
    this.current = result;
    this.future = [];
    return log;
  }
  undo() {
    if (!this.past.length) return false;
    this.future.push(this.current);
    this.current = this.past.pop()!;
    return true;
  }
  redo() {
    if (!this.future.length) return false;
    this.past.push(this.current);
    this.current = this.future.pop()!;
    return true;
  }
}
