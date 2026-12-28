import type { Range } from "./mountain-range.js";
import { contact, influence } from "./field.js";
import { displacement } from "./flow.js";
import { DISTRICT_MM } from "./district.js";
import { featureSize, shape } from "./forms.js";
import { idiv, valueNoise } from "./noise.js";
import type { BrushProfile, Recipe, Stroke } from "./recipe.js";

// A rolling, world-aligned window. Keep the original pitch for a 55 m
// radius ridge up to 140 m long. Longer lines double the spacing only
// along the axis that ran out of room. No mesh or field read on a lift.
export const width = 256;
export const texels = width*width;
const slot = (i: number, j: number) => (i & 255) + (j & 255)*width;

// Nearby nodes sample the same noise cells. Keep eight rolling rows
// per octave. Only the slot wraps, the district coordinates stay exact.
class Corners {
  private readonly samples=new Uint16Array(1024);
  private readonly xs=new Float64Array(1024);
  private readonly zs=new Float64Array(1024);
  constructor(private readonly octave:number){this.clear();}
  clear(){this.xs.fill(NaN);}

  private at(seed:number,i:number,j:number){
    const k=(i&127)+((j&7)<<7);
    if(this.xs[k]!==i||this.zs[k]!==j){
      this.xs[k]=i;
      this.zs[k]=j;
      // Unit spacing samples exactly the requested lattice corner.
      this.samples[k]=valueNoise(seed,i,j,1,this.octave);
    }
    return this.samples[k];
  }

  // Keep the integer interpolation and division order of noise.valueNoise.
  sample(seed:number,x:number,z:number,l:number){
    const i=idiv(x,l),j=idiv(z,l);
    const tx=x-i*l,tz=z-j*l;
    const sx=idiv(tx*tx*(3*l-2*tx),l*l),sz=idiv(tz*tz*(3*l-2*tz),l*l);
    const a=this.at(seed,i,j),b=this.at(seed,i,j+1);
    const top=a+idiv((this.at(seed,i+1,j)-a)*sx,l);
    const bottom=b+idiv((this.at(seed,i+1,j+1)-b)*sx,l);
    return top+idiv((bottom-top)*sz,l);
  }
}

export class MountainSheet {
  private corners?: Corners[];
  x = 0;
  z = 0;
  nx = 0;
  nz = 0;
  dx = 0;
  dz = 0;
  riseScale = 1.25;
  private readonly tags = new Int32Array(texels);
  private readonly waves = new Float32Array(texels*3);
  private key = "";
  private readonly distance = new Float64Array(texels);
  private readonly places = new Int32Array(texels);
  private warm?: { x:number; z:number; u:number; v:number; radius:number; row:number; brush:string };
  private prior?: Stroke["pointsMm"];
  private flow?: number[];
  private owner?: Stroke;
  constructor(readonly data: Float32Array) {}

  /** Cache the three octaves independent of the path. Keep the exact octave
   * numbers, integer lattice and order of operations of field.columnFrom. */
  private relief(r: Recipe, p: BrushProfile, i: number, j: number, d: number) {
    const k = slot(i,j), a = k*3, tag = ((i+32768)<<16) | (j & 65535);
    if (this.tags[k] !== tag) {
      const size = featureSize(p.scale,p.pitchMm);
      const x = i*this.dx + (r.district?.[0] ?? 0)*DISTRICT_MM;
      const z = j*this.dz + (r.district?.[1] ?? 0)*DISTRICT_MM;
      const corners=p.pitchMm?this.corners:undefined;
      const wave = (u: number, v: number, l: number, octave: number) => {
        const a=Math.round(u),b=Math.round(v),step=Math.round(l);
        // Bypass the cache when there are too few samples per cell.
        const sample=corners && step*step>this.dx*this.dz*2
          ? (corners[octave]??=new Corners(octave)).sample(r.seed,a,b,step)
          : valueNoise(r.seed,a,b,step,octave);
        return sample/32768-1;
      };
      const warp = wave(x,z,size*1.5,5)*size*.38;
      this.waves[a] = wave(x+warp,z-warp,size,6);
      this.waves[a+1] = wave(x,z,Math.max(500,size*.36),7);
      this.waves[a+2] = wave(x+warp,z*.51-warp,size*.61,11);
      this.tags[k] = tag;
    }
    return influence(d,p.core,p.curve)*shape("mountain",d,0,this.waves[a],this.waves[a+1],this.waves[a+2],p.noise/100);
  }

  // Secondary summits use the unwarped brush's ordinary relief on
  // exactly the same lattice and wavelength as the apron.
  grain(k:number){return .7*this.waves[k*3]+.3*this.waves[k*3+1];}

