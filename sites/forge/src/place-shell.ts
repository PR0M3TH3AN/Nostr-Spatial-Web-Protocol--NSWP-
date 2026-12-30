// Rooms with free outlines (`sketch`) as finished light has to know them. Their walls are no boxes that stand along the axes, so they get no
// sheet of their own: they are lit by the air before them (`closeAir` in place-job.ts). But they stop a lamp's light by their real
// shape, and throw light back as boxes that follow them.
import type { Blockout } from "./blockout.js";
import { solids, worldPoint, type Point } from "./voxel/sketch.js";

/** `boxes`: rows of eight, as in room-depth.ts, with a color each. */
export type PlaceShell = { triangles: Float32Array; boxes: Float32Array; colors: Uint32Array };
/** A floor or a roof throws light back in squares this wide, m. */
const tile = .5;

const within = (rim: readonly Point[], x: number, z: number) => {
  let odd = false;
  rim.forEach(([ax, az], i) => { const [bx, bz] = rim[(i + 1) % rim.length]!; if (az > z !== bz > z && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd; });
  return odd;
};

export function placeShell(b: Pick<Blockout, "sketches" | "state">, color: (block: number) => number): PlaceShell | undefined {
  const triangles: number[] = [], boxes: number[] = [], colors: number[] = [];
  if (!b.state.blocks.some((block) => block.sketch)) return undefined;
  b.sketches.facets((p, q, r) => triangles.push(...p.toArray(), ...q.toArray(), ...r.toArray()));
  if (!triangles.length) return undefined;
  b.state.blocks.forEach((block, index) => {
    if (!block.sketch) return;
    const put = (row: number[]) => { boxes.push(...row); colors.push(color(index)); };
    for (const s of solids(block)) {
      if (s.role === "trim" || s.role === "band") continue;
      const rim = s.rim.map((p) => worldPoint(block, p).map((v) => v / 1000) as Point), lo = (s.levels ? Math.min(...s.levels) - block.h : s.bottom) / 1000, hi = (s.levels ? Math.max(...s.levels) : s.top) / 1000;
      const x = rim.map((p) => p[0]), z = rim.map((p) => p[1]), y = (lo + hi) / 2, h = (hi - lo) / 2;
      // Along its longest side: a stretch of wall is a box that is turned.
      let long = 0, cos = 1, sin = 0;
      rim.forEach(([ax, az], i) => { const [bx, bz] = rim[(i + 1) % rim.length]!, far = Math.hypot(bx - ax, bz - az); if (far > long) { long = far; cos = (bx - ax) / far; sin = -(bz - az) / far; } });
      const u = rim.map((p) => cos * p[0] - sin * p[1]), v = rim.map((p) => sin * p[0] + cos * p[1]), mid = (l: number[]) => (Math.min(...l) + Math.max(...l)) / 2, half = (l: number[]) => (Math.max(...l) - Math.min(...l)) / 2;
      if (rim.length < 5 && Math.min(half(u), half(v)) < tile) { put([cos * mid(u) + sin * mid(v), y, -sin * mid(u) + cos * mid(v), half(u), h, half(v), cos, sin]); continue; }
      for (let i = Math.min(...x); i < Math.max(...x); i += tile) for (let k = Math.min(...z); k < Math.max(...z); k += tile) if (within(rim, i + tile / 2, k + tile / 2)) put([i + tile / 2, y, k + tile / 2, tile / 2, h, tile / 2, 1, 0]);
    }
  });
  return { triangles: new Float32Array(triangles), boxes: new Float32Array(boxes), colors: new Uint32Array(colors) };
}
