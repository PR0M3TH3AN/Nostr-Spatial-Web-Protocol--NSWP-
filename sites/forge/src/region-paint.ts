import type { Mark } from "./voxel/studio.js";
import { extendMap, type MapBox } from "./terrain-footprint.js";

// Where each painted ground layer set holds (world format 1). One RGBA texel
// per cell: red, green and blue are the weights of sets 1, 2 and 3; the
// world's own rules take the rest. Regions are broad (a mountain, a canyon),
// so the cells are coarse: 50 cm on a 64 m map, 1 m on 320 m and 640 m maps.
// The shader breaks the edges up with the ground's own noise.
export function regionCell(half: number) {
  return half <= 32000 ? 500 : 1000;
}
const smooth = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
export class GroundRegions {
  constructor(readonly half = 32000) {}
  get cell() {
    return regionCell(this.half);
  }
  get side() {
    return Math.round((2 * this.half) / this.cell);
  }
  data?: Uint8Array;
  version = 0;
  footprint?:MapBox;
  private saved = "";
  /** Rasterise the region strokes in order. Returns whether anything changed. */
  update(marks?: Mark[]) {
    const strokes = marks?.filter((m) => m.kind === "region") ?? [];
    const key = JSON.stringify(strokes);
    if (key === this.saved) return false;
    this.saved = key;
    this.version++;
    this.footprint=undefined;
    if (!strokes.some((m) => m.set)) {
      this.data = undefined;
      return true;
    }
    const side = this.side,
      cell = this.cell,
      pixels = (this.data = new Uint8Array(side * side * 4));
    const best = new Float32Array(side * side);
    for (const m of strokes) {
      // Composite each stroke once, from the nearest point of its path, so
      // retracing a bend never builds up more than one stroke's weight.
      best.fill(Infinity);
      const touched: number[] = [];
      const r = m.radius,
        pts = m.points;
      for (let s = 0; s < pts.length; s++) {
        const [x, z] = pts[Math.max(0, s - 1)],
          [u, v] = pts[s],
          dx = u - x,
          dz = v - z,
          len2 = dx * dx + dz * dz;
        const i0 = Math.max(0, Math.floor((Math.min(x, u) - r + this.half) / cell)),
          i1 = Math.min(side - 1, Math.floor((Math.max(x, u) + r + this.half) / cell)),
          j0 = Math.max(0, Math.floor((Math.min(z, v) - r + this.half) / cell)),
          j1 = Math.min(side - 1, Math.floor((Math.max(z, v) + r + this.half) / cell));
        // Regional edges shift by up to .8 m with the shader's noise.
        this.footprint=extendMap(this.footprint,i0,j0,i1,j1,cell,this.half,800);
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const a = (i + 0.5) * cell - this.half - x,
              b = (j + 0.5) * cell - this.half - z,
              t = len2 ? Math.max(0, Math.min(1, (a * dx + b * dz) / len2)) : 0,
              d2 = (a - t * dx) ** 2 + (b - t * dz) ** 2;
            const k = i + j * side;
            if (d2 > r * r || d2 >= best[k]) continue;
            if (best[k] === Infinity) touched.push(k);
            best[k] = d2;
          }
      }
      // Softness is the share of the radius that fades out: 0 is a hard
      // edge, 100 fades from the centre line.
      const soft = Math.max(0.02, (m.softness ?? 50) / 100);
      for (const k of touched) {
        const w = smooth((1 - Math.sqrt(best[k]) / r) / soft),
          q = 4 * k;
        for (let c = 0; c < 3; c++) pixels[q + c] = Math.round(pixels[q + c] * (1 - w) + (m.set === c + 1 ? 255 * w : 0));
        pixels[q + 3] = 255;
      }
    }
    return true;
  }
  /** The weights of sets 1–3 at a point (mm), for tests and tools. */
  at(x: number, z: number): [number, number, number] {
    if (!this.data || Math.abs(x) >= this.half || Math.abs(z) >= this.half) return [0, 0, 0];
    const i = Math.floor((x + this.half) / this.cell),
      j = Math.floor((z + this.half) / this.cell),
      q = 4 * (i + j * this.side);
    return [this.data[q] / 255, this.data[q + 1] / 255, this.data[q + 2] / 255];
  }
}
