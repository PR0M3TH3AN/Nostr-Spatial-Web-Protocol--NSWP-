// One bounded plan for water, hand-painted ground and generated planting.
// Work in recipe space, irrespective of the visitor's scale or origin.
import {padsFor,padWeight} from "./voxel/foundations.js";
import { WaterPlan, N, CELL, DRY } from "./voxel/hydrology.js";
export { N, CELL, DRY } from "./voxel/hydrology.js";
import { MAX_TREES, MAX_GRASS, type ForestMix, type Studio, type Plant, type Mark } from "./voxel/studio.js";
export const materials = ["restore", "grass", "soil", "rock", "sand"] as const;
export const waterTools = ["pond", "river", "drain"] as const;
export const small = (p: Plant) => p.kind === "grass" || p.kind === "fern";
export const index = (x:number,z:number,side=N) =>
  Math.abs(x) > (side*CELL/2) || Math.abs(z) > (side*CELL/2)
    ? -1
    : Math.min(side - 1, Math.floor((x + (side*CELL/2)) / CELL)) + side * Math.min(side - 1, Math.floor((z + (side*CELL/2)) / CELL));
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const fade=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const hash = (x: number, z: number, s: number) => {
  let v = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(s, 83492791);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
};

// Visit only the tiles reached by each capsule. In overlapping segments
// apply the closest sample once, independent of pointer sampling rate.
import {Roads} from "./roads.js";
export class Landscape extends WaterPlan {
  readonly half=this.side*CELL/2;
  private readonly columns=this.side/8;
  readonly roads=new Roads(this.half);
  // Only older top-down marks need a second page. Keep litter and
  // water level on the first page for filtered and exact reads.
  atlas = new Uint8Array(this.side * this.side * 4);
  rgba = this.atlas;
  pigments?: Uint8Array;
  private resetPaint(marks?: Mark[]) {
    const painted = !!marks?.some(m => !m.facing && materials.some(k => k === m.kind));
    if (painted === !!this.pigments) {
      this.atlas.fill(0);
      return;
    }
    const bytes = this.side * this.side * 4;
    this.atlas = new Uint8Array(painted ? bytes * 2 : bytes);
    this.rgba = this.atlas.subarray(0, bytes);
    this.pigments = painted ? this.atlas.subarray(bytes) : undefined;
  }
  private density=new Uint8Array(this.side*this.side);
  private depths = new Uint16Array(this.side * this.side);
  // Store a stroke index per cell only when the world has a custom mix.
  private blends?: Uint16Array;
  private recipes: ForestMix[] = [];
  private sizes = new Uint16Array(this.side * this.side);
  private adjust = new Uint16Array(this.side * this.side);
  private candidates = new Set<number>();
  get wet() {
    return this.levels.some((v) => v !== DRY);
  }
  level(x: number, z: number) {
    return this.levels[index(x, z,this.side)] ?? DRY;
  }
  private stamp(m: Mark) {
    const r=m.radius, kind=m.kind;
    const blend = m.mix ? this.recipes.push(m.mix) : 0;
    if (blend) this.blends ??= new Uint16Array(this.side*this.side);
    const pigment = materials.findIndex(k => k === kind);
    const count=this.sweep(m,(a,i,j,_k,_px,_pz,_t,d2)=>{
      if (kind === "forest") {
        const depth = Math.round(1000 * (1 - Math.sqrt(d2) / r));
        if (blend || this.blends?.[a] || depth >= this.depths[a]) {
          if (this.blends) this.blends[a] = blend;
          this.depths[a] = depth;
          const fringe=m.fringe??25;
          this.density[a]=fringe?Math.round(255*fade(depth/(10*fringe))):255;
          this.sizes[a] = m.scale ?? 100;
          this.candidates.add((i >> 3) + (j >> 3) * this.columns);
        }
      } else if (kind === "clear") {
        this.depths[a] = 0;
        this.adjust[a] = 100;
      }
    });
    for (let i = 0; i < count; i++) {
      const a = this.touched[i];
      if (pigment >= 0) {
        // Composite the closest segment once. Retracing a bend within
        // a stroke must not build opacity or erase the underlying colour.
        const t = clamp((r - Math.sqrt(this.best[a] - 1)) * 3 / r);
        const weight = t * t * (3 - 2 * t), q = a * 4, slots = this.pigments!;
        let total = 0, dominant = 0;
        for (let k = 0; k < 4; k++) {
          const value = Math.round(slots[q+k] * (1 - weight) + (pigment === k+1 ? 255 * weight : 0));
          slots[q+k] = value;
          total += value;
          if (value > slots[q+dominant]) dominant = k;
        }
        this.rgba[q] = total ? (dominant+1) * 60 : 0;
        this.rgba[q+1] = Math.min(255, total);
      }
      if (this.depths[a] && (kind === "grow" || kind === "shrink")) {
        const weight=fade(3*(1-Math.sqrt(this.best[a]-1)/r));
        this.adjust[a]=Math.min(400,Math.max(15,Math.round(this.adjust[a]*(1+weight*(kind==="grow"?.25:-.2)))));
      }
      this.best[a] = 0;
    }
  }
  // Manual placements have first claim on the world budget. Generate the
  // canopy before the understory so shade can select ferns instead of grass.
  compile(s: Studio, manual: Plant[], allow: (p: Plant) => boolean, ground?:(x:number,z:number)=>number) {
    this.waterField(s);
    this.resetPaint(s.marks);
    this.depths.fill(0);
    this.sizes.fill(0);
    this.recipes.length = 0;
    this.blends?.fill(0);
    this.adjust.fill(100);
    this.candidates.clear();
    this.roads.update(s.marks);
    for (const m of s.marks??[]) {
      if(m.facing || m.kind==="road" || m.kind==="unroad" || waterTools.some(k=>k===m.kind))continue;
      this.stamp(m);
    }
    // A one-cell damp fringe outside local banks. Do not blend a dry zero
    // into the height of a nearby pool when two layers intersect.
    for (let i = 0; i < this.levels.length; i++) {
      this.rgba[i * 4 + 3] = 0;
      if (this.levels[i] !== DRY) this.rgba[i * 4 + 3] = Math.max(2, Math.min(255, Math.round((this.levels[i] + 8000) / 125)));
      else if (
        (i % this.side > 0 && this.levels[i - 1] !== DRY) ||
        (i % this.side < this.side - 1 && this.levels[i + 1] !== DRY) ||
        this.levels[i - this.side] > DRY ||
        this.levels[i + this.side] > DRY
      )
        this.rgba[i * 4 + 3] = 1;
    }
    return this.scatter(s,manual,allow,ground);
  }
  // Reuse the compiled forest density, paths, paint and water when only
  // the ground changed. Clear just the previous litter footprint.
  resettle(s: Studio, manual: Plant[], previous: Plant[], allow: (p: Plant) => boolean, ground: (x:number,z:number)=>number) {
    for(const p of previous)if(!small(p))this.litter(p,true);
    return this.scatter(s,manual,allow,ground);
  }
  private scatter(s: Studio, manual: Plant[], allow: (p: Plant) => boolean, ground?:(x:number,z:number)=>number) {
    const pads=padsFor(s.blocks);
    const plants: Plant[] = [],
      trees: Plant[] = [];
    // Spacing and shade only use distances up to 2.35 m times the
    // standing tree scale. Index by 4 m squares, including large crowns.
    const crowns=new Map<number,Plant[]>();
    const bin=(x:number,z:number)=>Math.floor(x/4000)+128*Math.floor(z/4000);
    const add = (p: Plant) => {
      if (this.roads.has(p.x,p.z)||!allow(p)) return;
      plants.push(p);
      if (!small(p)) {
        trees.push(p);
        const reach=23.5*(p.scale??100);
        for(let j=Math.floor((p.z-reach)/4000);j<=Math.floor((p.z+reach)/4000);j++)
          for(let i=Math.floor((p.x-reach)/4000);i<=Math.floor((p.x+reach)/4000);i++){
            const key=i+j*128, bucket=crowns.get(key);
            if(bucket)bucket.push(p);
            else crowns.set(key,[p]);
          }
      }
    };
    const pinned=new Set(manual.filter(p=>p.form).map(p=>p.x*524288+p.z));
    for (const p of manual) add(p);
    // Distribute the limited near-tree templates across a broad painted
    // area instead of consuming the entire budget in its first rows.
    const rank=(k:number)=>this.depths[(k%this.columns*8+4)+(8*Math.floor(k/this.columns)+4)*this.side];
    const canopy = [...this.candidates].sort(
      (a,b)=>this.candidates.size>MAX_TREES ? hash(a,0,41)-hash(b,0,41) : rank(b)-rank(a),
    );
    for (const understory of [false, true]) {
      // Scatter the finite ground cover budget across the full forest.
      const spots = understory ? [...canopy].sort((a, b) => hash(a, 0, 25) - hash(b, 0, 25)) : canopy;
      for (const k of spots) {
        if (understory ? plants.length - trees.length >= MAX_GRASS : trees.length >= MAX_TREES) break;
        const i = k % this.columns,
          j = Math.floor(k/this.columns);
        for (let a = 0; a < (understory ? 4 : 1); a++) {
          const x = Math.round(
              (i - this.columns/2) * 2000 + (understory ? (a % 2) * 1000 + hash(i, j, a + 9) * 1000 : 250 + hash(i, j, 1) * 1500),
            ),
            z = Math.round((j - this.columns/2) * 2000 + (understory ? (a >> 1) * 1000 + hash(i, j, a + 14) * 1000 : 250 + hash(i, j, 2) * 1500));
          const at = index(x, z,this.side),
            depth = this.depths[at] / 1000;
          if (!depth||pinned.has(x*524288+z)) continue;
          // Thin generated trees before understory. Keep manual specimens
          // independent of the scatter density and all surviving scales stable.
          let cover=this.density[at]/255;
          if(this.roads.data){
            cover*=this.roads.verge(x,z);
            if(!understory)cover*=Math.min(this.roads.verge(x-500,z),this.roads.verge(x+500,z),
              this.roads.verge(x,z-500),this.roads.verge(x,z+500));
          }
          for(const pad of pads){
            const w=padWeight(pad,x,z);
            if(w && (!ground||Math.abs(ground(x,z)-pad.y)<2000))cover*=1-w;
          }
          if(cover<1 && hash(x,z,understory?92:91)>=(understory?Math.sqrt(cover):cover))continue;
          const factor = (this.sizes[at] * this.adjust[at]) / 100;
          const rnd = hash(i, j, a + 5);
          const near = crowns.get(bin(x,z))?.reduce(
            (d, p) => Math.min(d, ((x - p.x) ** 2 + (z - p.z) ** 2) / ((p.scale ?? 100) / 100) ** 2),
            Infinity,
          )??Infinity;
          const blend = this.blends?.[at];
          const mix = blend ? this.recipes[blend - 1] : undefined;
          if (mix) {
            // Separate density rolls for the canopy and understory. Species
            // weights favour pine in the interior and ferns beneath crowns.
            const [oak,pine,fern,grass] = mix;
            const bias = understory ? (near < 2100 ** 2 ? .8 : .2) : .75 - .55 * depth;
            const first = (understory ? fern : oak) * bias;
            const second = (understory ? grass : pine) * (1 - bias);
            if (hash(i,j,a+32+Number(understory)*10) * 100 >= (understory ? fern+grass : oak+pine)) continue;
            const left = hash(i,j,a+54) * (first + second) < first;
            if (understory) {
              if (plants.length-trees.length>=MAX_GRASS) break;
              if (near < 300 ** 2) continue;
              add({x,z,kind:left?"fern":"grass",scale:Math.round(Math.min(250,factor*(.75+rnd*.5)))});
            } else {
              const scale=Math.round(Math.min(250,Math.max(20,factor*(.66+depth*.65)*(.85+rnd*.3))));
              if (near < (1470+scale*3)**2) continue;
              add({x,z,kind:left?"oak":"pine",scale});
            }
            continue;
          }
          if (understory) {
            if (plants.length - trees.length >= MAX_GRASS) break;
            const patch=.5+.25*Math.sin(x*.0014+z*.00039)+.25*Math.sin(z*.00175-x*.00065);
            if (near < 300 ** 2 || rnd < .09+.37*patch) continue;
            add({ x, z, kind: near < (1550+800*patch) ** 2 ? "fern" : "grass", scale: Math.round(Math.min(210, factor * (0.52 + rnd * 0.73))) });
          } else {
            const scale = Math.round(Math.min(250, Math.max(20, factor * (0.34 + depth * 1.14) * (0.85 + 0.35 * rnd))));
            if (near < (1470 + scale * 3) ** 2 || (depth < 0.18 && rnd < 0.35)) continue;
            add({ x, z, kind: depth > 0.45 || rnd > 0.54 ? "pine" : "oak", scale });
          }
        }
      }
    }
    // Needles and broadleaf mulch follow surviving crowns, including lone trees.
    for (const p of trees)this.litter(p,false);
    return plants;
  }
  private litter(p:Plant,clear:boolean){
      const x = (p.x + this.half) / CELL - 0.5,
        z = (p.z + this.half) / CELL - 0.5,
        r = (p.scale ?? 100) * 0.083;
      for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(this.side - 1, z + r); j++)
        for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(this.side - 1, x + r); i++) {
          const q = (i + j * this.side) * 4 + 2;
          this.rgba[q] = clear ? 0 : Math.max(
            this.rgba[q],
            Math.round((p.kind === "oak" ? 178 : 255) * clamp(1 - ((i - x) ** 2 + (j - z) ** 2) / (r * r))),
          );
        }
  }
}
