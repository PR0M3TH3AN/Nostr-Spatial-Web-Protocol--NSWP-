import type { Mark } from "./voxel/studio.js";
import { streets } from "./road-data.js";
import { extendMap, type MapBox } from "./terrain-footprint.js";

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
  get side(){return this.half===32000?roadSide:this.half/125;}
  private packedWidth=0;
  get atlasWidth(){return this.packedWidth||this.side;}
  private cell(v:number){return Math.max(0,Math.min(this.side-1,Math.floor((v+this.half)*this.side/(2*this.half))));}
  version = 0;
  footprint?:MapBox;
  private saved = "";
  data?: Uint8Array;
  has(x: number, z: number) {
    return this.verge(x, z) === 0;
  }
  // Recipe mm. Hand-placed vegetation only avoids the solid road. Forest
  // scattering can use this continuous weight to thin the verge as well.
  verge(x: number, z: number) {
    if (!this.data || Math.abs(x) > this.half || Math.abs(z) > this.half) return 1;
    let u=this.cell(x), v=this.cell(z);
    if(this.packedWidth){
      const key=4*(Math.floor(u/128)+this.packedWidth*Math.floor(v/128));
      u=this.data[key]*130+u%128+1;
      v=this.data[key+1]*130+v%128+21;
    }
    const coverage = this.data[4*(u+this.atlasWidth*v)+1];
    return 1 - ease(coverage / 210);
  }
  update(marks?: Mark[]) {
    const strokes = marks?.filter((m) => m.kind === "road" || m.kind === "unroad") ?? [];
    const key = JSON.stringify(strokes);
    if (key === this.saved) return false;
    this.saved = key;
    this.version++;
    this.footprint=undefined;
    if (!strokes.some((m) => m.road)) {
      this.data = undefined;
      return true;
    }
    if(this.half===320000)this.pack(strokes);
    else{
      const pixels=this.data??=new Uint8Array(this.side**2*4);
      pixels.fill(0);
      this.raster(strokes,pixels,this.side,0,0);
    }
    return true;
  }
  // 32 m road pages match the terrain masks. A one-texel halo shares
  // line coverage across edges. Rasterize the whole stroke into each
  // touched page, clipping only the loops to preserve join and dash phase.
  private pack(strokes:Mark[]){
    const pages=new Map<number,Mark[]>();
    const page=(v:number)=>Math.floor(this.cell(v)/128);
    for(const m of strokes){
      const extent=m.radius+(m.road?.walk??0)+1000, points=fair(m.points);
      const seen=new Set<number>();
      for(let i=0;i<points.length;i++){
        const [x,z]=points[i],[u,v]=points[i-1]??points[i];
        for(let j=page(Math.min(z,v)-extent);j<=page(Math.max(z,v)+extent);j++)
          for(let k=page(Math.min(x,u)-extent);k<=page(Math.max(x,u)+extent);k++){
            const key=k+20*j;
            if(seen.has(key))continue;
            seen.add(key);
            let list=pages.get(key);
            if(!list){
              if(!m.road)continue;
              pages.set(key,list=[]);
            }
            list.push(m);
          }
      }
    }
    const cols=Math.ceil(Math.sqrt(pages.size+1)),width=cols*130;
    const bytes=width*(20+Math.ceil((pages.size+1)/cols)*130)*4;
    if(this.packedWidth!==width||this.data?.length!==bytes)this.data=new Uint8Array(bytes);
    else this.data.fill(0);
    this.packedWidth=width;
    const pixels=new Uint8Array(130*130*4);
    let n=0;
    for(const [key,list] of pages){
      const x=key%20,z=Math.floor(key/20);
      pixels.fill(0);
      this.raster(list,pixels,130,x*128-1,z*128-1);
      const u=++n%cols,v=Math.floor(n/cols),a=4*(x+z*width);
      this.data[a]=u;this.data[a+1]=v;
      for(let j=0;j<130;j++)
        this.data.set(pixels.subarray(520*j,520*(j+1)),4*(u*130+(v*130+20+j)*width));
    }
  }
  private raster(strokes:Mark[],pixels:Uint8Array,roadSide:number,x0:number,z0:number){
    const step=this.half*2/this.side;
    const col=(v:number)=>Math.max(0,Math.min(roadSide-1,this.cell(v)-x0));
    const row=(v:number)=>Math.max(0,Math.min(roadSide-1,this.cell(v)-z0));
    // Segment joins take the nearest centreline within this stroke. Keep
    // arc length continuous through the joins so dash spacing is stable.
    // Scratch space scales with the largest road footprint. Keep the
    // sampling origin and world-space dash coordinates unchanged.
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
        left=Math.min(left,col(x-extent));right=Math.max(right,col(x+extent));
        top=Math.min(top,row(z-extent));bottom=Math.max(bottom,row(z+extent));
      }
      this.footprint=extendMap(this.footprint,x0+left,z0+top,x0+right,z0+bottom,step,this.half);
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
          endX = col(Math.max(x, u) + extent),
          endZ = row(Math.max(z, v) + extent);
        for (let j = row(Math.min(z, v) - extent); j <= endZ; j++) {
          const b = (z0 + j + 0.5) * step - this.half - z;
          for (let k = col(Math.min(x, u) - extent); k <= endX; k++) {
            const a = (x0 + k + 0.5) * step - this.half - x,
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
  }
}

// Hit test only on an explicit pick. Later roads cover earlier strokes.
export function roadAt(marks: readonly Mark[], x: number, z: number) {
  for (let k = marks.length - 1; k >= 0; k--) {
    const m = marks[k];
    if (m.kind !== "road" && m.kind !== "unroad") continue;
    const reach = m.radius + (m.road?.walk ?? 0);
    const points = fair(m.points);
    for (let i = 0; i < points.length; i++) {
      const [u,v] = points[i], [a,b] = points[Math.max(0,i-1)];
      const dx = u-a, dz = v-b;
      const t = Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
      if ((x-a-t*dx)**2+(z-b-t*dz)**2 <= reach**2)
        return m.kind === "road" ? m : undefined;
    }
  }
}