  private prepare(r: Recipe, p: BrushProfile, dx: number, dz: number) {
    const key = [r.seed,r.district,featureSize(p.scale,p.pitchMm)].join("/");
    if (this.key !== key || this.dx !== dx || this.dz !== dz) {
      this.key = key;
      this.tags.fill(0);
      if(this.corners)this.corners.forEach(c=>c.clear());
      else if(p.pitchMm)this.corners=[];
      this.places.fill(0);
      this.warm = undefined;
      this.dx = dx; this.dz = dz;
    }
  }

  /** While aiming, prepare the waves a few rows per frame. No terrain jobs,
   * no texture uploads. Only a free page may be primed. */
  prime(r: Recipe, p: BrushProfile, radiusMm: number, u: number, v: number) {
    const pitch = p.pitchMm ?? 250;
    const radius = Math.ceil(radiusMm/pitch)+4;
    if (radius*2 >= width) return;
    this.prepare(r,p,pitch,pitch);
    const x = Math.round(u*1000/pitch), z = Math.round(v*1000/pitch);
    const brush = [radiusMm,p.core,p.curve,p.noise].join("/");
    const px = Math.round(u*1000), pz = Math.round(v*1000);
    let w = this.warm;
    if (!w || Math.abs(x-w.x)>3 || Math.abs(z-w.z)>3 || w.brush!==brush ||
        w.row>radius && (w.u!==px || w.v!==pz))
      this.warm = w = {x,z,u:px,v:pz,radius,row:-radius,brush};
    if (w.row > radius) return true;
    const until = performance.now()+1.25;
    do {
      // On a table the first press often lands exactly where the brush
      // rested. Prime the actual displacement as well as the waves.
      const j = w.z+w.row, b = j*pitch-w.v;
      for (let i=w.x-radius;i<=w.x+radius;i++) {
        const a = i*pitch-w.u, d = a*a+b*b;
        this.data[2*slot(i,j)] = d>=radiusMm*radiusMm ? 0 : this.relief(r,p,i,j,Math.sqrt(d)/radiusMm);
      }
      w.row++;
    } while (w.row<=radius && performance.now()<until);
    return w.row > radius;
  }

  update(r: Recipe, s: Stroke, range?:Range) {
    if (!this.base(r,s))return false;
    this.riseScale=range?range.paint(this):1.25;
    if(!range && s.profile!.pitchMm)for(let k=1;k<this.data.length;k+=2)this.data[k]=0;
    return true;
  }

