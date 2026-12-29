import { areaVector, cross, dot, length, need, normal, sub, topology, type Mesh } from "./core.js";

export function summary(m: Mesh) {
  return {
    points: m.points.filter(Boolean).length,
    faces: m.faces.filter(Boolean).length,
    triangles: m.faces.reduce((n, f) => n + (f ? f.v.length - 2 : 0), 0),
    groups: [...m.groups.keys()],
    selected: m.selection.ids.length,
    kind: m.selection.kind,
    modifiers: m.modifiers,
  };
}

// Project to the most stable plane. Clip concave polygons without changing
// editable vertices. Preserve the Studio's 0–2 diagonal on ordinary quads.
export function triangles(m: Mesh, ids: number[]): number[][] {
  const p = (i: number) => m.points[i]!;
  if (ids.length === 3) return [ids];
  const n = normal(m, ids);
  function side(a: number, b: number, c: number) {
    return dot(cross(sub(p(b), p(a)), sub(p(c), p(a))), n);
  }
  if (ids.length === 4) {
    const [a, b, c, d] = ids;
    if (side(a, b, c) > 0 && side(a, c, d) > 0)
      return [
        [a, b, c],
        [a, c, d],
      ];
    return [
      [a, b, d],
      [b, c, d],
    ];
  }
  const v = ids.slice(),
    out: number[][] = [];
  let budget = 2000000;
  while (v.length > 3) {
    const i = v.findIndex((b, j) => {
      const a = v[(j + v.length - 1) % v.length],
        c = v[(j + 1) % v.length];
      need(--budget > 0, "Split a complex polygon first");
      return (
        side(a, b, c) > 0 &&
        !v.some((d) => {
          need(--budget > 0, "Split a complex polygon first");
          return d !== a && d !== b && d !== c && side(a, b, d) >= 0 && side(b, c, d) >= 0 && side(c, a, d) >= 0;
        })
      );
    });
    need(i >= 0, "Cannot triangulate folded polygon");
    out.push([v[(i + v.length - 1) % v.length], v[i], v[(i + 1) % v.length]]);
    v.splice(i, 1);
  }
  return [...out, v];
}
export function check(m: Mesh) {
  const t = topology(m),
    border: number[] = [],
    nonManifold: number[] = [],
    winding: number[] = [],
    unused: number[] = [],
    poles: number[] = [],
    thin: number[] = [],
    folded: number[] = [];
  for (const [e, hs] of t.sides) {
    if (hs.length === 1) border.push(e);
    else if (hs.length > 2) nonManifold.push(e);
    else if (hs[0].a === hs[1].a) winding.push(e);
  }
  m.points.forEach((p, i) => {
    if (!p) return;
    if (!t.star[i].size) unused.push(i);
    else if (t.star[i].size !== 4 && [...t.star[i]].every((e) => t.sides.get(e)!.length === 2)) poles.push(i);
  });
  m.faces.forEach((f, i) => {
    if (!f) return;
    const n = areaVector(m, f.v);
    let perimeter = 0;
    f.v.forEach((a, j) => (perimeter += length(sub(m.points[a]!, m.points[f.v[(j + 1) % f.v.length]]!))));
    if (length(n) <= perimeter * perimeter * 0.0005) thin.push(i);
    try {
      const normals = triangles(m, f.v).map((v) => areaVector(m, v));
      if (normals.some((v) => dot(n, v) <= 0) || (normals.length === 2 && dot(normals[0], normals[1]) < 0))
        folded.push(i);
    } catch {
      folded.push(i);
    }
  });
  return { border, nonManifold, winding, unused, poles, thin, folded };
}
