// Water is sampled at cell centres. Meshing and the terrain worker
// must agree about which stroke, pool or sea owns every cell.
import type {Mark,Studio} from "./studio.js";
export const N = 256,
  CELL = 64000 / N,
  DRY = -32768;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
// Water and ground use the same short-range filter. A constant slope
// (including a cliff) has no second difference. Only sharp kinks move.
// Read the previous pass so changing the order of traversal can't move a seam.
export function blendBreaks(field:Int16Array, width:number, active:Uint8Array, absent:number, bed=false){
  const next=field.slice();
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
      dst[i]=Math.round(v+(dx+dz)*((bed ? dx+dz>0 : dx+dz<0) ? .08 : .19)*amount);
    }
  }
  field.set(next);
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
export function resolveMouths(marks: Mark[]) {
  const pools = marks.filter(m=>m.kind==="pond");
  if (!pools.length) return marks;
  return marks.map(m=>{
    if (m.kind!=="river" || m.falls?.layer || m.points.length<2) return m;
    const [x,z,y] = m.points.at(-1)!;
    for (let i=pools.length-1; i>=0; i--) {
      const pool=pools[i], level=pool.points[0][2];
      if (y<=level || y-level>Math.max(600, m.depth??350)) continue;
      if (outlined(pool)) {
        if (shoreDistance(pool,x,z) > 0) continue;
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

/** A lake drawn as a closed outline (world format 2): the points ring the shore and the water fills the inside. */
export const outlined = (m: Pick<Mark,"kind"|"closed"|"points">) => m.kind==="pond" && m.closed===true && m.points.length>=3;
/**
 * Two corners spanning an outlined lake, or a stroke's own points. Code that
 * walks a stroke's segments to find the pages, chunks or cells it reaches
 * covers the inside of a lake this way, not only its shore.
 */
export function extent(m: Mark): Mark["points"] {
  if (!outlined(m)) return m.points;
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for (const [x,z] of m.points) { x0=Math.min(x0,x); z0=Math.min(z0,z); x1=Math.max(x1,x); z1=Math.max(z1,z); }
  const y=m.points[0][2];
  return [[x0,z0,y],[x1,z1,y]];
}
/**
 * How far (mm) a point is from an outlined lake's shore, below 0 inside.
 * The shore wanders a little around the drawn line, so a lake never looks
 * traced with a ruler. Every reader (bed, water, crossings) uses this one.
 */
export function shoreDistance(m: Mark, x: number, z: number) {
  const p=m.points;
  let best=Infinity, inside=false;
  for (let i=0, j=p.length-1; i<p.length; j=i++) {
    const [ax,az]=p[j], [bx,bz]=p[i];
    const dx=bx-ax, dz=bz-az, len2=dx*dx+dz*dz||1;
    const t=clamp(((x-ax)*dx+(z-az)*dz)/len2);
    const d2=(x-ax-t*dx)**2+(z-az-t*dz)**2;
    if (d2<best) best=d2;
    if ((az>z)!==(bz>z) && x<ax+(z-az)*dx/dz) inside=!inside;
  }
  const wander=Math.min(1400,m.radius*.3)*(.62*Math.sin(x*.00071+z*.00043)+.38*Math.sin(z*.00163-x*.00097));
  return (inside?-1:1)*Math.sqrt(best)+wander;
}
/**
 * An outlined lake read like a swept pond: the distance from a centre line
 * that lies `radius` inside the shore. 0 over the deep middle, `radius` at
 * the water's edge, more outside. The radius sets how gently the shore shelves.
 */
export const lakeReach = (m: Mark, x: number, z: number) => Math.max(0, rasterRadius(m)+shoreDistance(m,x,z));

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
  levels: Int16Array;
  grade: Uint8Array;
  bank: Uint8Array;
  // Signed cross-stream distance for falling filaments, independent
  // of the compass direction of a painted channel.
  lateral?: Int16Array;
  reach?: Uint16Array;
  readonly rivers: Mark[] = [];
  private pools?: Int16Array;
  private rims?: Uint8Array;
  flow: Int8Array;
  protected touched: Uint32Array;
  protected best: Float32Array;
  protected sweep(m: Mark, hit: (a:number,i:number,j:number,k:number,px:number,pz:number,t:number,d2:number) => void) {
    // Litter and shoreline-only pages never rasterize a stroke.
    if(!this.best.length){this.best=new Float32Array(this.side**2);this.touched=new Uint32Array(this.side**2);}
    const { points, radius: r } = m;
    let count = 0;
    const pixel = (v:number,origin:number) => Math.max(0, Math.min(this.side - 1, Math.floor((v-origin)/CELL)));
    if (outlined(m)) {
      // One pass over the lake's box. The level is flat, so its first
      // segment stands for all of them: t and the offsets are zero.
      const [[x0,z0],[x1,z1]]=extent(m);
      for (let j = pixel(z0 - r,this.minZ); j <= pixel(z1 + r,this.minZ); j++)
        for (let i = pixel(x0 - r,this.minX); i <= pixel(x1 + r,this.minX); i++) {
          const reach=lakeReach(m,(i + 0.5) * CELL + this.minX,(j + 0.5) * CELL + this.minZ), d2=reach*reach;
          const a = i + j * this.side;
          if (d2 >= r * r || (this.best[a] && d2 + 1 >= this.best[a])) continue;
          if (!this.best[a]) this.touched[count++] = a;
          this.best[a] = d2 + 1;
          hit(a,i,j,1,0,0,0,d2);
        }
      return count;
    }
    for (let k = points.length === 1 ? 0 : 1; k < points.length; k++) {
      const [x, z] = points[Math.max(0, k - 1)],
        [u, v] = points[k];
      const dx = u - x,
        dz = v - z,
        len2 = dx * dx + dz * dz || 1;
      const x1 = pixel(Math.max(x, u) + r,this.minX),
        z1 = pixel(Math.max(z, v) + r,this.minZ);
      const x0 = pixel(Math.min(x, u) - r,this.minX);
      for (let j = pixel(Math.min(z, v) - r,this.minZ); j <= z1; j++)
        for (let i = x0; i <= x1; i++) {
          const px = (i + 0.5) * CELL + this.minX - x,
            pz = (j + 0.5) * CELL + this.minZ - z;
          const t = clamp((px * dx + pz * dz) / len2),
            d2 = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
          const a = i + j * this.side;
          if (d2 >= r * r || (this.best[a] && d2 + 1 >= this.best[a])) continue;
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
      this.pools ??= new Int16Array(this.side*this.side).fill(DRY);
      this.rims ??= new Uint8Array(this.side*this.side);
    }
    const count=this.sweep(m,(a,_i,_j,k,px,pz,t,d2)=>{
      const [x,z,h]=points[Math.max(0,k-1)], [u,v,w]=points[k];
      const dx=u-x,dz=v-z,len2=dx*dx+dz*dz||1;
      // Match the sculpted bed, including the curved lip and runout.
      const fall = kind === "river" && drop(h - w, Math.sqrt(len2));
      const length=Math.sqrt(len2), side=(px*dz-pz*dx)/length;
      const y=Math.round(h+(w-h)*(fall ? cascade(t,side,(h-w)/length) : t));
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
      if (pool>=y) {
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
    this.levels.fill(DRY);
    this.pools?.fill(DRY);
    this.flow.fill(0);
    this.drained?.fill(0);
    this.rivers.length=0;
    for (const m of resolved ? s.marks??[] : resolveMouths(s.marks ?? [])) {
      if (m.falls?.layer || (m.kind!=="river" && m.kind!=="pond" && m.kind!=="drain")) continue;
      if(m.kind==="drain")this.drained??=new Uint8Array(this.side*this.side);
      if(m.kind==="river") this.rivers.push(m);
      const radius=rasterRadius(m);
      this.waterStroke(radius===m.radius?m:{...m,radius},this.rivers.length);
    }
    if (s.sea !== undefined) {
      for (let i = 0; i < this.levels.length; i++) {
        if (this.drained?.[i]) continue; // Explicitly drained.
        if (this.levels[i] <= s.sea) {
          this.levels[i] = s.sea;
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
