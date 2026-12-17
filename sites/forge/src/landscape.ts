// One bounded plan for water, hand-painted ground and generated planting.
// Work in recipe space, irrespective of the visitor's scale or origin.
import { blendBreaks,drop,cascade,resolveMouths,steepBank } from "./voxel/basins.js";
import { MAX_TREES, MAX_GRASS, type ForestMix, type Studio, type Plant, type Mark } from "./voxel/studio.js";
export const N = 256,
  CELL = 64000 / N,
  DRY = -32768;
export const materials = ["restore", "grass", "soil", "rock", "sand"] as const;
export const waterTools = ["pond", "river", "drain"] as const;
export const small = (p: Plant) => p.kind === "grass" || p.kind === "fern";
export const index = (x: number, z: number) =>
  Math.abs(x) > 32000 || Math.abs(z) > 32000
    ? -1
    : Math.min(N - 1, Math.floor((x + 32000) / CELL)) + N * Math.min(N - 1, Math.floor((z + 32000) / CELL));
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const hash = (x: number, z: number, s: number) => {
  let v = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(s, 83492791);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
};

// Visit only the tiles reached by each capsule. In overlapping segments
// apply the closest sample once, independent of pointer sampling rate.
import {Roads} from "./roads.js";
export class Landscape {
  readonly roads=new Roads();
  levels = new Int16Array(N * N).fill(DRY);
  grade = new Uint8Array(N * N);
  bank = new Uint8Array(N*N);
  // Signed cross-stream distance for falling filaments, independent
  // of the compass direction of a painted channel.
  lateral?: Int16Array;
  reach?: Uint16Array;
  readonly rivers: Mark[] = [];
  private pools?: Int16Array;
  private rims?: Uint8Array;
  flow = new Int8Array(N * N * 2);
  rgba = new Uint8Array(N * N * 4);
  private depths = new Uint16Array(N * N);
  // Store a stroke index per cell only when the world has a custom mix.
  private blends?: Uint16Array;
  private recipes: ForestMix[] = [];
  private sizes = new Uint16Array(N * N);
  private touched = new Uint32Array(N * N);
  private best = new Float32Array(N * N);
  private adjust = new Uint16Array(N * N);
  private candidates = new Set<number>();
  get wet() {
    return this.levels.some((v) => v !== DRY);
  }
  level(x: number, z: number) {
    return this.levels[index(x, z)] ?? DRY;
  }
  private stamp(m: Mark, id:number) {
    const { kind, points, radius: r } = m;
    const blend = m.mix ? this.recipes.push(m.mix) : 0;
    if (blend) this.blends ??= new Uint16Array(N*N);
    const pigment = materials.findIndex((k) => k === kind),
      water = waterTools.some((k) => k === kind);
    if (kind==="river") {
      this.lateral ??= new Int16Array(N*N);
      this.reach ??= new Uint16Array(N*N);
    }
    if (kind==="pond") {
      this.pools ??= new Int16Array(N*N).fill(DRY);
      this.rims ??= new Uint8Array(N*N);
    }
    let count = 0;
    const pixel = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + 32000) / CELL)));
    for (let k = points.length === 1 ? 0 : 1; k < points.length; k++) {
      const [x, z, h] = points[Math.max(0, k - 1)],
        [u, v, w] = points[k];
      const dx = u - x,
        dz = v - z,
        len2 = dx * dx + dz * dz || 1;
      const x1 = pixel(Math.max(x, u) + r),
        z1 = pixel(Math.max(z, v) + r);
      const x0 = pixel(Math.min(x, u) - r);
      for (let j = pixel(Math.min(z, v) - r); j <= z1; j++)
        for (let i = x0; i <= x1; i++) {
          const px = (i + 0.5) * CELL - 32000 - x,
            pz = (j + 0.5) * CELL - 32000 - z;
          const t = clamp((px * dx + pz * dz) / len2),
            d2 = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
          const a = i + j * N,
            q = a * 4;
          if (d2 >= r * r || (this.best[a] && d2 + 1 >= this.best[a])) continue;
          if (!this.best[a]) this.touched[count++] = a;
          this.best[a] = d2 + 1;
          if (water) {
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
                continue;
              }
            }
            const pool=kind==="river" ? this.pools?.[a]??DRY : DRY;
            this.bank[a] = kind==="drain" ? 0 : pool!==DRY ? Math.min(rim,this.rims![a]) : rim;
            if (pool>=y) {
              this.levels[a]=pool;
              this.grade[a]=this.flow[2*a]=this.flow[2*a+1]=0;
              this.rgba[q+3]=0;
              continue;
            }
            if (kind==="river") this.reach![a]=id;
            this.grade[a] = kind === "river" ? Math.round(255 * clamp((h - w) / length)) : 0;
            if (this.lateral) this.lateral[a]=kind==="river" ? Math.max(-32767,Math.min(32767,Math.round(side))) : 0;
            this.levels[a] = kind === "drain" ? DRY : y;
            this.rgba[q + 3] = kind === "drain" ? 1 : 0;
            const speed = kind === "river" ? 100 / Math.sqrt(len2) : 0;
            this.flow[2 * a] = Math.round(dx * speed);
            this.flow[2 * a + 1] = Math.round(dz * speed);
          } else if (pigment >= 0) {
            const weight = Math.round(255 * clamp((1 - Math.sqrt(d2) / r) * 3));
            if (pigment === 0) {
              this.rgba[q + 1] = 0;
              this.rgba[q] = 0;
            } else {
              this.rgba[q + 1] = this.rgba[q] === pigment * 60 ? Math.max(weight, this.rgba[q + 1]) : weight;
              this.rgba[q] = pigment * 60;
            }
          } else if (kind === "forest") {
            const depth = Math.round(1000 * (1 - Math.sqrt(d2) / r));
            if (blend || this.blends?.[a] || depth >= this.depths[a]) {
              if (this.blends) this.blends[a] = blend;
              this.depths[a] = depth;
              this.sizes[a] = m.scale ?? 100;
              this.candidates.add((i >> 3) + (j >> 3) * 32);
            }
          } else if (kind === "clear") {
            this.depths[a] = 0;
            this.adjust[a] = 100;
          }
        }
    }
    for (let i = 0; i < count; i++) {
      const a = this.touched[i];
      this.best[a] = 0;
      if (this.depths[a] && (kind === "grow" || kind === "shrink"))
        this.adjust[a] = Math.min(400, Math.max(15, Math.round((this.adjust[a] || 100) * (kind === "grow" ? 1.25 : 0.8))));
    }
  }
  // Manual placements have first claim on the world budget. Generate the
  // canopy before the understory so shade can select ferns instead of grass.
  compile(s: Studio, manual: Plant[], allow: (p: Plant) => boolean) {
    this.grade.fill(0);this.bank.fill(0);
    this.levels.fill(DRY);
    this.pools?.fill(DRY);
    this.flow.fill(0);
    this.rgba.fill(0);
    this.depths.fill(0);
    this.sizes.fill(0);
    this.recipes.length = 0;
    this.blends?.fill(0);
    this.adjust.fill(100);
    this.candidates.clear();
    this.roads.update(s.marks);
    this.rivers.length=0;
    for (const m of resolveMouths(s.marks ?? [])) {
      if(m.facing || m.kind==="road" || m.kind==="unroad" || m.falls?.layer)continue;
      if(m.kind==="river") this.rivers.push(m);
      this.stamp(m,this.rivers.length);
    }
    if (s.sea !== undefined) {
      for (let i = 0; i < this.levels.length; i++) {
        if (this.rgba[i * 4 + 3] === 1) continue; // Explicitly drained.
        if (this.levels[i] <= s.sea) {
          this.levels[i] = s.sea;
          this.grade[i] = this.bank[i]=0;
          this.flow[2 * i] = this.flow[2 * i + 1] = 0;
        }
      }
    }
    if(this.rivers.some(steepBank)){
      const moving=new Uint8Array(N*N);
      for(let i=0;i<moving.length;i++)if(this.flow[2*i]||this.flow[2*i+1])moving[i]=1;
      blendBreaks(this.levels,N,moving,DRY);
    }
    // A one-cell damp fringe outside local banks. Do not blend a dry zero
    // into the height of a nearby pool when two layers intersect.
    for (let i = 0; i < this.levels.length; i++) {
      this.rgba[i * 4 + 3] = 0;
      if (this.levels[i] !== DRY) this.rgba[i * 4 + 3] = Math.max(2, Math.min(255, Math.round((this.levels[i] + 8000) / 125)));
      else if (
        (i % N > 0 && this.levels[i - 1] !== DRY) ||
        (i % N < N - 1 && this.levels[i + 1] !== DRY) ||
        this.levels[i - N] > DRY ||
        this.levels[i + N] > DRY
      )
        this.rgba[i * 4 + 3] = 1;
    }
    const plants: Plant[] = [],
      trees: Plant[] = [];
    const add = (p: Plant) => {
      if (this.roads.has(p.x,p.z)||!allow(p)) return;
      plants.push(p);
      if (!small(p)) trees.push(p);
    };
    const pinned=new Set(manual.filter(p=>p.form).map(p=>p.x*65536+p.z));
    for (const p of manual) add(p);
    const canopy = [...this.candidates].sort(
      (a, b) => this.depths[(b % 32) * 8 + 4 + (8 * (b >> 5) + 4) * N] - this.depths[(a % 32) * 8 + 4 + (8 * (a >> 5) + 4) * N],
    );
    for (const understory of [false, true]) {
      // Scatter the finite ground cover budget across the full forest.
      const spots = understory ? [...canopy].sort((a, b) => hash(a, 0, 25) - hash(b, 0, 25)) : canopy;
      for (const k of spots) {
        if (understory ? plants.length - trees.length >= MAX_GRASS : trees.length >= MAX_TREES) break;
        const i = k % 32,
          j = k >> 5;
        for (let a = 0; a < (understory ? 4 : 1); a++) {
          const x = Math.round(
              (i - 16) * 2000 + (understory ? (a % 2) * 1000 + hash(i, j, a + 9) * 1000 : 250 + hash(i, j, 1) * 1500),
            ),
            z = Math.round((j - 16) * 2000 + (understory ? (a >> 1) * 1000 + hash(i, j, a + 14) * 1000 : 250 + hash(i, j, 2) * 1500));
          const at = index(x, z),
            depth = this.depths[at] / 1000;
          if (!depth||pinned.has(x*65536+z)) continue;
          const factor = (this.sizes[at] * this.adjust[at]) / 100;
          const rnd = hash(i, j, a + 5);
          const near = trees.reduce(
            (d, p) => Math.min(d, ((x - p.x) ** 2 + (z - p.z) ** 2) / ((p.scale ?? 100) / 100) ** 2),
            Infinity,
          );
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
    for (const p of trees) {
      const x = (p.x + 32000) / CELL - 0.5,
        z = (p.z + 32000) / CELL - 0.5,
        r = (p.scale ?? 100) * 0.083;
      for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(N - 1, z + r); j++)
        for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(N - 1, x + r); i++) {
          const q = (i + j * N) * 4 + 2;
          this.rgba[q] = Math.max(
            this.rgba[q],
            Math.round((p.kind === "oak" ? 178 : 255) * clamp(1 - ((i - x) ** 2 + (j - z) ** 2) / (r * r))),
          );
        }
    }
    return plants;
  }
}
