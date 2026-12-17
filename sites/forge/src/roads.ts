import type { Mark } from "./voxel/studio.js";
import { streets } from "./road-data.js";

// Red identifies the finish. Green is edge coverage, blue is paint and
// alpha flags the footway. Rasterize once per changed path, never per eye.
export const roadSide = 512;
const step = 64000 / roadSide;
const cell = (v: number) => Math.max(0, Math.min(roadSide - 1, Math.floor((v + 32000) / step)));
export const address = (x: number, z: number) => 4 * (cell(x) + roadSide * cell(z));
const fade = (n: number) => Math.min(255, Math.max(0, Math.round(255 * (0.5 + n / step))));
// One pass removes small hand jitters without moving endpoints or expanding
// the stroke budget. Preserve long intentional straight segments.
export function fair(points: Mark["points"]) {
  return points.map(([x, z], i) => {
    const a = points[i - 1],
      b = points[i + 1];
    if (!a || !b) return [x, z];
    const dx = (a[0] + b[0] - 2 * x) * 0.25,
      dz = (a[1] + b[1] - 2 * z) * 0.25;
    const amount = Math.min(1, 200 / (Math.hypot(dx, dz) || 1));
    return [x + dx * amount, z + dz * amount];
  });
}
export class Roads {
  version = 0;
  private saved = "";
  data?: Uint8Array;
  has(x: number, z: number) {
    return (this.data?.[address(x, z) + 1] ?? 0) > 0;
  }
  update(marks?: Mark[]) {
    const strokes = marks?.filter((m) => m.kind === "road" || m.kind === "unroad") ?? [];
    const key = JSON.stringify(strokes);
    if (key === this.saved) return false;
    this.saved = key;
    this.version++;
    if (!strokes.some((m) => m.road)) {
      this.data = undefined;
      return true;
    }
    const size = roadSide ** 2;
    const pixels = (this.data ??= new Uint8Array(size * 4));
    pixels.fill(0);
    // Segment joins take the nearest centreline within this stroke. Keep
    // arc length continuous through the joins so dash spacing is stable.
    const dist = new Float32Array(size),
      along = new Float32Array(size),
      touched = new Uint32Array(size);
    dist.fill(Infinity);
    for (const stroke of strokes) {
      const { radius, road } = stroke;
      const points = fair(stroke.points);
      let count = 0,
        path = 0;
      const width = radius + (road?.walk ?? 0);
      for (let i = points.length === 1 ? 0 : 1; i < points.length; i++) {
        const [x, z] = points[Math.max(0, i - 1)],
          [u, v] = points[i],
          dx = u - x,
          dz = v - z;
        const len = Math.hypot(dx, dz),
          endX = cell(Math.max(x, u) + width + step),
          endZ = cell(Math.max(z, v) + width + step);
        for (let j = cell(Math.min(z, v) - width - step); j <= endZ; j++) {
          const b = (j + 0.5) * step - 32000 - z;
          for (let k = cell(Math.min(x, u) - width - step); k <= endX; k++) {
            const a = (k + 0.5) * step - 32000 - x,
              t = len ? Math.max(0, Math.min(1, (a * dx + b * dz) / (len * len))) : 0;
            const d = (a - t * dx) ** 2 + (b - t * dz) ** 2,
              idx = j * roadSide + k;
            if (d >= (width + step) ** 2 || d >= dist[idx]) continue;
            if (dist[idx] === Infinity) touched[count++] = idx;
            dist[idx] = d;
            along[idx] = path + t * len;
          }
        }
        path += len;
      }
      for (let i = 0; i < count; i++) {
        const idx = touched[i],
          d = Math.sqrt(dist[idx]),
          q = idx * 4;
        dist[idx] = Infinity;
        const edge = fade(width - d);
        if (!edge) continue;
        if (!road) {
          pixels.fill(0, q, q + 4);
          continue;
        }
        const pavement = road.walk > 0 && d > radius;
        const previous = pixels[q + 1] > 0;
        // A through lane wins over the other street's footway at a junction.
        if (pavement && previous && !pixels[q + 3]) continue;
        const intersection = previous && !pixels[q + 3] && !pavement;
        const line = road.line;
        const at = along[idx];
        const stripe =
          !pavement &&
          !intersection &&
          at > step &&
          at < path - step &&
          line !== "None" &&
          (line !== "Dashed" || at % 3200 < 1750);
        pixels[q] = streets.indexOf(pavement ? "sidewalk" : road.surface) + 1;
        pixels[q + 1] = Math.max(edge, pixels[q + 1]);
        pixels[q + 2] = stripe ? fade(90 - (line === "Double" ? Math.abs(d - Math.min(radius * 0.5, 220)) : d)) : 0;
        pixels[q + 3] = pavement ? 255 : 0;
      }
    }
    return true;
  }
}
