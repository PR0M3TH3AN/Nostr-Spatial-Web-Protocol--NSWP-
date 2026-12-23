import { registerWireTiers } from "./editor-preview.js";
import { detailAt, ViewSample, type Detail } from "./detail.js";
import * as T from "three";
import { DRY, N, type Landscape } from "./landscape.js";
import type { WaterFX } from "./environment.js";

// Half metre samples. R = signed water column, G = distance to dry land.
// Neither changes when the camera, sky or wave clock moves.
const side = N / 2,
  capacity = 192;
/** Water with less area than this, or nowhere deeper, is a puddle. */
const puddle = { areaM2: 12, depthMm: 150 };
type Bed = (x: number, z: number, ceiling: number) => number;
// Re-index the same three rings at every distance. Keep both ends of logs
// on their original slope, including when they straddle the water line.
function rings(base: number, n: number, sides: number) {
  const out: number[] = [];
  for (let ring = 0; ring < 3; ring++) {
    const first = base + ring * n;
    for (let j = 0; j < sides; j++) {
      const id = first + Math.floor((j * n) / sides),
        next = first + Math.floor((((j + 1) % sides) * n) / sides);
      if (ring) out.push(id - n, id, next, next, next - n, id - n);
      if (ring !== 1 && j > 0 && j < sides - 1) {
        if (ring) out.push(first, next, id);
        else out.push(first, id, next);
      }
    }
  }
  return new Uint16Array(out);
}

