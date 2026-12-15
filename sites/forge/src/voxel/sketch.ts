import { toPlan } from "./frame.js";
import type { Block, Brush, Finish } from "./studio.js";

// Control points are integer millimetres relative to the brush origin.
// The same contours feed the renderer, picking, clearance and foot support.
export type Point = [number, number];
export type Sketch = { points: Point[]; width?: number; entrance?: number; grades?: number[] };
export type Solid = { rim: Point[]; bottom: number; top: number; support: boolean; levels?: number[] };
export const MAX_KNOTS = 24;
export const MAX_SAMPLES = 256;
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export function nearest(a: Point, b: Point, p: Point) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1);
  return lerp(a, b, Math.max(0, Math.min(1, t)));
}
function meets(a: Point, b: Point, c: Point, d: Point) {
  for (const i of [0, 1])
    if (Math.max(a[i], b[i]) < Math.min(c[i], d[i]) || Math.max(c[i], d[i]) < Math.min(a[i], b[i])) return false;
  return cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;
}
export function contains(rim: Point[], x: number, z: number, radius = 0) {
  let inside = false;
  for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) {
    const a = rim[j],
      b = rim[i];
    if (a[1] > z !== b[1] > z && x < a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])) inside = !inside;
    if (!radius) continue;
    const u = b[0] - a[0],
      v = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)));
    if ((x - a[0] - u * t) ** 2 + (z - a[1] - v * t) ** 2 < radius * radius) return true;
  }
  return inside;
}
export function intersectRims(a: Point[], b: Point[]) {
  if (contains(a, ...b[0]) || contains(b, ...a[0])) return true;
  return a.some((p, i) => b.some((q, j) => meets(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
}

// Keep the largest deviations first. Endpoints are never lost. A closed plan
// uses the first point twice during simplification, once in storage.
export function simplify(samples: Point[], closed: boolean, tolerance: number) {
  const line = closed ? [...samples, samples[0]] : samples;
  if (line.length < 3) return samples.slice();
  const ids = [0, line.length - 1];
  while (ids.length < MAX_KNOTS + Number(closed)) {
    let best = tolerance,
      at = -1,
      insert = 0;
    for (let k = 1; k < ids.length; k++) {
      const a = ids[k - 1],
        b = ids[k];
      for (let i = a + 1; i < b; i++) {
        const d = distance(line[i], nearest(line[a], line[b], line[i]));
        if (d > best) {
          best = d;
          at = i;
          insert = k;
        }
      }
    }
    if (at < 0) break;
    ids.splice(insert, 0, at);
  }
  if (closed) ids.pop();
  return ids.map((i) => line[i]);
}

export function knots(b: Block): Point[] {
  return b.sketch!.points.map(([x, z]) => [b.x + x, b.z + z]);
}
export function worldPoint(b: Block, p: Point): Point {
  const q = toPlan(b.frame, ...p);
  return [q.x, q.z];
}
// A path can meet the door from either end. Only an unambiguous, level
// approach should choose a different wall for a newly traced room.
export function endpoints(b: Block) {
  const p = b.sketch!;
  return [0, p.points.length - 1].map((i, k) => {
    const [x, z] = worldPoint(b, [b.x + p.points[i][0], b.z + p.points[i][1]]);
    const y = b.y + b.h + (p.grades?.[k ? p.grades.length - 1 : 0] ?? 0);
    return { x, y, z };
  });
}
export function pathDoor(room: Block, blocks: Block[]) {
  const pts = knots(room);
  let edge: number | undefined;
  for (const path of blocks) {
    if (!path.sketch?.width) continue;
    for (const { x, y, z } of endpoints(path)) {
      if (Math.abs(y - room.y) > 250) continue;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length];
        if (distance(a, b) < 1500 + 2 * room.thickness) continue;
        const mid = worldPoint(room, lerp(a, b, 0.5));
        if (distance([x, z], mid) > 400) continue;
        if (edge !== undefined && edge !== i) return;
        edge = i;
      }
    }
  }
  return edge;
}
export function isStrip(b: Block) {
  return b.type === "wall" || b.sketch?.width !== undefined;
}
export function outline(points: Point[], width = 0) {
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1]);
  const pad = Math.ceil(width / 2);
  const x = Math.min(...xs) - pad,
    z = Math.min(...zs) - pad;
  return { x, z, w: Math.max(...xs) - x + pad, d: Math.max(...zs) - z + pad };
}
export function reshape(b: Block, points: Point[], width = b.sketch?.width): Block {
  const dims = outline(points, b.type === "wall" ? b.thickness : width);
  const sketch: Sketch = { points: points.map(([x, z]) => [x - dims.x, z - dims.z]) };
  if (width !== undefined) sketch.width = width;
  if (b.type === "room") {
    const lengths = points.map((p, i) => distance(p, points[(i + 1) % points.length]));
    sketch.entrance = b.sketch?.entrance ?? lengths.indexOf(Math.max(...lengths));
  }
  return { ...b, ...dims, sketch };
}
export function trace(
  type: Brush | "path",
  points: Point[],
  y: number,
  h: number,
  thickness: number,
  finish: Finish,
  width: number,
) {
  const path = type === "path";
  const b: Block = {
    type: path ? "floor" : type,
    finish,
    thickness,
    x: 0,
    z: 0,
    w: 0,
    d: 0,
    y: path ? y - 160 : type === "room" ? y + 50 : y,
    h: path ? 200 : type === "floor" ? thickness : h,
  };
  return reshape(b, points, path ? width : undefined);
}

