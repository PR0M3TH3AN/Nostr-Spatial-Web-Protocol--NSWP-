// Part-local coordinates. One thousand units span the original part on each axis.
// Only the short, checked edit sequence is stored. No buffers, code or external URLs.
import { readFurniture as furniture, playback } from "./studio-limits.js";
const { maxFaces, maxPoints, maxSide } = playback;
export type Point = [number, number, number];
export type Mode = "Face" | "Edge" | "Vertex";
export type Op =
  | ["Chamfer", number, number, number, number]
  | ["Mesh", number, ...number[]]
  | [Mode, number, number, number, number]
  | ["Move", number, number, number, ...number[]]
  | ["Merge", 0 | 1, ...number[]]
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
  if (!c.faces.length || c.faces.length > maxFaces || c.points.length > maxPoints)
    throw Error("Use 1–" + maxFaces + " faces and up to " + maxPoints + " vertices per part.");
  const positions = new Set<string>();
  for (const p of c.points) {
    if (p.some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 2000) || positions.has(p.join())) bad();
    positions.add(p.join());
  }
  // Rendering and picking both split a quad across 0–2. Reject collapsed or folded pairs.
  for (const face of c.faces) {
    if (face.length !== 3 && face.length !== 4) bad();
    const [a, b, d, e] = face.map((i) => c.points[i]);
    const n = cross(minus(b, a), minus(d, a)),
      m = face.length === 3 ? n : cross(minus(d, a), minus(e, a));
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
      if (touched.has(id) || face.length !== 4) return;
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
  // End the strip at a triangle, splitting it at every incoming midpoint.
  // This avoids hanging vertices, even where two cuts meet the same cap.
  c.faces.forEach((f, id) => {
    if (f.length !== 3) return;
    const triangles = [f];
    for (let j = 0; j < 3; j++) {
      const a = f[j],
        b = f[(j + 1) % 3],
        mid = cuts.get(key(a, b));
      if (mid === undefined) continue;
      const i = triangles.findIndex((t) => t.includes(a) && t.includes(b));
      const opposite = triangles[i].find((n) => n !== a && n !== b)!;
      triangles.splice(i, 1, [a, mid, opposite], [mid, b, opposite]);
    }
    c.faces[id] = triangles[0];
    halves.push(...triangles.slice(1));
  });
  c.faces.push(...halves);
}
function compactPoints(c: Cage) {
  const used = new Set(c.faces.flat());
  const map = new Map<number, number>();
  c.points = c.points.filter((_, i) => {
    if (!used.has(i)) return false;
    map.set(i, map.size);
    return true;
  });
  for (const face of c.faces) for (let i = 0; i < face.length; i++) face[i] = map.get(face[i])!;
}

// Check the link of the welded vertex. Its incident faces must form one
// open fan or one closed ring. Joining disjoint surfaces makes a pinch.
function merge(c: Cage, ids: number[], toLast: boolean) {
  const selected = new Set(ids),
    target = ids.at(-1)!;
  if (!toLast)
    c.points[target] = round([0, 1, 2].map((k) => ids.reduce((sum, i) => sum + c.points[i][k], 0) / ids.length));
  const links = new Map<number, number[]>(),
    seen = new Set<string>();
  const invalid = (): never => {
    throw Error("Choose neighboring vertices that leave a continuous surface.");
  };
  const link = (a: number, b: number) => {
    const list = links.get(a) ?? [];
    if (list.length >= 2) invalid();
    list.push(b);
    links.set(a, list);
  };
  const result: number[][] = [];
  for (const face of c.faces) {
    const joined = face.map((i) => (selected.has(i) ? target : i));
    const f = joined.filter((id, i) => id !== joined[(i + 1) % joined.length]);
    if (f.length < 3) continue;
    const signature = [...f].sort((a, b) => a - b).join();
    if (new Set(f).size !== f.length || seen.has(signature)) invalid();
    seen.add(signature);
    const at = f.indexOf(target);
    if (at >= 0) {
      const a = f[(at + f.length - 1) % f.length],
        b = f[(at + 1) % f.length];
      link(a, b);
      link(b, a);
    }
    result.push(f);
  }
  if (!links.size) invalid();
  const todo = [links.keys().next().value!],
    visited = new Set<number>();
  while (todo.length) {
    const i = todo.pop()!;
    if (visited.has(i)) continue;
    visited.add(i);
    todo.push(...links.get(i)!);
  }
  if (visited.size !== links.size) invalid();
  c.faces = result;
  compactPoints(c);
}

