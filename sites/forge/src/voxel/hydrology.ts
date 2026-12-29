import { inPond, pondCells } from "./pond.js";
import { flares, widening } from "./mouths.js";
// Water is sampled at cell centres. Meshing and the terrain worker
// must agree about which stroke, pool or sea owns every cell.
import type {Mark,Studio} from "./studio.js";
export const N = 256,
  CELL = 64000 / N,
  DRY = -32768;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
/** Heights in mm. 16 bits hold every water up to 24 m, and a map with higher water takes 32 (format 49). */
export type Heights = Int16Array | Int32Array;
/** Whether this water lies outside what older worlds could hold (-8 to 24 m), or its bed or bank does. */
export const tallWater = (m: Mark) => (m.kind==="pond" || m.kind==="river") && m.points.some(p=>p[2]>24000 || p[2]< -8000);
/** How low and how high a water's bed and banks may go. Older water keeps the limits it was cut with, to the millimetre. */
export const limits = (m: Mark): readonly [number,number] => tallWater(m) ? [-128000,384000] : [-8000,24000];
/** The two marks for "nothing here" are heights as well in 32 bits: a real one steps aside by a millimetre. */
export const aside = (y: number) => y===32767 ? 32766 : y===DRY ? DRY+1 : y;
export const heights = (n: number, tall: boolean): Heights => tall ? new Int32Array(n) : new Int16Array(n);
// Water and ground use the same short-range filter. A constant slope
// (including a cliff) has no second difference. Only sharp kinks move.
// Read the previous pass so changing the order of traversal can't move a seam.
export function blendBreaks(field:Heights, width:number, active:Uint8Array, absent:number, bed=false){
  const next=field.slice(), tall=field instanceof Int32Array;
  for(let pass=0;pass<3;pass++){
    const src=pass===1?next:field,dst=pass===1?field:next;
    for(let i=width+1;i<src.length-width-1;i++){
      if(!active[i] || i%width===0 || i%width===width-1 || src[i]===absent)continue;
      const v=src[i],left=src[i-1],right=src[i+1],up=src[i-width],down=src[i+width];
      const dx=left===absent||right===absent?0:left+right-2*v;
      const dz=up===absent||down===absent?0:up+down-2*v;
      const amount=Math.min(1,Math.max(0,(Math.max(Math.abs(dx),Math.abs(dz))-150)/480));
      // Favour the lower route at a confluence. Filling an abrupt trough as
      // aggressively as we trim a ridge can dam the centre of a narrow stream.
      const y=Math.round(v+(dx+dz)*((bed ? dx+dz>0 : dx+dz<0) ? .08 : .19)*amount);
      dst[i]=tall ? aside(y) : y;
    }
  }
  (field as Int32Array).set(next);
}
export function steepBank(m:Mark){
  return m.kind==="river" && m.points.some((p,i)=>i && drop(m.points[i-1][2]-p[2],Math.hypot(m.points[i-1][0]-p[0],m.points[i-1][1]-p[1])));
}
// The visible stream, underwater test and cut bed share the same descent.
// A steep sheet accelerates off the lip. Preserve the eased spline for
// gentler chutes. Both curves are monotone and keep the endpoints fixed.
export function cascade(t: number, side: number, slope = 1) {
  const offset = .044 * Math.sin(side * .0033) + .018 * Math.sin(side * .0091);
  const u = t + 4 * t * (1 - t) * offset;
  const chute = u * (.36 + .64 * u * (3 - 2 * u));
  return chute + (u*u - chute) * Math.min(1, Math.max(0, (slope-1.25)*1.25));
}

// If a stroke finishes on the bank of a pond, settle its outlet to the
// pool instead of leaving the round end of the brush hovering above it.
// Never lift a submerged outlet or change the author's saved control points.
export function resolveMouths(marks: Mark[], sea?: number) {
  const settled = settleOutlets(marks);
  if (!settled.some(m=>m.joins && m.kind==="river")) return settled;
  const pools = settled.filter(m=>m.kind==="pond" && m.points.length);
  return settled.map(m=>{
    const flare = m.falls?.layer ? undefined : flares(m,pools,sea,(fall,run)=>!!drop(fall,run));
    return flare ? {...m,flare} : m;
  });
}
function settleOutlets(marks: Mark[]) {
  const pools = marks.filter(m=>m.kind==="pond");
  if (!pools.length) return marks;
  return marks.map(m=>{
    if (m.kind!=="river" || m.falls?.layer || m.points.length<2) return m;
    const [x,z,y] = m.points.at(-1)!;
    for (let i=pools.length-1; i>=0; i--) {
      const pool=pools[i], level=pool.points[0][2];
      if (y<=level || y-level>Math.max(600, m.depth??350)) continue;
      if(pool.enclosed && inPond(pool.points,x,z)){
        const points=m.points.slice();
        points[points.length-1]=[x,z,level];
        return {...m,points};
      }
      for(let k=0;k<pool.points.length;k++){
        const [a,b]=pool.points[Math.max(0,k-1)], [u,v]=pool.points[k];
        const dx=u-a,dz=v-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
        if ((x-a-t*dx)**2+(z-b-t*dz)**2 > pool.radius**2) continue;
        const points=m.points.slice();
        points[points.length-1]=[x,z,level];
        return {...m,points};
      }
    }
    return m;
  });
}