export class Coast {
  readonly data = new Uint8Array(side * side * 2);
  readonly texture = new T.DataTexture(this.data, side, side, T.RGFormat);
  /** For a sea that rolls: the still water's depth from -2 to 8 m, and the distance to land up to 32 m. */
  readonly side = side;
  readonly far = new Uint8Array(side * side * 2);
  readonly farTexture = new T.DataTexture(this.far, side, side, T.RGFormat);
  private pieces?: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>;
  private sample = new ViewSample();
  private scatter: { center: T.Vector3; levels: Uint16Array[]; detail: Detail; size: number }[] = [];
  viewer(eye: T.Vector3) {
    if (!this.pieces?.visible || !this.sample.moved(eye)) return;
    let changed = false;
    for (const p of this.scatter) {
      const next = detailAt(p.center.distanceToSquared(eye), p.detail, 24 * p.size, 60 * p.size);
      if (next !== p.detail) {
        changed = true;
        p.detail = next;
      }
    }
    if (!changed) return;
    const g = this.pieces.geometry,
      ix = g.index!;
    let count = 0;
    for (const p of this.scatter) {
      const ids = p.levels[p.detail];
      ix.array.set(ids, count);
      count += ids.length;
    }
    g.setDrawRange(0, count);
    ix.clearUpdateRanges();
    ix.addUpdateRange(0, count);
    ix.needsUpdate = true;
  }
  constructor(private group: T.Group) {
    this.texture.magFilter = this.texture.minFilter = T.LinearFilter;
    this.farTexture.magFilter = this.farTexture.minFilter = T.LinearFilter;
  }
  /**
   * A puddle has no surf. Water smaller than this, or shallower, would be nothing but shore, and so nothing but foam: it is
   * told as lying far from land, which the foam reads as open water. Its depth, and so its colour, stays as it is.
   */
  private still(step: number) {
    const a = this.data, seen = new Uint8Array(side * side), pool: number[] = [], small = puddle.areaM2 / (step / 1000) ** 2, shallow = ((puddle.depthMm + 250) * 255) / 8000;
    for (let start = 0; start < seen.length; start++) {
      if (seen[start] || !a[2 * start + 1]) continue;
      seen[start] = 1; pool.length = 0; pool.push(start);
      let deepest = 0;
      for (let n = 0; n < pool.length; n++) {
        const k = pool[n], i = k % side;
        deepest = Math.max(deepest, a[2 * k]);
        for (const o of [i ? k - 1 : -1, i < side - 1 ? k + 1 : -1, k - side, k + side]) {
          if (o < 0 || o >= seen.length || seen[o] || !a[2 * o + 1]) continue;
          seen[o] = 1; pool.push(o);
        }
      }
      if (pool.length < small || deepest < shallow) for (const k of pool) a[2 * k + 1] = 255;
    }
  }
  private measure(plan: Landscape, sample: Bed) {
    const step = (plan.half * 2) / side, origin = plan.half - step / 2, depth = new Float32Array(side * side), away = new Float32Array(side * side);
    for (let j = 0, k = 0; j < side; j++)
      for (let i = 0; i < side; i++, k++) {
        const x = i * step - origin, z = j * step - origin, y = plan.level(x, z);
        const h = y === DRY ? NaN : sample(x, z, Infinity);
        depth[k] = y === DRY ? -2 : Number.isFinite(h) ? (y - h) / 1000 : 8;
      }
    // Where a wet point has land beside it, the water's edge lies between the two, as far along as the depths say.
    const metres = step / 1000, near = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]];
    for (let k = 0; k < away.length; k++) {
      if (depth[k] <= 0) continue;
      away[k] = 1000;
      for (const [a, b] of near) {
        const i = (k % side) + a, j = Math.floor(k / side) + b, o = i + j * side;
        if (i < 0 || j < 0 || i >= side || j >= side || depth[o] > 0) continue;
        away[k] = Math.min(away[k], (metres * depth[k]) / (depth[k] - depth[o]));
      }
    }
    for (const forward of [true, false])
      for (let n = 0; n < away.length; n++) {
        const k = forward ? n : away.length - 1 - n, i = k % side, d = forward ? -1 : 1, row = k + d * side;
        if (!away[k]) continue;
        const inRow = row >= 0 && row < away.length, before = forward ? i > 0 : i < side - 1, after = forward ? i < side - 1 : i > 0;
        if (before) away[k] = Math.min(away[k], away[k + d] + metres);
        if (inRow) away[k] = Math.min(away[k], away[row] + metres);
        if (inRow && before) away[k] = Math.min(away[k], away[row + d] + metres * 1.414);
        if (inRow && after) away[k] = Math.min(away[k], away[row - d] + metres * 1.414);
      }
    // Counting in steps leaves creases, and a wave would show each of them. The first step from land keeps its exact figure.
    for (let round = 0; round < 3; round++) {
      const was = away.slice();
      for (let k = side + 1; k < away.length - side - 1; k++) {
        const i = k % side;
        if (!i || i === side - 1 || was[k] < metres) continue;
        away[k] = (4 * was[k] + 2 * (was[k - 1] + was[k + 1] + was[k - side] + was[k + side]) + was[k - side - 1] + was[k - side + 1] + was[k + side - 1] + was[k + side + 1]) / 16;
      }
    }
    for (let k = 0; k < away.length; k++) {
      this.far[2 * k] = T.MathUtils.clamp(Math.round((depth[k] + 2) * 25.5), 0, 255);
      this.far[2 * k + 1] = Math.min(255, Math.round(away[k] * (255 / 32)));
    }
    this.farTexture.needsUpdate = true;
  }
  update(plan: Landscape | undefined, sample: Bed, fx?: WaterFX, keys?: string[]) {
    this.sample.invalidate();
    this.scatter.length = 0;
    if (!plan?.wet) {
      if (this.pieces) this.pieces.visible = false;
      return;
    }
    const step=plan.half*2/side, origin=plan.half-step/2;
    if (!keys || keys.length) {
      const dirty = new Uint8Array(64);
      for (const k of keys ?? []) {
        const [x, , z] = k.split(",").map(Number);
        dirty[x + 4 + 8 * (z + 4)] = 1;
      }
      const a = this.data;
      for (let j = 0; j < side; j++)
        for (let i = 0; i < side; i++) {
          const q = 2 * (i + j * side);
          if (!keys || plan.half>32000 || dirty[(i >> 4) + 8 * (j >> 4)]) {
            const x = i * step - origin,
              z = j * step - origin,
              y = plan.level(x, z);
            let d = -250;
            if (y !== DRY) {
              const h = sample(x, z, y + 500);
              d = y - (Number.isFinite(h) ? h : sample(x, z, Infinity));
              if (!Number.isFinite(d)) d = 7750;
            }
            a[q] = Math.min(255, Math.max(0, Math.round(((d + 250) * 255) / 8000)));
          }
          a[q + 1] = a[q] <= 8 ? 0 : 255;
        }
      // Chamfer distance, 32 units / metre. Never wrap across map edges.
      for (const direction of [1, -1]) {
        const jump = direction * 2,
          row = jump * side;
        for (let k = 0; k < side * side; k++) {
          const i = direction === 1 ? k : side * side - 1 - k,
            q = i * 2 + 1;
          if (!a[q]) continue;
          const left = i % side !== (direction === 1 ? 0 : side - 1);
          if (left) a[q] = Math.min(a[q], a[q - jump] + step*.032);
          if (i - direction * side >= 0 && i - direction * side < side * side) {
            a[q] = Math.min(a[q], a[q - row] + step*.032);
            if (left) a[q] = Math.min(a[q], a[q - row - jump] + Math.round(step*.046));
            if (i % side !== (direction === 1 ? side - 1 : 0)) a[q] = Math.min(a[q], a[q - row + jump] + Math.round(step*.046));
          }
        }
      }
      this.still(step);
      this.texture.needsUpdate = true;
      if (fx?.surf !== undefined) this.measure(plan, sample);
    }
    if (this.pieces) this.pieces.visible = false;
    if (!fx?.scatter) return;
    // Walk candidates in a deterministic permutation to spread the budget
    // across the whole coast. One batch, no physics objects or saved props.
    const xyz: number[] = [],
      rgb: number[] = [],
      indices: number[] = [];
    let count = 0,
      seed = 731;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < side * side && count < capacity; i++) {
      const k = (i * 3253) % (side * side),
        d = this.data[2 * k];
      if (d > 13 || d < 1) continue;
      seed = k + 191;
      random();
      if (random() > (fx.scatter / 100) * 0.52) continue;
      const x = step * (k % side) - origin,
        z = step * Math.floor(k / side) - origin,
        y = plan.level(x, z);
      const h = sample(x, z, y + 300);
      if (!Number.isFinite(h) || Math.abs(h - y) > 195) continue;
      const kind =
        fx.debris === "Shells"
          ? 1
          : fx.debris === "Pebbles"
            ? 0
            : fx.debris === "Driftwood"
              ? 2
              : random() < 0.12
                ? 2
                : random() < 0.4
                  ? 1
                  : 0;
      const shell = kind === 1,
        log = kind === 2,
        l = log ? 0.38 + random() * 0.62 : shell ? 0.052 + random() * 0.046 : 0.08 + random() * 0.24;
      const w = log ? 0.065 + random() * 0.07 : l * (0.55 + random() * 0.34);
      const angle = random() * 6.283,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const end = (sign: number) => sample(x + sign * l * c * 900, z + sign * l * s * 900, y + 350);
      const dh = (end(1) - end(-1)) / 2000;
      if (!Number.isFinite(dh) || Math.abs(dh) > l * 0.65) continue;
      const tint = new T.Color(log ? 0x86583c : shell ? 0xffe3bd : random() < 0.5 ? 0x867c6a : 0x667177).multiplyScalar(
        0.6 + random() * 0.65,
      );
      const n = shell ? 10 : 7,
        base = xyz.length / 3;
      const levels = [rings(base, n, 3), rings(base, n, 5), rings(base, n, n)];
      indices.push(...levels[2]);
      this.scatter.push({
        levels,
        detail: 2,
        center: new T.Vector3(x / 1000, h / 1000, z / 1000),
        size: Math.max(0.14, w),
      });
      for (let ring = 0; ring < 3; ring++)
        for (let j = 0; j < n; j++) {
          const theta = (j * 2 * Math.PI) / n;
          const a = ring - 1,
            u = a * l,
            radius = log
              ? 0.87 + 0.13 * random()
              : shell
                ? [0.16, 1, 0.74][ring]
                : [0.42, 0.97, 0.5][ring] * (0.8 + random() * 0.35);
          const v = w * Math.cos(theta) * radius;
          const shade = shell && j % 2 ? 0.7 : 1;
          xyz.push(
            x / 1000 + c * u - s * v,
            h / 1000 + a * dh + w * ((shell ? 0.19 : 0.22) + Math.sin(theta) * radius * (shell ? 0.38 : 0.78)),
            z / 1000 + s * u + c * v,
          );
          rgb.push(tint.r * shade, tint.g * shade, tint.b * shade);
        }
      count++;
    }
    if (!count) return;
    const mesh = (this.pieces ??= new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    ));
    if (!mesh.parent) this.group.add(mesh);
    mesh.name = "forge-strand";
    mesh.visible = true;
    mesh.geometry.dispose();
    const g = (mesh.geometry = new T.BufferGeometry());
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(indices);
    registerWireTiers(mesh,paint=>{
      for (const p of this.scatter) for (const i of p.levels[p.detail]) paint(i,4-2*p.detail);
    });
    g.setDrawRange(0, indices.length);
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }
}
