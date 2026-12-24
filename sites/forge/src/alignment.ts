import * as T from "three";
import { isStrip, knots, rail, worldPoint, type Point } from "./voxel/sketch.js";
import type { Block } from "./voxel/studio.js";

type Edge = { a: Point; b: Point; height: number; index: number; door: boolean; end: boolean; first: boolean; last: boolean };
export type Match = { x: number; z: number; height: number; name: string; edge?: Edge };

// Index the authored guides once per committed layout. No triangle scans,
// no per-eye rebuild. The hash covers short-range endpoint and edge queries.
export class Alignment {
  mode: "Hints" | "Magnet" | "Off" = "Hints";
  private readonly bins = new Map<number, Edge[]>();
  private readonly line = new T.BufferGeometry();
  private readonly positions = new T.BufferAttribute(new Float32Array(18), 3);
  readonly mesh = new T.LineSegments(
    this.line,
    new T.LineBasicMaterial({
      color: 0x91ffcf,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  label = "";
  private previous?: Edge;
  constructor() {
    this.line.setAttribute("position", this.positions);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
  }
  reset() {
    this.previous = undefined;
    this.mesh.visible = false;
    this.label = "";
  }
  rebuild(blocks: Block[]) {
    this.reset();
    this.bins.clear();
    blocks.forEach((b, index) => {
      const { x, z, w, d } = b;
      const wall = b.type === "wall",
        strip = !!b.sketch && isStrip(b);
      const points: Point[] = b.sketch
        ? strip
          ? rail(b)
          : knots(b)
        : !wall
          ? [
              [x, z],
              [x + w, z],
              [x + w, z + d],
              [x, z + d],
            ]
          : w >= d
            ? [
                [x, z + d / 2],
                [x + w, z + d / 2],
              ]
            : [
                [x + w / 2, z],
                [x + w / 2, z + d],
              ];
      const line = points.map((p) => worldPoint(b, p));
      for (let i = 0; i < line.length - Number(wall || strip); i++) {
        const a = line[i],
          q = line[(i + 1) % line.length];
        const edge: Edge = {
          a,
          b: q,
          door: b.type === "room" && !b.closed && (b.sketch ? b.sketch.entrance === i : (b.door ?? "+Z") === ["-Z", "+X", "+Z", "-X"][i]),
          height: b.type === "room" ? b.y - 50 : b.sketch?.width ? b.y + 160 + (b.sketch.grades?.[i] ?? 0) : b.y,
          index,
          end: wall || strip,
          first: i === 0,
          last: i === line.length - 2,
        };
        // Step along long diagonals instead of filling their bounding rectangles.
        const steps = Math.ceil(Math.max(Math.abs(q[0] - a[0]), Math.abs(q[1] - a[1])) / 1500) || 1;
        let last = Infinity;
        for (let j = 0; j <= steps; j++) {
          const key = this.key(a[0] + ((q[0] - a[0]) * j) / steps, a[1] + ((q[1] - a[1]) * j) / steps);
          if (key === last) continue;
          last = key;
          const cell = this.bins.get(key);
          if (cell) cell.push(edge);
          else this.bins.set(key, [edge]);
        }
      }
    });
  }
  private key(x: number, z: number) {
    return Math.floor(x / 3000) * 100 + Math.floor(z / 3000);
  }
  radius(scale: number) {
    return Math.min(420, Math.max(50, 10 / scale));
  }
  find(x: number, z: number, y: number, scale: number, skip = -1, start?: Point): Match | undefined {
    if (this.mode === "Off") return;
    const key = this.key(x, z),
      r = this.radius(scale);
    let score = Infinity,
      best: Match | undefined;
    const offer = (u: number, v: number, height: number, name: string, rank: number, edge?: Edge) => {
      const d = (x - u) ** 2 + (z - v) ** 2,
        sticky = edge && this.previous === edge;
      if (d > r * r * (sticky ? 1.6 : 1)) return;
      const value = rank * r * r * 2 + d * (sticky ? 0.65 : 1);
      if (value < score) {
        score = value;
        best = { x: Math.round(u), z: Math.round(v), height, name, edge };
      }
    };
    if (start && Math.hypot(x - start[0], z - start[1]) > r * 3) {
      offer(x, start[1], y, "Level", 3);
      offer(start[0], z, y, "In line", 3);
    }
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const cell = this.bins.get(key + i * 100 + j);
        if (!cell) continue;
        for (const edge of cell) {
          if (skip === edge.index) continue;
          const { a, b, height } = edge,
            u = b[0] - a[0],
            v = b[1] - a[1];
          const t = ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1);
          const end = t < 0.5 ? a : b;
          if (edge.door && Math.abs(y - height) <= 500) offer(a[0] + u / 2, a[1] + v / 2, height, "Door", -1, edge);
          if (Math.abs(y - height) > 500 && Math.hypot(end[0] - x, end[1] - z) > r) continue;
          if (!edge.end || (t < 0.5 ? edge.first : edge.last)) offer(...end, height, edge.end ? "End" : "Corner", 0, edge);
          if (!edge.door && u * u + v * v > r * r * 9) offer(a[0] + u / 2, a[1] + v / 2, height, "Middle", 1, edge);
          if (t > 0 && t < 1) offer(a[0] + u * t, a[1] + v * t, height, "Edge", 2, edge);
        }
      }
    return best;
  }
  show(m: Match | undefined, y: number, scale: number, start?: Point) {
    if (!m) {
      this.reset();
      return;
    }
    this.previous = m.edge;
    this.label = m.name;
    const r = (this.radius(scale) / 1000) * 0.85,
      x = m.x / 1000,
      z = m.z / 1000;
    const p = this.positions;
    p.setXYZ(0, x - r, y, z);
    p.setXYZ(1, x + r, y, z);
    p.setXYZ(2, x, y, z - r);
    p.setXYZ(3, x, y, z + r);
    const a = m.edge?.a ?? start,
      b = m.edge?.b ?? [m.x, m.z];
    if (a) {
      p.setXYZ(4, a[0] / 1000, y, a[1] / 1000);
      p.setXYZ(5, b[0] / 1000, y, b[1] / 1000);
    }
    p.needsUpdate = true;
    this.line.setDrawRange(0, a ? 6 : 4);
    this.mesh.visible = true;
  }
}