export const drop = (dy: number, run: number) => dy > Math.max(420, run * 0.8);

// A single cell has no interior terrain vertex. Leave room for one
// submerged corner even for a dab centred directly on a cell centre.
// Keep this a raster rule, not a change to the authored brush.
export const rasterRadius=(m:Mark)=>m.radius<400 && (m.natural||steepBank(m))?400:m.radius;

export class WaterPlan {
  constructor(readonly side=N,readonly minX=-side*CELL/2,readonly minZ=-side*CELL/2,coverOnly=false) {
    const count=coverOnly?0:side*side;
    this.levels=new Int16Array(count).fill(DRY);
    this.grade=new Uint8Array(count);
    this.bank=new Uint8Array(count);
    this.flow=new Int8Array(count*2);
    this.touched=new Uint32Array(0);
    this.best=new Float32Array(0);
  }
  levels: Heights;
  grade: Uint8Array;
  bank: Uint8Array;
  // Signed cross-stream distance for falling filaments, independent
  // of the compass direction of a painted channel.
  lateral?: Int16Array;
  reach?: Uint16Array;
  readonly rivers: Mark[] = [];
  private pools?: Heights;
  private rims?: Uint8Array;
  flow: Int8Array;
  protected touched: Uint32Array;
  protected best: Float32Array;
  protected sweep(m: Mark, hit: (a:number,i:number,j:number,k:number,px:number,pz:number,t:number,d2:number) => void) {
    // Litter and shoreline-only pages never rasterize a stroke.
    if(!this.best.length){this.best=new Float32Array(this.side**2);this.touched=new Uint32Array(this.side**2);}
    const { points } = m, wide = widening(m);
    let count = 0;
    if(m.enclosed)pondCells(points,this.minX+CELL/2,this.minZ+CELL/2,this.side,CELL,a=>{
      this.best[a]=1;
      this.touched[count++]=a;
      hit(a,a%this.side,Math.floor(a/this.side),0,0,0,0,0);
    });
    const pixel = (v:number,origin:number) => Math.max(0, Math.min(this.side - 1, Math.floor((v-origin)/CELL)));
    for (let k = points.length === 1 ? 0 : 1; k < points.length; k++) {
      const [x, z] = points[Math.max(0, k - 1)],
        [u, v] = points[k];
      const dx = u - x,
        dz = v - z,
        len2 = dx * dx + dz * dz || 1, r = m.radius * (wide?.most(k) ?? 1);
      const x1 = pixel(Math.max(x, u) + r,this.minX),
        z1 = pixel(Math.max(z, v) + r,this.minZ);
      const x0 = pixel(Math.min(x, u) - r,this.minX);
      for (let j = pixel(Math.min(z, v) - r,this.minZ); j <= z1; j++)
        for (let i = x0; i <= x1; i++) {
          const px = (i + 0.5) * CELL + this.minX - x,
            pz = (j + 0.5) * CELL + this.minZ - z;
          const t = clamp((px * dx + pz * dz) / len2);
          let d2 = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
          if (wide) d2 = wide.near(k, t, Math.sqrt(d2)) ** 2;
          const a = i + j * this.side;
          if (d2 >= m.radius * m.radius || (this.best[a] && d2 + 1 >= this.best[a])) continue;
          if (!this.best[a]) this.touched[count++] = a;
          this.best[a] = d2 + 1;
          hit(a,i,j,k,px,pz,t,d2);
        }
    }
    return count;
  }
  private waterStroke(m:Mark,id:number) {
    const {kind,points,radius:r}=m;
    if (kind==="river") {
      this.lateral ??= new Int16Array(this.side*this.side);
      this.reach ??= new Uint16Array(this.side*this.side);
    }
    if (kind==="pond") {
      this.pools ??= heights(this.side*this.side,this.levels instanceof Int32Array).fill(DRY);
      this.rims ??= new Uint8Array(this.side*this.side);
    }
    const count=this.sweep(m,(a,_i,_j,k,px,pz,t,d2)=>{
      const [x,z,h]=points[Math.max(0,k-1)], [u,v,w]=points[k];
      const dx=u-x,dz=v-z,len2=dx*dx+dz*dz||1;
      // Match the sculpted bed, including the curved lip and runout.
      const fall = kind === "river" && drop(h - w, Math.sqrt(len2));
      const length=Math.sqrt(len2), side=(px*dz-pz*dx)/length;
      const y=aside(Math.round(h+(w-h)*(fall ? cascade(t,side,(h-w)/length) : t)));
      // The most recent stroke owns river crossings. Where a channel
      // meets a pool, keep one exposed surface and no internal beach.
      const rim=Math.round(255*clamp(Math.sqrt(d2)/r));
      if (kind==="drain" && this.pools) this.pools[a]=DRY;
      if (kind==="pond") {
        this.pools![a]=y;
        this.rims![a]=rim;
        if ((this.flow[2*a] || this.flow[2*a+1]) && this.levels[a]>y) {
          this.bank[a]=Math.min(rim,this.bank[a]);
          return;
        }
      }
      const pool=kind==="river" ? this.pools?.[a]??DRY : DRY;
      this.bank[a] = kind==="drain" ? 0 : pool!==DRY ? Math.min(rim,this.rims![a]) : rim;
      if (pool!==DRY && pool>=y) {
        this.levels[a]=pool;
        this.grade[a]=this.flow[2*a]=this.flow[2*a+1]=0;
        if(this.drained)this.drained[a]=0;
        return;
      }
      if (kind==="river") this.reach![a]=id;
      this.grade[a] = kind === "river" ? Math.round(255 * clamp((h - w) / length)) : 0;
      if (this.lateral) this.lateral[a]=kind==="river" ? Math.max(-32767,Math.min(32767,Math.round(side))) : 0;
      this.levels[a] = kind === "drain" ? DRY : y;
      if(this.drained)this.drained[a]=Number(kind==="drain");
      const speed = kind === "river" ? 100 / Math.sqrt(len2) : 0;
      this.flow[2 * a] = Math.round(dx * speed);
      this.flow[2 * a + 1] = Math.round(dz * speed);
    });
    for(let i=0;i<count;i++)this.best[this.touched[i]]=0;
  }
  // Once a display page is compiled only its resolved samples are needed.
  releaseScratch(){
    this.pools=this.rims=this.drained=undefined;
    this.touched=new Uint32Array(0);
    this.best=new Float32Array(0);
  }
  private drained?: Uint8Array;
  waterField(s:Studio,resolved=false) {
    this.grade.fill(0);this.bank.fill(0);
    const tall=!!s.marks?.some(tallWater) || s.sea!==undefined && (s.sea>24000 || s.sea< -8000);
    if(tall!==this.levels instanceof Int32Array){
      this.levels=heights(this.levels.length,tall);
      this.pools=undefined;
    }
    this.levels.fill(DRY);
    this.pools?.fill(DRY);
    this.flow.fill(0);
    this.drained?.fill(0);
    this.rivers.length=0;
    for (const m of resolved ? s.marks??[] : resolveMouths(s.marks ?? [],s.sea)) {
      if (m.falls?.layer || (m.kind!=="river" && m.kind!=="pond" && m.kind!=="drain")) continue;
      if(m.kind==="drain")this.drained??=new Uint8Array(this.side*this.side);
      if(m.kind==="river") this.rivers.push(m);
      const radius=rasterRadius(m);
      this.waterStroke(radius===m.radius?m:{...m,radius},this.rivers.length);
    }
    if (s.sea !== undefined) {
      for (let i = 0; i < this.levels.length; i++) {
        if (this.drained?.[i]) continue; // Explicitly drained.
        if (this.levels[i] === DRY || this.levels[i] <= s.sea) {
          this.levels[i] = aside(s.sea);
          this.grade[i] = this.bank[i]=0;
          this.flow[2 * i] = this.flow[2 * i + 1] = 0;
        }
      }
    }
    if(this.rivers.some(steepBank)){
      const moving=new Uint8Array(this.side*this.side);
      for(let i=0;i<moving.length;i++)if(this.flow[2*i]||this.flow[2*i+1])moving[i]=1;
      blendBreaks(this.levels,this.side,moving,DRY);
    }
    return this;
  }
}
