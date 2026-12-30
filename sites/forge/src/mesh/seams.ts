import {
  add,
  areaVector,
  dot,
  edge,
  edges,
  ends,
  face,
  integer,
  mix,
  need,
  num,
  point,
  prune,
  sub,
  topology,
  vertices,
  type Mesh,
} from "./core.js";

// A single guide chooses which side of the loop to approach. Propagate
// across neighbouring quads before moving anything, so winding cannot
// change the result halfway round a curved strip.
export function slide(m: Mesh, guide: number, amount: number) {
  const t = topology(m),
    sel = new Set(m.selection.ids);
  need(m.selection.kind === "edge" && sel.size > 0 && t.sides.has(guide), "Choose a loop and a neighbouring edge");
  num(amount, 0, 0.999);
  const group = new Set(vertices(m)),
    [a, b] = ends(guide);
  need(group.has(a) !== group.has(b), "Guide must leave the loop");
  const targets = new Map<number, number>([group.has(a) ? [a, b] : [b, a]]);
  for (const [i, j] of targets) {
    for (const h of t.sides.get(edge(i, j))!) {
      const v = m.faces[h.face]!.v;
      if (v.length !== 4) continue;
      const p = v[(h.slot + (i === h.a ? 3 : 2)) % 4],
        q = v[(h.slot + (i === h.a ? 2 : 3)) % 4];
      if (!sel.has(edge(i, p))) continue;
      need(!group.has(q) && (!targets.has(p) || targets.get(p) === q), "Ambiguous slide");
      targets.set(p, q);
    }
  }
  need(targets.size === group.size, "Choose one continuous strip of quads");
  for (const [i, j] of targets) m.points[i] = mix(m.points[i]!, m.points[j]!, amount);
}

export function detach(m: Mesh, ids: number[]) {
  const selected = new Set(ids),
    outside = new Set<number>(),
    copies = new Map<number, number>();
  m.faces.forEach((f, i) => {
    if (f && !selected.has(i)) for (const a of f.v) outside.add(a);
  });
  for (const a of vertices(m))
    if (outside.has(a)) {
      const id = point(m, m.points[a]!);
      copies.set(a, id);
      if (m.tint.has(a)) m.tint.set(id, m.tint.get(a)!);
    }
  need(copies.size, "Choose a patch with neighbours");
  for (const id of ids) {
    const f = m.faces[id]!,
      v = f.v.map((i) => copies.get(i) ?? i);
    edges(f.v).forEach((k, i) => {
      const w = m.creases.get(k);
      if (w) m.creases.set(edge(v[i], v[(i + 1) % v.length]), w);
    });
    m.faces[id] = { ...f, v };
  }
  prune(m);
}

// Orient each connected sheet by parity of the directed shared edges.
// For closed shells, positive signed volume chooses the exterior.
export function recalculate(m: Mesh) {
  const { sides } = topology(m),
    flips = new Map<number, boolean>();
  m.faces.forEach((f, id) => {
    if (!f || flips.has(id)) return;
    const component = new Set([id]);
    flips.set(id, false);
    let closed = true,
      volume = 0;
    for (const i of component) {
      const v = m.faces[i]!.v;
      volume += dot(m.points[v[0]]!, areaVector(m, v)) * (flips.get(i) ? -1 : 1);
      for (const e of edges(v)) {
        const hs = sides.get(e)!;
        if (hs.length === 1) {
          closed = false;
          continue;
        }
        need(hs.length === 2, "Separate non-manifold edges");
        const other = hs[0].face === i ? hs[1].face : hs[0].face;
        const flip = flips.get(i) !== (hs[0].a === hs[1].a);
        need(!flips.has(other) || flips.get(other) === flip, "Conflicting winding");
        component.add(other);
        flips.set(other, flip);
      }
    }
    for (const i of component)
      if (flips.get(i) !== (closed && volume < 0)) {
        const g = m.faces[i]!;
        m.faces[i] = { ...g, v: g.v.slice().reverse() };
      }
  });
}

// Coons patch interpolates all four border curves exactly, including
// slightly bowed ones. Offset sets the first corner of the rectangle.
export function grid(m: Mesh, loops: number[][], width: number, offset = 0) {
  need(loops.length === 1 && loops[0].length % 2 === 0, "Choose one even border");
  const n = loops[0].length;
  integer(offset, n - 1);
  integer(width, n / 2 - 1, 1);
  const height = n / 2 - width;
  need((width - 1) * (height - 1) + m.points.length <= 20000 && width * height + m.faces.length <= 40000);
  const at = (i: number) => loops[0][(i + offset) % n],
    p = (i: number) => m.points[at(i)]!;
  const rows: number[][] = [],
    ids: number[] = [];
  for (let y = 0; y <= height; y++) {
    const row: number[] = [];
    rows.push(row);
    for (let x = 0; x <= width; x++) {
      const u = x / width,
        v = y / height;
      if (!y) row.push(at(x));
      else if (!x) row.push(at(n - y));
      else if (x === width) row.push(at(width + y));
      else if (y === height) row.push(at(n - height - x));
      else {
        const across = mix(p(n - y), p(width + y), u),
          along = mix(p(x), p(n - height - x), v);
        const linear = mix(mix(p(0), p(width), u), mix(p(n - height), p(width + height), u), v);
        row.push(point(m, sub(add(across, along), linear)));
      }
      if (x && y)
        ids.push(
          face(m, [rows[y - 1][x - 1], rows[y - 1][x], row[x], row[x - 1]], { color: 0xada69c, material: "Clay" }),
        );
    }
  }
  m.selection = { kind: "face", ids };
}