  private base(r: Recipe, s: Stroke) {
    if (this.owner === s && s.pointsMm === this.prior && this.flow === s.flow) return false;
    const path = s.pointsMm, radius = s.radiusMm, p = s.profile!;
    const pitch = p.pitchMm ?? 250;
    let x = Infinity, z = Infinity, X = -Infinity, Z = -Infinity;
    for (const [u,,v] of path) {
      x = Math.min(x,u-radius); X = Math.max(X,u+radius);
      z = Math.min(z,v-radius); Z = Math.max(Z,v+radius);
    }
    const half = r.boundsMm[3];
    x = Math.max(-half,x); z = Math.max(-half,z);
    X = Math.min(half,X); Z = Math.min(half,Z);
    let dx = pitch, dz = pitch;
    while ((X-x)/dx > width-5) dx *= 2;
    while ((Z-z)/dz > width-5) dz *= 2;
    const samePitch = this.dx===dx && this.dz===dz;
    this.prepare(r,p,dx,dz);
    const warm = this.warm;
    this.warm = undefined;
    // The pitched operation has no dependence on side or target. Keep
    // the distance to the fixed legs. Only the final segment usually moves.
    const sameBase = p.pitchMm && samePitch && this.owner===s && this.prior?.length===path.length &&
      path.every((a,i)=>i===path.length-1 || a===this.prior?.[i]);
    if (p.pitchMm && !sameBase) this.places.fill(0);
    const oldEnd = sameBase ? this.prior?.at(-1) : undefined;
    const left=this.x, right=left+this.nx, near=this.z, far=near+this.nz;
    this.owner = s;
    this.prior = path;
    this.flow = s.flow;
    this.x = Math.floor(x/dx)-1; this.z = Math.floor(z/dz)-1;
    this.nx = Math.ceil(X/dx)+1-this.x;
    this.nz = Math.ceil(Z/dz)+1-this.z;
    const tail = path.length-1, last = path[tail], a = path[tail-1]??last;
    const ax = last[0]-a[0], az = last[2]-a[2], length = ax*ax+az*az||1;
    if (!tail && !s.flow && warm && warm.row>warm.radius && warm.u===last[0] && warm.v===last[2] &&
        warm.brush===[radius,p.core,p.curve,p.noise].join("/")) {
      if (!p.pitchMm) {
        for (let j=this.z;j<=this.z+this.nz;j++)
          for (let i=this.x;i<=this.x+this.nx;i++) this.data[2*slot(i,j)+1]=last[1]/1000;
      }
      return true;
    }
    // A straight extension changes only the moving end of a ridge. Reuse
    // texels up to the perpendicular through the nearer of the two tips.
    const bx = oldEnd ? oldEnd[0]-a[0] : 0, bz = oldEnd ? oldEnd[2]-a[2] : 0;
    const along = bx*ax+bz*az, straight = along>0 && bx*az===bz*ax;
    const stop = Math.min(length,along);
    const square = radius*radius;
    for (let j = this.z; j <= this.z+this.nz; j++) {
      const v = j*dz;
      for (let i = this.x; i <= this.x+this.nx; i++) {
        const k = 2*slot(i,j), u = i*dx;
        if (p.pitchMm) {
          const x=u-a[0],z=v-a[2],along=x*ax+z*az;
          // On either side of a moving bend, the half-plane behind
          // *both* directions already has the exact distance to the
          // fixed path. This also works with millimetre input jitter.
          if(oldEnd && i>=left && i<=right && j>=near && j<=far &&
            ((straight && along<=stop) || (along<=0 && x*bx+z*bz<=0)))continue;
          let best=square;
          if(tail>1) {
            const tag=((i+32768)<<16)|(j&65535);
            if(this.places[k/2]!==tag) {
              for(let q=1;q<tail;q++) {
                const b=path[q-1],c=path[q],x=u-b[0],z=v-b[2],ex=c[0]-b[0],ez=c[2]-b[2];
                const t=Math.max(0,Math.min(1,(x*ex+z*ez)/(ex*ex+ez*ez||1)));
                best=Math.min(best,(x-t*ex)**2+(z-t*ez)**2);
              }
              this.places[k/2]=tag;
              this.distance[k/2]=best;
            } else best=this.distance[k/2];
          }
          const t=Math.max(0,Math.min(1,along/length));
          best=Math.min(best,(x-t*ax)**2+(z-t*az)**2);
          this.data[k]=best>=square ? 0 : this.relief(r,p,i,j,Math.sqrt(best)/radius);
        } else if (s.flow) {
          // Same test and sign as columnFrom. Skip the nearest-segment
          // search where the worker returned less than half a millimetre.
          const flow = displacement(s,u,v,half);
          const c = Math.abs(flow)<.5 ? undefined : contact(s,u,v);
          this.data[k] = c ? flow*c.weight/1000 : 0;
          this.data[k+1] = (c?.target ?? 0)/1000;
        } else {
          const hit = contact(s,u,v);
          this.data[k] = hit ? this.relief(r,p,i,j,Math.sqrt(hit.best)/radius) : 0;
          this.data[k+1] = (hit?.target ?? 0)/1000;
        }
      }
    }
    return true;
  }

  /** Direct pitched node read for a table with one vertex per lattice
   * point. The same mm rounding as the vertex shader, no interpolation. */
  nodeMm(i:number,j:number,height:number){
    if(i<this.x||i>=this.x+this.nx||j<this.z||j>=this.z+this.nz)return 0;
    const k=2*slot(i,j);
    return Math.round((this.data[k]+this.data[k+1])*height);
  }

  /** CPU readback of the four texture samples used by the colour draw.
   * Input and result in metres. This is a preview, never a collision query. */
  lift(x: number, y: number, z: number) {
    const s = this.owner!, u = x*1000/this.dx, v = z*1000/this.dz;
    const i = Math.floor(u), j = Math.floor(v);
    if (i < this.x || j < this.z || i >= this.x+this.nx || j >= this.z+this.nz) return 0;
    const at = (a: number, b: number) => {
      const k = 2*slot(a,b), h = this.data[k]*(s.flow ? 1 : s.profile!.height/1000);
      if (s.profile!.pitchMm) return Math.round((this.data[k]+this.data[k+1])*s.profile!.height)/1000;
      const t = Math.max(0,Math.min(1,2-2000*Math.abs(y-this.data[k+1])/s.radiusMm));
      return h*t*t*(3-2*t);
    };
    const row = (b: number) => (1-u+i)*at(i,b)+(u-i)*at(i+1,b);
    return (1-v+j)*row(j)+(v-j)*row(j+1);
  }
}