// Two rounds of corner cutting round a hand stroke without overshooting its
// hull. Each cross section is shared by both segments of a continuous strip.
export function smooth(points: Point[]) {
  if (points.length < 3) return points;
  for (let pass = 0; pass < 2; pass++) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (i > 1) next.push(lerp(a, b, 0.25));
      if (i < points.length - 1) next.push(lerp(a, b, 0.75));
    }
    next.push(points[points.length - 1]);
    points = next;
  }
  return points;
}
function sides(line: Point[], width: number, closed: boolean) {
  const n = line.length;
  const normals = line.map((a, i): Point => {
    const b = line[(i + 1) % n],
      len = distance(a, b) || 1;
    return [(a[1] - b[1]) / len, (b[0] - a[0]) / len];
  });
  return line.map((p, i) => {
    const a = normals[!closed && i === 0 ? 0 : (i + n - 1) % n];
    const b = normals[!closed && i === n - 1 ? n - 2 : i];
    const f = width / 2 / Math.max(0.25, 1 + a[0] * b[0] + a[1] * b[1]);
    const x = (a[0] + b[0]) * f,
      z = (a[1] + b[1]) * f;
    return [
      [p[0] + x, p[1] + z],
      [p[0] - x, p[1] - z],
    ] as [Point, Point];
  });
}
// Bound the work for long trails and share samples between neighbouring spans.
export function rail(b: Block) {
  const line = smooth(knots(b));
  if (!b.sketch?.width) return line;
  let total = 0;
  for (let i = 1; i < line.length; i++) total += distance(line[i - 1], line[i]);
  const span = Math.max(750, total / 64);
  const sampled: Point[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const count = Math.max(1, Math.ceil(distance(line[i - 1], line[i]) / span));
    for (let j = 1; j < count; j++) sampled.push(lerp(line[i - 1], line[i], j / count));
    sampled.push(line[i]);
  }
  return sampled;
}
// Height of the nearest sampled cross section for each control bead.
export function knotHeights(b: Block) {
  const grades = b.sketch?.grades;
  const points = knots(b);
  if (!grades) return points.map(() => 0);
  const line = rail(b);
  return points.map((p) => {
    let index = 0;
    for (let i = 1; i < line.length; i++) if (distance(p, line[i]) < distance(p, line[index])) index = i;
    return grades[index];
  });
}
export type Ground = (x: number, z: number) => number;
export function fitTrail(b: Block, height: Ground) {
  if (!b.sketch?.width) return;
  const line = rail(b);
  const grades = sides(line, b.sketch.width, false).map(([l, r], i) => {
    const sample = (p: Point) => {
      const [x, z] = worldPoint(b, p);
      return height(Math.round(x), Math.round(z));
    };
    return Math.round(Math.max(sample(line[i]), sample(l), sample(r))) - b.y - 160;
  });
  if (grades.some((v) => v !== 0)) b.sketch.grades = grades;
  else delete b.sketch.grades;
}
export function solids(b: Block): Solid[] {
  const pts = knots(b),
    strip = isStrip(b),
    line = strip ? rail(b) : pts;
  const result: Solid[] = [];
  const add = (rim: Point[], bottom: number, top: number, support = false) => result.push({ rim, bottom, top, support });
  if (!strip) {
    if (b.type === "floor") {
      add(pts, b.y, b.y + b.h, true);
      return result;
    }
    add(pts, b.y - b.thickness, b.y, true);
  }
  const joints = sides(line, b.sketch!.width ?? b.thickness, !strip);
  for (let i = 0; i < line.length - Number(strip); i++) {
    const j = (i + 1) % line.length;
    const [a, c] = joints[i],
      [d, e] = joints[j];
    if (b.sketch!.entrance === i) {
      const start = line[i],
        end = line[j],
        len = distance(start, end);
      const u = lerp(start, end, 0.5 - 750 / len),
        v = lerp(start, end, 0.5 + 750 / len);
      const [[l, r], [m, n]] = sides([u, v], b.thickness, false);
      add([a, l, r, c], b.y, b.y + b.h);
      add([l, m, n, r], b.y + 2200, b.y + b.h);
      add([m, d, e, n], b.y, b.y + b.h);
    } else if (b.sketch!.grades) {
      const grades = b.sketch!.grades!,
        lo = b.y + Math.min(grades[i], grades[j]);
      const hi = b.y + b.h + Math.max(grades[i], grades[j]);
      const levels = [i, j, j, i].map((k) => b.y + b.h + grades[k]);
      result.push({ rim: [a, d, e, c], bottom: lo, top: hi, support: true, levels });
    } else add([a, d, e, c], b.y, b.y + b.h, b.type === "floor");
  }
  return result;
}