export function faceAt(c: Cage, triangle: number) {
  for (const [id, f] of c.faces.entries()) {
    triangle -= f.length - 2;
    if (triangle < 0) return id;
  }
  return -1;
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
  if (kind === "Move" || kind === "Merge") {
    const ids = op.slice(kind === "Move" ? 4 : 2) as number[];
    if (
      ids.length < 2 ||
      ids.length > c.points.length ||
      new Set(ids).size !== ids.length ||
      ids.some((i) => !c.points[i])
    )
      bad();
    if (kind === "Merge") {
      if (id !== 0 && id !== 1) bad();
      merge(c, ids, id === 1);
    } else for (const i of ids) c.points[i] = round(c.points[i].map((v, k) => v + Number(op[k + 1])));
    return;
  }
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
      compactPoints(c);
    }
    return;
  }
  // Record the part dimensions at the time of the operation. If the creator
  // resizes it later, the whole edited shape scales with it.
  if (!["Extrude", "Inset", "Bevel"].includes(kind) || op.length !== 6) return bad();
  const [, , amount, w, h, d] = op;
  const size = [w, h, d];
  if (amount < 1 || amount > 100 || size.some((v) => v < 1 || v > maxSide)) bad();
  const mm = (id: number) => c.points[id].map((x, k) => (x * size[k]) / 1000) as Point;
  const local = (p: number[]) => round(p.map((x, k) => (x * 1000) / size[k]));
  const pts = face.map(mm);
  const normal = cross(minus(pts[2], pts[0]), minus(pts[3] ?? pts[0], pts[1]));
  const scale = amount / Math.hypot(...normal);
  const cap = pts.map((p, i) => {
    if (kind === "Extrude") return c.points.push(local(p.map((v, k) => v + normal[k] * scale))) - 1;
    const a = minus(pts[(i + 1) % pts.length], p),
      b = minus(pts[(i + pts.length - 1) % pts.length], p);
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
      if (exits.length !== 1) throw Error("Bevel a cap with side walls. Extrude it first.");
      const dir = minus(mm(exits[0]), pts[i]),
        ratio = amount / Math.hypot(...dir);
      if (ratio >= 1 || Math.abs(dir.reduce((v, x, k) => v + x * normal[k], 0)) < 0.0001)
        throw Error("Use a smaller bevel on a face with deeper side walls.");
      c.points[id] = local(pts[i].map((v, k) => v + dir[k] * ratio));
    }
  }
  c.faces[id] = cap;
  face.forEach((a, i) => {
    const j = (i + 1) % face.length;
    c.faces.push([a, face[j], cap[j], cap[i]]);
  });
}
export function cage(shape: string, ops: Op[] = [], version?: { needs35: boolean; dense?: boolean }): Cage {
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
  for (const [i,op] of ops.entries()) {
    if (Array.isArray(op) && op[0] === "Chamfer") {
      if (!furniture || i || shape !== "Box" || op.length !== 5) bad();
      chamfer(c, op);
    } else if(Array.isArray(op)&&op[0]==="Mesh"){
      const n=op[1], first=2+3*n;
      if(i!==0||shape!=="Box"||!Number.isInteger(n)||n<4||n>maxPoints||
        op.length<=first||(op.length-first)%4||op.length-first>4*maxFaces||
        op.slice(first).some(v=>!Number.isInteger(v)||Number(v)<0||Number(v)>=n)) bad();
      c.points=Array.from({length:n},(_,j)=>op.slice(2+j*3,5+j*3) as Point);
      c.faces=Array.from({length:(op.length-first)/4},(_,j)=>op.slice(first+4*j,first+4*j+4) as number[]);
    }else apply(c, op);
    validateCage(c);
    // An older reader must replay every step, including cuts later undone by merges.
    if (version && (c.points.length > 128 || c.faces.length > 96)) version.dense = true;
    if (version && (c.points.length > 128 || c.faces.length > 96 || op[0] === "Chamfer" ||
        ((op[0] === "Extrude" || op[0] === "Inset" || op[0] === "Bevel") &&
          Math.max(op[3], op[4], op[5]) > 600))) version.needs35 = true;
  }
  return c;
}

// Cut all twelve edges at once. Three new points per original corner,
// one on each incident face. Pair opposite half-edges to close the strips.
function chamfer(c: Cage, [, mm, w, h, d]: Extract<Op, ["Chamfer", ...number[]]>) {
  const size = [w, h, d];
  if (!Number.isInteger(mm) || mm < 1 || mm > 100 ||
      size.some(n => !Number.isInteger(n) || n > maxSide || n <= 2 * mm))
    throw Error("Set Distance below half the shortest side.");
  const inset = size.map(n => Math.max(1, Math.round(1000 * mm / n)));
  const corners = c.points;
  c.points = corners.flatMap(p => size.map((_, axis) =>
    p.map((v, k) => k === axis ? v : v - Math.sign(v) * inset[k]) as Point));
  const strips = new Map<number, number[]>();
  const faces = c.faces.map((face, index) => {
    const axis = index >> 1;
    const cap = face.map(i => 3 * i + axis);
    face.forEach((a, i) => {
      const j = (i + 1) % 4, k = key(a, face[j]);
      if (!strips.has(k)) strips.set(k, []);
      strips.get(k)!.push(cap[j], cap[i]);
    });
    return cap;
  });
  corners.forEach(([x, y, z], i) => {
    const a = i * 3;
    faces.push(x * y * z > 0 ? [a, a + 1, a + 2] : [a, a + 2, a + 1]);
  });
  c.faces = [...faces, ...strips.values()];
}
