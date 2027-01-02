/** Local pane coordinates in metres, centred on the frame. */
export type Pt = { x: number; y: number };
export type Cell = Pt[];
export type Crack = [Pt, Pt];
export type PlateSettings = { strength: number; density: number; adhesion: number; seed: number };

const maxCells = 96, maxCracks = 720, eps = 1e-9;
const side = (a: Pt, b: Pt, p: Pt) => (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
const mix = (a: Pt, b: Pt, f: number) => ({x:a.x+(b.x-a.x)*f, y:a.y+(b.y-a.y)*f});
const inside = (c: Cell, p: Pt) => c.every((a,i) => side(a,c[(i+1)%c.length]!,p) >= -1e-12);

// Split along an oriented line. Both sides share the very same crossing
// vertices, including when a later blow subdivides an existing cut.
function split(c: Cell, a: Pt, b: Pt): [Cell,Cell] {
  const left: Cell = [], right: Cell = [];
  let p = c[c.length-1]!, d = side(a,b,p);
  if (Math.abs(d)<1e-13) d = 0;
  for (const q of c) {
    let e = side(a,b,q);
    if (Math.abs(e)<1e-13) e = 0;
    if (d*e < 0) {
      const hit = mix(p,q,d/(d-e));
      left.push(hit);
      right.push(hit);
    }
    if (e >= 0) left.push(q);
    if (e <= 0) right.push(q);
    p = q;
    d = e;
  }
  if (left.length < 3) return [[],c];
  if (right.length < 3) return [c,[]];
  return [left,right];
}

// Contact requires a shared length, not a single corner or a pair of equal
// vertex IDs. A clipped edge may only touch the middle of a longer one.
function touches(a: Cell, b: Cell) {
  let p = a[a.length-1]!;
  for (const q of a) {
    const x = Math.abs(q.x-p.x)>Math.abs(q.y-p.y) ? "x" : "y";
    const extent = Math.abs(q[x]-p[x]), lo = Math.min(p[x],q[x]), hi = lo+extent;
    let r = b[b.length-1]!;
    for (const s of b) {
      if (Math.min(hi,Math.max(r[x],s[x])) - Math.max(lo,Math.min(r[x],s[x])) > eps &&
          Math.abs(side(p,q,r)) < eps*extent && Math.abs(side(p,q,s)) < eps*extent) return true;
      r = s;
    }
    p = q;
  }
  return false;
}

function groups(cells: Cell[]) {
  const remaining = new Set(cells), out: Cell[][] = [];
  for (const c of remaining) {
    const group = [c];
    remaining.delete(c);
    for (const from of group) for (const other of remaining) {
      if (touches(from,other)) {
        remaining.delete(other);
        group.push(other);
      }
    }
    out.push(group);
  }
  return out;
}

const fraction = (v: number) => Number.isFinite(v) ? Math.max(0,Math.min(1,v/100)) : .5;

export class PlateFracture {
  cells: Cell[];
  readonly cracks: Crack[] = [];
  private readonly w: number;
  private readonly h: number;
  private readonly strength: number;
  private readonly adhesion: number;
  private readonly density: number;
  private seed: number;
  // Infinity marks a once-cracked band. A second shock can sever the
  // remaining ligaments. Finite deadlines belong to whole weak sections.
  private readonly damage = new WeakMap<Cell, number>();
  private elapsed = 0;
  private next = Infinity;

  constructor(width: number, height: number, settings: PlateSettings) {
    if (!(width > 0 && height > 0 && Number.isFinite(width+height))) throw Error("Invalid glass dimensions");
    const w = this.w = width/2, h = this.h = height/2;
    this.cells = [[{x:-w,y:-h},{x:w,y:-h},{x:w,y:h},{x:-w,y:h}]];
    this.strength = fraction(settings.strength);
    this.density = fraction(settings.density);
    this.adhesion = fraction(settings.adhesion);
    this.seed = settings.seed >>> 0;
  }

  private random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0;
    return this.seed/4294967296;
  }

  contains(p: Pt) {
    return Math.abs(p.x)<=this.w && Math.abs(p.y)<=this.h && this.cells.some(c=>inside(c,p));
  }

  /** A unit impact is an ordinary shot. A miss consumes no random numbers. */
  hit(p: Pt, force = 1): Cell[][] {
    if (!Number.isFinite(force) || force <= 0 || !this.contains(p)) return [];
    p = {x:p.x,y:p.y};
    const power = Math.min(2,Math.max(.15,Math.sqrt(force)));
    const radius = Math.min(.9,this.w,this.h)*(.64-.25*this.strength)*power;
    const phase = this.random()*Math.PI*2;
    const n = 7+Math.round(3*this.density);
    // Ordered points on an ellipse give a convex outer boundary. The
    // irregular inner lip need only be convex within each radial sector.
    const ring = Array.from({length:n}, (_,i) => {
      const angle = phase+(i+.59*this.random())*Math.PI*2/n;
      return {x:p.x+radius*(1.12*Math.cos(angle)+.13*Math.cos(phase)),
              y:p.y+radius*(.94*Math.sin(angle)+.13*Math.sin(phase))};
    });
    const lip = ring.map((q,i) => mix(p,q,(i%3===0 ? .29 : .105)+.105*this.random()));
    // A blow into an existing web peels a tongue out beyond the old
    // footprint. Leave teeth where the fracture turns back towards the
    // impact. Each side of each notch is still an ordinary convex cut.
    const stressed = this.cells.some(c => this.damage.has(c) && inside(c,p));
    const teeth = ring.map((q,i) => mix(p,q,i===1 ? 1 : i%2 ? .77+.23*this.random() : .47+.19*this.random()));
    this.web(p,radius,phase,teeth);

    const kept: Cell[] = [], broken: Cell[] = [], chips: Cell[][] = [];
    const delay = this.adhesion < .15 || power > 1.45 ? 0 : (.12+.94*this.adhesion)/power;
    const due = this.elapsed+delay;
    for (const source of this.cells) {
      const old = this.damage.get(source);
      const outside: Cell[] = [];
      let core = source;
      for (let i=0; i<n && core.length; i++) {
        const [inner,outer] = split(core,ring[i]!,ring[(i+1)%n]!);
        if (outer.length) outside.push(outer);
        core = inner;
      }
      if (!core.length) {
        kept.push(source);
        continue;
      }
      for (const piece of outside) {
        kept.push(piece);
        if (old !== undefined) this.damage.set(piece,old);
      }
      for (let i=0;i<n;i++) {
        const j = (i+1)%n;
        const left = split(core,p,ring[i]!)[0];
        if (!left.length) continue;
        const wedge = split(left,ring[j]!,p)[0];
        if (!wedge.length) continue;
        const [chip,band] = split(wedge,lip[i]!,lip[j]!);
        if (chip.length) (chips[i] ??= []).push(chip);
        if (!band.length) continue;
        if (old === undefined && !(stressed && i < 2)) {
          this.damage.set(band,Infinity);
          kept.push(band);
          continue;
        }
        const [tongue,tooth] = split(band,teeth[i]!,teeth[j]!);
        if (tooth.length) {
          this.damage.set(tooth,old ?? Infinity);
          kept.push(tooth);
        }
        if (!tongue.length) continue;
        if (!delay) broken.push(tongue);
        else {
          this.damage.set(tongue,Math.min(old ?? Infinity,due));
          kept.push(tongue);
        }
      }
      if (kept.length > maxCells) break;
    }
    if (kept.length > maxCells) {
      // No growing tessellation debt on sustained fire. Break the struck
      // old cell instead of installing a partial cut or deleting fragments.
      const hit = this.cells.filter(c => inside(c,p));
      this.cells = this.cells.filter(c => !hit.includes(c));
      return [...groups(hit),...this.release()];
    }
    this.cells = kept;
    return [...chips.flatMap(groups), ...groups(broken), ...this.release()];
  }

  /** Seconds. No graph walk or geometry work between scheduled failures. */
  tick(dt: number): Cell[][] {
    if (!Number.isFinite(dt) || dt <= 0 || this.next === Infinity) return [];
    this.elapsed += dt;
    return this.elapsed >= this.next ? this.release() : [];
  }

  private framed(c: Cell) {
    return c.some((a,i) => {
      const b = c[(i+1)%c.length]!;
      return Math.abs(a.x)===this.w && a.x===b.x && Math.abs(a.y-b.y)>eps ||
             Math.abs(a.y)===this.h && a.y===b.y && Math.abs(a.x-b.x)>eps;
    });
  }

  private release() {
    const loose: Cell[] = [], attached: Cell[] = [];
    for (const c of this.cells) {
      if ((this.damage.get(c) ?? Infinity)<=this.elapsed) loose.push(c);
      else attached.push(c);
    }
    const fallen = groups(loose);
    this.cells = [];
    this.next = Infinity;
    for (const section of groups(attached)) {
      if (!section.some(c=>this.framed(c))) fallen.push(section);
      else for (const c of section) {
        this.cells.push(c);
        this.next = Math.min(this.next,this.damage.get(c) ?? Infinity);
      }
    }
    return fallen;
  }

  // Decorative spokes and broken rings are independent of the structural
  // cell count. The renderer clips them to surviving faces and flying glass.
  private web(p: Pt, radius: number, phase: number, teeth: Cell) {
    const count = 14+Math.round(this.density*8);
    const add = (a: Pt,b: Pt) => {
      if (this.cracks.length < maxCracks) this.cracks.push([a,b]);
    };
    const point = (a: number,r: number) => ({x:p.x+radius*r*Math.cos(a), y:p.y+radius*r*Math.sin(a)});
    const turn = Math.PI*2;
    // A few long cracks carry the stress outwards. Split the highlight
    // near their roots and taper it back into one winding tip. Side branches
    // start at actual kinks rather than floating across a spoke.
    for (let i=0;i<count;i++) {
      const main = i%5===0;
      const start = phase + turn*(i+.89*this.random())/count;
      const length = main ? 2.2+1.5*this.random() : .56+.94*this.random();
      const steps = main ? 10 : 4;
      let last = p, twin = p, a = start;
      for (let k=1;k<=steps;k++) {
        const t = k/steps, r = length*t*(.58+.42*t);
        a += (this.random()-.5)*(main ? .098 : .16);
        const q = point(a,r);
        add(last,q);
        if (main) {
          const edge = point(a+.039*(1-t),r);
          add(twin,edge);
          twin = edge;
          if (k===4 || k===7) {
            const sign = this.random()<.5 ? -1 : 1;
            let tip = q;
            for (let j=1;j<=3;j++) {
              const fork = point(a+sign*j*(.048+.025*this.random()),r+.14*j);
              add(tip,fork);
              tip = fork;
            }
          }
        }
        last=q;
      }
    }
    // Partial shock fronts run independently of the spokes. Neighbouring
    // arcs share a centre and a slow ripple, with small local deflections.
    const arc=(a:Pt,b:Pt)=>{
      const m=mix(a,b,.5), distance=Math.hypot(m.x-p.x,m.y-p.y);
      if (distance<1e-6 || this.cracks.length>=maxCracks-1) return add(a,b);
      const reach=(Math.hypot(a.x-p.x,a.y-p.y)+Math.hypot(b.x-p.x,b.y-p.y))*.5;
      const q=mix(p,m,reach/distance);
      add(a,q);add(q,b);
    };
    const sweep = phase+.6*this.random();
    for (const [base,span,offset] of [[.32,3.7,0],[.43,2.6,2.3],[.63,4.2,-.65],[.92,2.4,.5],[1.17,1.7,3.3]] as const) {
      const start=sweep+offset+this.random()*.46;
      const bands = base===.63 ? 3 : 2;
      for (let j=0;j<bands;j++) {
        const n=Math.ceil(span*(2.1+this.density));
        const from=start+j*this.random()*.64, length=span*(1-.22*j);
        let last: Pt | undefined;
        for (let k=0;k<=n;k++) {
          const a=from+length*k/n;
          const r=base*(1+.06*Math.cos(2*a+phase)+.02*Math.sin(5*a)+.022*this.random())+j*.044;
          const q=point(a,r);
          if (last && this.random()>.09) arc(last,q);
          last=q;
        }
      }
    }
    // The two largest glints terminate on the edges of the future tear.
    add(teeth[0]!,teeth[1]!);
    add(teeth[1]!,teeth[2]!);
  }
}