// Validate serverless imports before triangulation. Never accept geometry
// described only by its axis-aligned envelope.
export function validateSketch(b: Block): Sketch {
  const s = b.sketch!;
  if (!s || !Array.isArray(s.points) || s.points.length > MAX_KNOTS || s.points.length < (isStrip(b) ? 2 : 3))
    throw Error("Trace a longer shape.");
  if (s.width !== undefined && (b.type !== "floor" || !Number.isSafeInteger(s.width) || s.width < 400 || s.width > 6000))
    throw Error("Path width must be 0.4–6 m.");
  if (
    b.type === "room"
      ? !Number.isSafeInteger(s.entrance) || s.entrance! < 0 || s.entrance! >= s.points.length
      : s.entrance !== undefined
  )
    throw Error("Invalid entrance.");
  if ([b.door, b.steps, b.base, b.profile, b.windows, b.roof, b.trim].some((v) => v !== undefined))
    throw Error("Use a rectangular room for these fittings.");
  for (const p of s.points) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => Number.isSafeInteger(v) && v >= 0 && v <= 91000))
      throw Error("Invalid trace point.");
  }
  const line = knots(b),
    closed = !isStrip(b);
  const next = reshape(b, line);
  if (next.x !== b.x || next.z !== b.z || next.w !== b.w || next.d !== b.d) throw Error("Trace bounds changed.");
  if (s.grades !== undefined) {
    if (
      !s.width ||
      !Array.isArray(s.grades) ||
      s.grades.length !== rail(b).length ||
      !s.grades.every((v) => Number.isSafeInteger(v) && b.y + v >= -8000 && b.y + b.h + v <= 24000)
    )
      throw Error("Invalid trail elevation.");
    if (s.grades.some((v) => v !== 0)) next.sketch!.grades = s.grades.map((v) => v || 0);
  }
  const count = closed ? line.length : line.length - 1;
  let area = 0;
  for (let i = 0; i < count; i++) {
    const a = line[i],
      end = line[(i + 1) % line.length],
      len = distance(a, end);
    if (len < 100) throw Error("Leave more space between points.");
    if (i === s.entrance && len < 1500 + 2 * b.thickness) throw Error("Choose a longer wall for the door.");
    if (closed || i > 0) {
      const prev = line[(i + line.length - 1) % line.length];
      if (distance(prev, nearest(a, end, prev)) < 1 || distance(end, nearest(prev, a, end)) < 1)
        throw Error("Avoid folding a line back on itself.");
    }
    area += a[0] * end[1] - a[1] * end[0];
    for (let j = i + 2; j < count; j++) {
      if (closed && !i && j === count - 1) continue;
      if (meets(a, end, line[j], line[(j + 1) % line.length])) throw Error("Keep the outline from crossing itself.");
    }
  }
  if (closed && Math.abs(area) < (b.type === "room" ? 9000000 : 20000)) throw Error("Draw a larger floor plan.");
  for (const solid of solids(b)) {
    const rim = solid.rim;
    if (rim.length === 4 && (meets(rim[0], rim[1], rim[2], rim[3]) || meets(rim[1], rim[2], rim[3], rim[0])))
      throw Error("Widen that bend or narrow the stroke.");
    for (const p of rim)
      if (worldPoint(b, p).some((v) => !Number.isFinite(v) || Math.abs(v) > 32000.00001))
        throw Error("Keep the trace inside the map.");
  }
  if (b.type === "room" && b.y - b.thickness < -8000) throw Error("Raise the room floor.");
  return next.sketch!;
}
