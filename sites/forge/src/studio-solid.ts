// Exact plane partition of orthogonal solids. No voxel resolution, sampled
// surface or tolerance joins. Only run while authoring, never in the renderer.
import { maxFaces } from "./studio-limits.js";
import { cage, validateCage, type Point, type Cage, type Op } from "./studio-cage.js";
import type { Part } from "./studio-model.js";
export const operations = ["Union", "Subtract", "Intersect"] as const;
export type Operation = (typeof operations)[number];
export type Solid = [Operation, Part, Part];

function planes(p: Part) {
  if (p.shape !== "Box" || p.yaw % 90 || p.tilt || p.nudge) throw Error("Choose two closed box meshes with quarter turns.");
  const { points, faces } = cage(p.shape, p.edits);
  const a = (p.yaw * Math.PI) / 180,
    c = Math.round(Math.cos(a)),
    s = Math.round(Math.sin(a));
  // Integer thousandths of mm also preserve half-mm faces on odd-width parts.
  const vertices = points.map(([x, y, z]) => [
    1000 * p.x + c * p.width * x + s * p.depth * z,
    1000 * p.y + p.height * y,
    1000 * p.z - s * p.width * x + c * p.depth * z,
  ]);
  const edges = new Map<number, number>();
  const cuts: number[][][] = [];
  for (const f of faces) {
    if (f.length !== 4) throw Error("Solids need rectangular faces.");
    const corners = f.map((i) => vertices[i]);
    const bounds = [0, 1, 2].map((i) => [Math.min(...corners.map((v) => v[i])), Math.max(...corners.map((v) => v[i]))]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (corners[i].filter((v, k) => v !== corners[j][k]).length !== 1)
        throw Error("Use axis-aligned box meshes. Skewed faces cannot be joined.");
      const k = f[i] * 256 + f[j];
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
    if (bounds[0][0] === bounds[0][1]) cuts.push(bounds);
  }
  for (const [k, count] of edges)
    if (count !== 1 || edges.get((k % 256) * 256 + (k >> 8)) !== 1)
      throw Error("Close open faces before using a boolean.");
  return {
    vertices,
    inside: ([x, y, z]: number[]) =>
      cuts.filter(([u, v, w]) => u[0] > x && v[0] < y && y < v[1] && w[0] < z && z < w[1]).length % 2 === 1,
  };
}
export function solid(kind: Operation, left: Part, right: Part): Part {
  const a = planes(left),
    b = planes(right);
  const axes = [0, 1, 2].map((i) =>
    Array.from(new Set([...a.vertices, ...b.vertices].map((p) => p[i]))).sort((u, v) => u - v),
  );
  const [nx, ny, nz] = axes.map((v) => v.length - 1);
  if (nx * ny * nz > 2048) throw Error("Too many mesh cuts. Simplify one part first.");
  const inside = new Set<string>();
  const cells: number[][] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const cell = [i, j, k],
          mid = cell.map((n, r) => (axes[r][n] + axes[r][n + 1]) / 2);
        const l = a.inside(mid),
          r = b.inside(mid);
        if (kind === "Union" ? l || r : kind === "Subtract" ? l && !r : l && r) {
          inside.add(cell.join());
          cells.push(cell);
        }
      }
  if (!cells.length) throw Error("Empty result. Adjust the overlap.");
  const result: Cage = { points: [], faces: [] },
    indices = new Map<string, number>();
  for (const cell of cells)
    for (let i = 0; i < 3; i++)
      for (const sign of [-1, 1]) {
        const other = cell.slice();
        other[i] += sign;
        if (inside.has(other.join())) continue;
        if (result.faces.length >= maxFaces) throw Error("Result exceeds " + maxFaces + " faces. Simplify a part first.");
        const face = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].map(([x, y]) => {
          const pos = cell.slice();
          if (sign === 1) pos[i]++;
          pos[(i + 1) % 3] += x;
          pos[(i + 2) % 3] += y;
          const key = pos.join();
          if (!indices.has(key)) indices.set(key, result.points.push(pos.map((n, r) => axes[r][n]) as Point) - 1);
          return indices.get(key)!;
        });
        result.faces.push(sign > 0 ? face : face.reverse());
      }
  const center: number[] = [],
    size: number[] = [];
  for (let k = 0; k < 3; k++) {
    const vals = result.points.map((p) => p[k]);
    const lo = Math.min(...vals),
      hi = Math.max(...vals);
    center.push(Math.round((lo + hi) / 2000) || 0);
    size.push(Math.max(1, Math.round((hi - lo) / 1000)));
    for (const p of result.points) p[k] = Math.round((p[k] - center[k] * 1000) / size[k]) || 0;
  }
  validateCage(result);
  const [width, height, depth] = size,
    [x, y, z] = center;
  const mesh: Op = ["Mesh", result.points.length, ...result.points.flat(), ...result.faces.flat()];
  return { ...left, name: kind, x, y, z, yaw: 0, width, height, depth, edits: [mesh] };
}
