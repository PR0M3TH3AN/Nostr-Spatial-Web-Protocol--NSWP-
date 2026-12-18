import type { Mark } from "./voxel/studio.js";
import { streets } from "./road-data.js";

// Red identifies the finish. Green is edge coverage, blue is paint and
// alpha is 255 on footways, otherwise a second finish (upper three bits)
// and its weight (lower five) at a junction. One mask for all streets.
export const roadSide = 512;
const step = 64000 / roadSide;
const cell = (v: number) => Math.max(0, Math.min(roadSide - 1, Math.floor((v + 32000) / step)));
export const address = (x: number, z: number) => 4 * (cell(x) + roadSide * cell(z));
const fade = (n: number) => Math.min(255, Math.max(0, Math.round(255 * (0.5 + n / step))));
// Inward shoulders leave the outside of a painted stroke untouched, so
// retracing with an eraser of the same size still removes the whole road.
function ease(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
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
  constructor(readonly half=32000){}
  // Cap the wide atlas at 1,280² texels. Keep old lane masks byte-identical.
  get side(){return this.half===32000?roadSide:1280;}
  private cell=(v:number)=>Math.max(0,Math.min(this.side-1,Math.floor((v+this.half)*this.side/(2*this.half))));
  version = 0;
  private saved = "";
  data?: Uint8Array;
  has(x: number, z: number) {
    return this.verge(x, z) === 0;
  }
  // Recipe mm. Hand-placed vegetation only avoids the solid road. Forest
  // scattering can use this continuous weight to thin the verge as well.
  verge(x: number, z: number) {
    if (!this.data || Math.abs(x) > this.half || Math.abs(z) > this.half) return 1;
    const coverage = this.data[4*(this.cell(x)+this.side*this.cell(z))+1];
    return 1 - ease(coverage / 210);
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
    const roadSide=this.side, step=this.half*2/roadSide, cell=this.cell;
    const size = roadSide ** 2;
    const pixels = (this.data ??= new Uint8Array(size * 4));
    pixels.fill(0);
    // Segment joins take the nearest centreline within this stroke. Keep
    // arc length continuous through the joins so dash spacing is stable.
    // Scratch space scales with the largest road footprint. Keep the
    // final GPU lane atlas and world-space dash coordinates unchanged.
    let dist=new Float32Array(0),along=new Float32Array(0),touched=new Uint32Array(0);
    for (const stroke of strokes) {
      const { radius, road } = stroke;
      const points = fair(stroke.points);
      let count = 0,
        path = 0;
      const width = radius + (road?.walk ?? 0);
      const finish = road ? streets.indexOf(road.surface) + 1 : 0;
      const sidewalk = streets.indexOf("sidewalk") + 1;
      const shoulder = step * 0.5 + (
        road?.walk ? Math.min(250, road.walk * 0.45) :
        road?.surface === "dirt" ? Math.min(875, radius * 0.36) :
        road?.surface === "gravel" ? Math.min(675, radius * 0.3) :
        Math.min(375, radius * 0.17)
      );
      const join = Math.min(625, radius * 0.4);
      // Erase fully inside the radius, then soften the exposed cut outside.
      const cut = road ? 0 : Math.min(375, radius * 0.3);
      const extent = width + step + cut;
      let left=roadSide,top=roadSide,right=0,bottom=0;
      for(const [x,z] of points){
        left=Math.min(left,cell(x-extent));right=Math.max(right,cell(x+extent));
        top=Math.min(top,cell(z-extent));bottom=Math.max(bottom,cell(z+extent));
      }
      const stride=right-left+1,needed=stride*(bottom-top+1);
      if(needed>dist.length){
        dist=new Float32Array(needed).fill(Infinity);
        along=new Float32Array(needed);
        touched=new Uint32Array(needed);
      }
      for (let i = points.length === 1 ? 0 : 1; i < points.length; i++) {
        const [x, z] = points[Math.max(0, i - 1)],
          [u, v] = points[i],
          dx = u - x,
          dz = v - z;
        const len = Math.hypot(dx, dz),
          endX = cell(Math.max(x, u) + extent),
          endZ = cell(Math.max(z, v) + extent);
        for (let j = cell(Math.min(z, v) - extent); j <= endZ; j++) {
          const b = (j + 0.5) * step - this.half - z;
          for (let k = cell(Math.min(x, u) - extent); k <= endX; k++) {
            const a = (k + 0.5) * step - this.half - x,
              t = len ? Math.max(0, Math.min(1, (a * dx + b * dz) / (len * len))) : 0;
            const d = (a - t * dx) ** 2 + (b - t * dz) ** 2,
              idx = (j-top)*stride+k-left;
            if (d >= extent ** 2 || d >= dist[idx]) continue;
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
          q = ((top+Math.floor(idx/stride))*roadSide+left+idx%stride)*4;
        dist[idx] = Infinity;
        const inset = width + step * 0.5 - d;
        const previous = pixels[q + 1];
        if (!road) {
          if (previous) {
            const remain = Math.round(255 * ease(-inset / cut));
            if (!remain) pixels.fill(0, q, q + 4);
            else pixels[q + 1] = Math.min(previous, remain);
          }
          continue;
        }
        const edge = Math.round(255 * ease(inset / shoulder));
        if (!edge) continue;
        const pavement = road.walk > 0 && d > radius;
        const lane = previous > 0 && pixels[q + 3] !== 255;
        // A through lane wins over a crossing footway in either order.
        if (pavement && lane) {
          if (edge > previous) {
            pixels[q + 3] = sidewalk * 32 + Math.round(31 * (1 - previous / edge));
            pixels[q + 1] = edge;
          }
          continue;
        }
        const intersection = lane && !pavement;
        // Keep the existing street at the very edge of the new lane and
        // transition to the new finish before its centre. Avoid carving a
        // transparent seam into two overlapping full-coverage surfaces.
        const keep = intersection ? 1 - ease((radius - d) / join) : 0;
        const mix = intersection ? keep * previous / Math.max(previous, edge) :
          previous > edge ? 1 - edge / previous : 0;
        const secondary = pixels[q] !== finish ? Math.round(mix * 31) : 0;
        const line = road.line;
        const at = along[idx];
        const stripe =
          !pavement &&
          !intersection &&
          at > step &&
          at < path - step &&
          line !== "None" &&
          (line !== "Dashed" || at % 3200 < 1750);
        pixels[q + 3] = pavement ? 255 : secondary ? pixels[q] * 32 + secondary : 0;
        pixels[q] = pavement ? sidewalk : finish;
        pixels[q + 1] = Math.max(edge, previous);
        pixels[q + 2] = stripe ? fade(90 - (line === "Double" ? Math.abs(d - Math.min(radius * 0.5, 220)) : d)) :
          Math.round(pixels[q + 2] * keep);
      }
    }
    return true;
  }
}
