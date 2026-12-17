// Part-local coordinates. One thousand units span the original part on each axis.
// Only the short, checked edit sequence is stored. No buffers, code or external URLs.
export type Point = [number, number, number];
export type Mode = "Face" | "Edge" | "Vertex";
export type Op =
  | [Mode, number, number, number, number]
  | ["Extrude" | "Inset" | "Bevel", number, number, number, number, number]
  | ["Cut" | "Delete" | "Flip", number];
export type Cage = { points: Point[]; faces: number[][] };
export const maxSteps = 48;
const bad = (): never => {
  throw Error("Invalid mesh edit. Try a smaller step or another selection.");
};
const round = (p: number[]) => p.map((v) => Math.round(v) || 0) as Point;
const minus = (a: Point, b: Point) => a.map((v, i) => v - b[i]) as Point;
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const key = (i: number, j: number) => Math.min(i, j) * 256 + Math.max(i, j);
export function elements(c: Cage, mode: Mode) {
  if (mode === "Face") return c.faces;
  if (mode === "Vertex") return c.points.map((_, i) => [i]);
  const pairs = new Map<number, number[]>();
  for (const f of c.faces)
    f.forEach((a, i) => {
      const b = f[(i + 1) % f.length];
      pairs.set(key(a, b), [a, b]);
    });
  return [...pairs.values()];
}
export function validateCage(c: Cage) {
  if (!c.faces.length || c.faces.length > 96 || c.points.length > 128)
    throw Error("Use 1–96 faces and up to 128 vertices per part.");
  const positions = new Set<string>();
  for (const p of c.points) {
    if (p.some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 2000) || positions.has(p.join())) bad();
    positions.add(p.join());
  }
  // Rendering and picking both split a quad across 0–2. Reject collapsed or folded pairs.
  for (const face of c.faces) {
    const [a, b, d, e] = face.map((i) => c.points[i]);
    const n = cross(minus(b, a), minus(d, a)),
      m = cross(minus(d, a), minus(e, a));
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] <= 0) bad();
  }
}
function cut(c: Cage, pair: number[]) {
  // Split the entire connected quad strip. Both sides of a seam share one midpoint.
  const cuts = new Map<number, number>();
  const split = (i: number, j: number) => {
    const k = key(i, j);
    if (!cuts.has(k)) cuts.set(k, c.points.push(round(c.points[i].map((x, a) => (x + c.points[j][a]) / 2))) - 1);
    return cuts.get(k)!;
  };
  split(pair[0], pair[1]);
  const touched = new Set<number>();
  const halves: number[][] = [];
  let change = true;
  while (change) {
    change = false;
    c.faces.forEach((face, id) => {
      if (touched.has(id)) return;
      const at = face.findIndex((v, i) => cuts.has(key(v, face[(i + 1) % 4])));
      if (at < 0) return;
      const [a, b, d, e] = face.map((_, i) => face[(i + at) % 4]);
      const x = split(a, b),
        y = split(d, e);
      c.faces[id] = [a, x, y, e];
      halves.push([x, b, d, y]);
      touched.add(id);
      change = true;
    });
  }
  c.faces.push(...halves);
}
function apply(c: Cage, op: Op) {
  if (
    !Array.isArray(op) ||
    !Number.isSafeInteger(op[1]) ||
    typeof op[0] !== "string" ||
    !op.slice(1).every((v) => Number.isSafeInteger(v) && Math.abs(Number(v)) <= 4000)
  )
    bad();
  const [kind, id] = op;
  if (kind === "Face" || kind === "Edge" || kind === "Vertex") {
    const group = elements(c, kind)[id];
    if (!group || op.length !== 5) bad();
    for (const i of group) c.points[i] = round(c.points[i].map((v, a) => v + Number(op[a + 2])));
    return;
  }
  if (kind === "Cut") {
    const pair = elements(c, "Edge")[id];
    if (!pair || op.length !== 2) bad();
    return cut(c, pair);
  }
  const face = c.faces[id];
  if (!face) bad();
  if (kind === "Flip" || kind === "Delete") {
    if (op.length !== 2) bad();
    if (kind === "Flip") face.reverse();
    else {
      c.faces.splice(id, 1);
      const used = new Set(c.faces.flat()),
        map: number[] = [];
      c.points = c.points.filter((_, i) => {
        if (!used.has(i)) return false;
        map.push(i);
        return true;
      });
      for (const f of c.faces) for (let i = 0; i < f.length; i++) f[i] = map.indexOf(f[i]);
    }
    return;
  }
  // Record the part dimensions at the time of the operation. If the creator
  // resizes it later, the whole edited shape scales with it.
  if (!["Extrude", "Inset", "Bevel"].includes(kind) || op.length !== 6) return bad();
  const [, , amount, w, h, d] = op;
  const size = [w, h, d];
  if (amount < 1 || amount > 100 || size.some((v) => v < 1 || v > 600)) bad();
  const mm = (id: number) => c.points[id].map((x, k) => (x * size[k]) / 1000) as Point;
  const local = (p: number[]) => round(p.map((x, k) => (x * 1000) / size[k]));
  const pts = face.map(mm);
  const normal = cross(minus(pts[2], pts[0]), minus(pts[3], pts[1]));
  const scale = amount / Math.hypot(...normal);
  const cap = pts.map((p, i) => {
    if (kind === "Extrude") return c.points.push(local(p.map((v, k) => v + normal[k] * scale))) - 1;
    const a = minus(pts[(i + 1) % 4], p),
      b = minus(pts[(i + 3) % 4], p);
    const x = amount / Math.hypot(...a),
      y = amount / Math.hypot(...b);
    if (Math.max(x, y) >= 0.5) throw Error("Set Distance below half the shortest edge.");
    return c.points.push(local(p.map((v, k) => v + a[k] * x + b[k] * y))) - 1;
  });
  if (kind === "Bevel") {
    // A corner needs a single outgoing edge. Trim along that edge, leaving
    // the inset face on its original plane, without raising a new rim.
    const edges = elements(c, "Edge");
    for (const [i, id] of face.entries()) {
      const exits = edges
        .filter((e) => e.includes(id))
        .flat()
        .filter((n) => !face.includes(n));
      if (exits.length !== 1) throw Error("Bevel a cap with four side walls. Extrude it first.");
      const dir = minus(mm(exits[0]), pts[i]),
        ratio = amount / Math.hypot(...dir);
      if (ratio >= 1 || Math.abs(dir.reduce((v, x, k) => v + x * normal[k], 0)) < 0.0001)
        throw Error("Use a smaller bevel on a face with deeper side walls.");
      c.points[id] = local(pts[i].map((v, k) => v + dir[k] * ratio));
    }
  }
  c.faces[id] = cap;
  face.forEach((a, i) => {
    const j = (i + 1) % 4;
    c.faces.push([a, face[j], cap[j], cap[i]]);
  });
}
export function cage(shape: string, ops: Op[] = []): Cage {
  if ((shape !== "Box" && shape !== "Plane") || !Array.isArray(ops) || ops.length > maxSteps) bad();
  const square = (z: number): Point[] => [
    [-500, -500, z],
    [500, -500, z],
    [500, 500, z],
    [-500, 500, z],
  ];
  // Match the face order of Three's untouched BoxGeometry, so a first pick is stable.
  const c: Cage =
    shape === "Box"
      ? {
          points: [...square(500), ...square(-500)],
          faces: [
            [1, 5, 6, 2],
            [4, 0, 3, 7],
            [3, 2, 6, 7],
            [4, 5, 1, 0],
            [0, 1, 2, 3],
            [5, 4, 7, 6],
          ],
        }
      : { points: square(0), faces: [[0, 1, 2, 3]] };
  for (const op of ops) {
    apply(c, op);
    validateCage(c);
  }
  return c;
}
