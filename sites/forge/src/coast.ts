import { registerWireTiers } from "./editor-preview.js";
import { detailAt, ViewSample, type Detail } from "./detail.js";
import * as T from "three";
import { CELL, DRY, type Landscape } from "./landscape.js";
import { heights, type Heights } from "./voxel/hydrology.js";
import type { WaterFX } from "./environment.js";
import { COLUMN, SAMPLES, chunkColumns, type ShoreGround } from "./voxel/shore-ground.js";
import { SeaReach } from "./sea-reach.js";
import type { OwnBodies } from "./own-bodies.js";

// Half metre samples on the smallest map, one for each metre on the larger ones.
// R = signed water column, G = distance to dry land. For a sea that rolls, B = the
// still water's depth from -2 to 8 m, A = the distance to land up to 32 m.
// Nothing here changes when the camera, sky or wave clock moves.
const capacity = 192, strand = 128;
/** Water with less area than this, or nowhere deeper, is a puddle. */
const puddle = { areaM2: 12, depthMm: 150 };
/** The sea's distances are counted a little further than they are told, so that smoothing meets no edge. */
const FAR = 40;
type Bed = (x: number, z: number, ceiling: number) => number;
/** Reads the exact ground of a large map, by columns. */
export type Land = (columns: number[]) => ShoreGround;
/** A whole shore as a worker worked it out, for one plan and a sea that rolls or lies still. */
export type ReadyShore = ReturnType<Coast["pack"]>;
/** A point and those beside it, itself first. */
const around = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;
type Rect = { x0: number; z0: number; x1: number; z1: number };
const none = (): Rect => ({ x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity });
function reach(r: Rect, x: number, z: number) {
  if (x < r.x0) r.x0 = x;
  if (x > r.x1) r.x1 = x;
  if (z < r.z0) r.z0 = z;
  if (z > r.z1) r.z1 = z;
}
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
  side = 0;
  /** Which of the water a rolling sea may move. */
  readonly reach = new SeaReach();
  /** The waters with settings of their own, as the surface was built. */
  own?: OwnBodies;
  data = new Uint8Array(0);
  readonly texture = new T.DataTexture(this.data, 1, 1, T.RGBAFormat);
  private half = 0;
  step = 0;
  levels: Heights = new Int16Array(0);
  /** The ground each depth was taken from, so that a stroke elsewhere asks for nothing here. */
  private ground = new Float32Array(0);
  private known = new Uint8Array(0);
  private hollow = new Uint8Array(0);
  private puddles = new Uint8Array(0);
  private seen = new Uint8Array(0);
  private plan?: Landscape;
  private staged?: ShoreGround;
  private untouched?: ReadonlySet<number>;
  private ready?: { plan: Landscape; ready: ReadyShore };
  private rolls = false;
  // B and A belong to the swell when it rolls. Otherwise they are free
  // for the roofs above a flood. Switching back measures the entire sea.
  private shoreRevision = 0;
  get stillShore() { return this.rolls ? undefined : this.shoreRevision; }
  roofsChanged() { this.upload(); }
  private asked = false;
  /** The card has not taken the last whole picture yet, so a part of it would be all it gets. */
  private whole = true;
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
    this.texture.onUpdate = () => { this.whole = false; };
    this.resize(32000);
  }
  private resize(half: number) {
    if (this.half === half) return;
    this.half = half;
    this.side = half > 32000 ? half / 500 : 128;
    this.step = (half * 2) / this.side;
    const n = this.side ** 2, columns = ((half * 2) / COLUMN) ** 2;
    this.data = new Uint8Array(n * 4);
    this.shoreRevision++;
    this.levels = new Int16Array(n).fill(DRY);
    this.ground = new Float32Array(n).fill(NaN);
    this.puddles = new Uint8Array(n);
    this.seen = new Uint8Array(n);
    this.known = new Uint8Array(columns);
    this.hollow = new Uint8Array(columns);
    this.plan = undefined;
    this.texture.dispose();
    this.texture.image = { data: this.data, width: this.side, height: this.side };
    this.upload();
  }
  private upload(r?: Rect) {
    const { texture, side } = this;
    texture.needsUpdate = true;
    if (!r) this.whole = true;
    if (this.whole || (r!.z1 - r!.z0) * 2 > side || texture.updateRanges.length > side * 2) {
      texture.clearUpdateRanges();
      this.whole = true;
      return;
    }
    for (let z = r!.z0; z <= r!.z1; z++) texture.addUpdateRange(4 * (r!.x0 + side * z), 4 * (r!.x1 - r!.x0 + 1));
  }
  private grown(r: Rect, by: number): Rect {
    const last = this.side - 1;
    return { x0: Math.max(0, r.x0 - by), z0: Math.max(0, r.z0 - by), x1: Math.min(last, r.x1 + by), z1: Math.min(last, r.z1 + by) };
  }
  /** Which of these columns the shore has not read yet, for a map of this size. */
  unread(columns: number[], half: number) {
    return half === this.half ? columns.filter((c) => !this.known[c]) : columns;
  }
  /** This ground has changed. It is read again when the shore is next brought up to date. */
  stale(columns: Iterable<number>) {
    for (const c of columns) this.known[c] = 0;
  }
  /** Ground the worker has read already, for the next update. `still`: columns of the changed chunks that keep theirs, so nobody read them. */
  stage(ground?: ShoreGround, still?: ReadonlySet<number>) {
    this.staged = ground;
    this.untouched = ground && still;
  }
  /** A whole shore that is worked out already, for the next update. */
  prepare(shore?: { plan: Landscape; ready: ReadyShore }) {
    this.ready = shore;
  }
  pack() {
    const { half, data, levels, ground, known, hollow, puddles, rolls, asked } = this;
    return { half, data, levels, ground, known, hollow, puddles, rolls, asked, reach: asked ? this.reach.pack() : undefined };
  }
  private adopt(from: ReadyShore, plan: Landscape) {
    this.resize(from.half);
    const { data, levels, ground, known, hollow, puddles, rolls, asked } = from;
    Object.assign(this, { data, levels, ground, known, hollow, puddles, rolls, asked, plan });
    this.shoreRevision++;
    this.texture.image = { data, width: this.side, height: this.side };
    this.upload();
    if (from.reach) this.reach.take(from.reach, plan);
    else { this.reach.parted.value = false; this.reach.lakes = undefined; }
  }
  private install(g: ShoreGround, sample: Bed, changed: Rect) {
    const { side, step, levels, ground } = this, n = side / SAMPLES, origin = this.half - step / 2;
    for (let c = 0, at = 0; c < g.columns.length; c++, at += SAMPLES ** 2) {
      const column = g.columns[c];
      if (this.known[column] !== 0) continue;
      this.known[column] = 1;
      this.hollow[column] = g.hollow[c];
      const x = (column % n) * SAMPLES, z = Math.floor(column / n) * SAMPLES;
      for (let j = 0; j < SAMPLES; j++)
        for (let i = 0, k = x + (z + j) * side; i < SAMPLES; i++, k++) {
          const level = levels[k];
          let y = g.tops[at + i + j * SAMPLES];
          if (g.hollow[c] && level !== DRY && y > level + 500) {
            // Under a roof of rock the drawn ground tells how deep it is. The exact one only knows the roof.
            const under = sample((x + i) * step - origin, (z + j) * step - origin, level + 500);
            if (Number.isFinite(under)) y = under;
          }
          if (level !== DRY && ground[k] !== y) reach(changed, x + i, z + j);
          ground[k] = y;
        }
    }
  }
  /** Take the water's level at every sample. Says where it changed. */
  private take(plan: Landscape, changed: Rect) {
    const { side, levels } = this, next = heights(side * side, plan.tall).fill(DRY), cells = this.step / CELL;
    for (const p of plan.channels.values())
      for (let z = Math.ceil(p.z / cells); z < (p.z + p.width) / cells; z++)
        for (let x = Math.ceil(p.x / cells); x < (p.x + p.width) / cells; x++)
          next[x + z * side] = p.levels[p.at(x * cells + cells / 2, z * cells + cells / 2)];
    const n = side / SAMPLES, large = this.half > 32000;
    for (let z = 0, k = 0; z < side; z++)
      for (let x = 0; x < side; x++, k++) {
        if (next[k] === levels[k]) continue;
        reach(changed, x, z);
        // What lies under a roof was looked up from the old level.
        const column = (x >> 3) + n * (z >> 3);
        if (large && this.hollow[column]) this.known[column] = 0;
      }
    this.levels = next;
  }
  /** Read the ground of every column that holds water and is not known. */
  private read(sample: Bed, changed: Rect, land?: Land) {
    const { side, step, levels, known } = this, per = COLUMN / step, n = side / per, origin = this.half - step / 2, ask: number[] = [];
    for (let c = 0; c < known.length; c++) {
      if (known[c]) continue;
      const x = (c % n) * per, z = Math.floor(c / n) * per;
      let wet = false;
      for (let j = z; j < z + per; j++)
        for (let i = x; i < x + per; i++) {
          const k = i + j * side, y = levels[k];
          if (y === DRY) continue;
          wet = true;
          if (land) continue;
          const u = i * step - origin, v = j * step - origin;
          let h = sample(u, v, y + 500);
          if (!Number.isFinite(h)) h = sample(u, v, Infinity);
          if (!Number.isFinite(h)) h = -Infinity;
          if (h !== this.ground[k]) reach(changed, i, j);
          this.ground[k] = h;
        }
      if (!wet) continue;
      if (land) ask.push(c);
      else known[c] = 1;
    }
    if (land && ask.length) this.install(land(ask), sample, changed);
  }
  /** The still water's depth in millimetres, or less than nothing on land. */
  depth(k: number) {
    const y = this.levels[k];
    if (y === DRY) return -2000;
    const h = this.ground[k];
    return h === -Infinity ? 8000 : y - h;
  }
  /** Goes up whenever a depth, or what is closed in, may be another. */
  get revision() { return this.texture.version + this.reach.texture.version; }
  /** For each point at the sea's level: 1 for the open sea, 2 for closed in, 0 while nobody asked. */
  private bodies = new Uint8Array(0);
  private bodiesAt = -1;
  /** Whether water at the sea's level is closed in by land here. On the bank, the water beside it tells. */
  closed(x: number, z: number) {
    const { side, levels } = this, sea = this.plan?.sea;
    for (const [i, j] of around) {
      const u = x + i, v = z + j, k = u + v * side;
      if (u < 0 || v < 0 || u >= side || v >= side || levels[k] !== sea || !(this.depth(k) > 0)) continue;
      // A rolling sea knows it already, and the waves go by that.
      return this.rolls ? !this.reach.waves(k) : this.body(k) === 2;
    }
    return false;
  }
  private body(start: number) {
    const { side, levels } = this, sea = this.plan?.sea, last = side * side;
    if (this.bodiesAt !== this.revision || this.bodies.length !== last) { this.bodies = new Uint8Array(last); this.bodiesAt = this.revision; }
    const { bodies } = this;
    if (bodies[start]) return bodies[start];
    // Follow this water only until it meets the map's edge.
    const all = [start], todo = [start];
    let open = false;
    bodies[start] = 2;
    while (todo.length && !open) {
      const k = todo.pop()!, x = k % side;
      open = !x || x === side - 1 || k < side || k >= last - side;
      if (!open) for (const o of [k - 1, k + 1, k - side, k + side]) {
        if (bodies[o] === 1) open = true;
        else if (!bodies[o] && levels[o] === sea && this.depth(o) > 0) { bodies[o] = 2; all.push(o); todo.push(o); }
      }
    }
    if (open) for (const k of all) bodies[k] = 1;
    return bodies[start];
  }
  /**
   * A puddle has no surf. Water smaller than this, or shallower, would be nothing but shore, and so nothing but foam: it is
   * told as lying far from land, which the foam reads as open water. Its depth, and so its colour, stays as it is.
   * Looks only at water that touches the change, and only until it is clear that it is no puddle. Says where that changed.
   */
  private still(around: Rect): Rect {
    const { data: a, side, seen, puddles } = this, pool: number[] = [], all: number[] = [], out = none();
    const small = puddle.areaM2 / (this.step / 1000) ** 2, shallow = ((puddle.depthMm + 250) * 255) / 8000;
    const wet = (k: number) => a[4 * k] > 8, last = side * side;
    const beside = (k: number) => [k % side ? k - 1 : -1, k % side < side - 1 ? k + 1 : -1, k - side, k + side < last ? k + side : -1];
    for (let z = around.z0; z <= around.z1; z++)
      for (let x = around.x0; x <= around.x1; x++) {
        const start = x + z * side;
        if (!wet(start)) { puddles[start] = 0; continue; }
        let deepest = 0, large = seen[start] === 2;
        pool.length = 0;
        if (!seen[start]) { pool.push(start); seen[start] = 1; }
        for (let n = 0; n < pool.length && !large; n++) {
          const k = pool[n];
          deepest = Math.max(deepest, a[4 * k]);
          for (const o of beside(k)) {
            if (o < 0 || !wet(o)) continue;
            if (seen[o] === 2) large = true;
            else if (!seen[o]) { seen[o] = 1; pool.push(o); }
          }
          large ||= pool.length >= small && deepest >= shallow;
        }
        for (const k of pool) { seen[k] = large ? 2 : 3; all.push(k); }
        if (!large) {
          for (const k of pool) if (!puddles[k]) { puddles[k] = 1; reach(out, k % side, Math.floor(k / side)); }
        } else if (puddles[start]) {
          // It was a puddle and has joined a larger water: so has all of it that lies outside the change.
          pool.length = 0; pool.push(start); puddles[start] = 0;
          for (let n = 0; n < pool.length; n++) {
            reach(out, pool[n] % side, Math.floor(pool[n] / side));
            for (const o of beside(pool[n])) if (o >= 0 && puddles[o] && wet(o)) { puddles[o] = 0; pool.push(o); }
          }
        }
      }
    for (const k of all) seen[k] = 0;
    return out;
  }
  /** Distance to land up to eight metres, in 32 parts of a metre. Never wraps across map edges. */
  private near(changed: Rect): Rect {
    const { data: a, side, step } = this, far = Math.ceil(255 / (step * 0.032));
    for (let z = changed.z0; z <= changed.z1; z++)
      for (let x = changed.x0; x <= changed.x1; x++) {
        const k = x + z * side;
        a[4 * k] = Math.min(255, Math.max(0, Math.round(((this.depth(k) + 250) * 255) / 8000)));
      }
    const turned = this.still(this.grown(changed, 1)), r = this.grown(changed, far);
    if (turned.x0 <= turned.x1) { reach(r, turned.x0, turned.z0); reach(r, turned.x1, turned.z1); }
    const w = this.grown(r, far), wide = w.x1 - w.x0 + 1, high = w.z1 - w.z0 + 1, away = new Uint8Array(wide * high);
    for (let z = 0, k = 0; z < high; z++) for (let x = 0; x < wide; x++, k++) away[k] = a[4 * (w.x0 + x + (w.z0 + z) * side)] <= 8 ? 0 : 255;
    const straight = step * 0.032, across = Math.round(step * 0.046);
    for (const d of [1, -1])
      for (let n = 0; n < away.length; n++) {
        const k = d === 1 ? n : away.length - 1 - n, row = k - d * wide, i = k % wide;
        if (!away[k]) continue;
        const before = i !== (d === 1 ? 0 : wide - 1);
        if (before) away[k] = Math.min(away[k], away[k - d] + straight);
        if (row >= 0 && row < away.length) {
          away[k] = Math.min(away[k], away[row] + straight);
          if (before) away[k] = Math.min(away[k], away[row - d] + across);
          if (i !== (d === 1 ? wide - 1 : 0)) away[k] = Math.min(away[k], away[row + d] + across);
        }
      }
    for (let z = r.z0; z <= r.z1; z++)
      for (let x = r.x0; x <= r.x1; x++) {
        const k = x + z * side;
        a[4 * k + 1] = this.puddles[k] ? 255 : away[x - w.x0 + (z - w.z0) * wide];
      }
    return r;
  }
  private measure(changed: Rect): Rect {
    this.shoreRevision++;
    const { side } = this, metres = this.step / 1000, r = this.grown(changed, Math.ceil(37 / metres) + 4), w = this.grown(r, Math.ceil(FAR / metres) + 4);
    // One more point on every side, further from land than any other, so that no step has to ask where the map ends.
    const wide = w.x1 - w.x0 + 3, high = w.z1 - w.z0 + 3, depth = new Float32Array(wide * high).fill(NaN), away = new Float32Array(wide * high).fill(1000);
    for (let z = 1; z < high - 1; z++)
      for (let x = 1, k = z * wide + 1, from = w.x0 + (w.z0 + z - 1) * side; x < wide - 1; x++, k++, from++) depth[k] = this.depth(from) / 1000;
    // Where a wet point has land beside it, the water's edge lies between the two, as far along as the depths say.
    for (let z = 1; z < high - 1; z++)
      for (let x = 1, k = z * wide + 1; x < wide - 1; x++, k++) {
        const d = depth[k];
        if (d <= 0) { away[k] = 0; continue; }
        const east = depth[k + 1], west = depth[k - 1], south = depth[k + wide], north = depth[k - wide];
        let least = FAR;
        if (east <= 0) least = Math.min(least, (metres * d) / (d - east));
        if (west <= 0) least = Math.min(least, (metres * d) / (d - west));
        if (south <= 0) least = Math.min(least, (metres * d) / (d - south));
        if (north <= 0) least = Math.min(least, (metres * d) / (d - north));
        away[k] = least;
      }
    const across = metres * 1.414;
    for (const d of [-1, 1])
      for (let z = 1; z < high - 1; z++)
        for (let x = 1, k = d < 0 ? z * wide + 1 : (high - 1 - z) * wide + wide - 2; x < wide - 1; x++, k -= d) {
          let v = away[k];
          if (!v) continue;
          const row = k + d * wide, a = away[k + d] + metres, b = away[row] + metres, c = away[row + d] + across, e = away[row - d] + across;
          if (a < v) v = a;
          if (b < v) v = b;
          if (c < v) v = c;
          if (e < v) v = e;
          away[k] = v;
        }
    // Counting in steps leaves creases, and a wave would show each of them. The first step from land keeps its exact figure.
    const was = new Float32Array(away.length);
    for (let round = 0; round < 3; round++) {
      was.set(away);
      for (let z = 2; z < high - 2; z++)
        for (let x = 2, k = z * wide + 2; x < wide - 2; x++, k++) {
          const v = was[k];
          if (v < metres) continue;
          away[k] = (4 * v + 2 * (was[k - 1] + was[k + 1] + was[k - wide] + was[k + wide]) + was[k - wide - 1] + was[k - wide + 1] + was[k + wide - 1] + was[k + wide + 1]) / 16;
        }
    }
    for (let z = r.z0; z <= r.z1; z++)
      for (let x = r.x0; x <= r.x1; x++) {
        const k = x - w.x0 + 1 + (z - w.z0 + 1) * wide, q = 4 * (x + z * side);
        this.data[q + 2] = Math.min(255, Math.max(0, Math.round((depth[k] + 2) * 25.5)));
        this.data[q + 3] = Math.min(255, Math.round(away[k] * (255 / 32)));
      }
    return r;
  }
  /**
   * The water is the same and no ground beside it changed (`wets` in landing-job.ts): there is nothing to do but go on with
   * this plan. The changed ground is read when the shore is next brought up to date. False: it has to look for itself.
   */
  goOn(plan: Landscape | undefined, keys: readonly string[]) {
    if (!plan?.wet || !this.plan || plan.half !== this.half || this.staged || this.ready) return false;
    this.stale(chunkColumns(keys, plan.half));
    this.plan = plan;
    return true;
  }
  /**
   * Bring the shore up to date. `keys` are the chunks whose ground changed, all of them where they are left out.
   * With `land`, a large map's ground is read exactly, and `water` says that the levels may have changed as well.
   */
  update(plan: Landscape | undefined, sample: Bed, fx?: WaterFX, keys?: string[], land?: Land, water = !keys) {
    const again = water || this.plan !== plan, ready = this.ready;
    this.ready = undefined;
    this.sample.invalidate();
    this.scatter.length = 0;
    if (!plan?.wet) {
      if (this.pieces) this.pieces.visible = false;
      this.staged = this.untouched = undefined;
      // Without water nobody keeps the ground up to date.
      this.known.fill(0);
      this.plan = undefined;
      return;
    }
    if (ready?.plan === plan && !keys && ready.ready.rolls === (fx?.surf !== undefined)) {
      this.adopt(ready.ready, plan);
      // What the worker couldn't see is read here. Mostly nothing is different there.
      this.work(plan, sample, fx, [], land, false, true);
    } else this.work(plan, sample, fx, keys, land, again);
    this.strew(plan, sample, fx);
  }
  private work(plan: Landscape, sample: Bed, fx: WaterFX | undefined, keys: string[] | undefined, land: Land | undefined, again: boolean, fresh = false) {
    this.resize(plan.half);
    const { side } = this, rolls = fx?.surf !== undefined, changed = none();
    if (keys) this.stale([...chunkColumns(keys, plan.half)].filter((c) => !this.untouched?.has(c)));
    else this.known.fill(0);
    if (again) this.take(plan, changed);
    this.plan = plan;
    if (this.staged) this.install(this.staged, sample, changed);
    this.staged = this.untouched = undefined;
    this.read(sample, changed, plan.half > 32000 ? land : undefined);
    if (changed.x0 <= changed.x1 || (rolls && !this.rolls)) {
      const part = changed.x0 <= changed.x1 ? this.near(changed) : none();
      if (rolls) {
        const r = this.measure(this.rolls ? changed : { x0: 0, z0: 0, x1: side - 1, z1: side - 1 });
        reach(part, r.x0, r.z0); reach(part, r.x1, r.z1);
      }
      this.upload(part);
    }
    // Lakes at the sea's level are found the same way, also where the sea lies still.
    const asked = rolls || !!this.own?.spots.length;
    if (asked && plan.sea !== undefined) {
      if (again || !this.asked || (fresh && changed.x0 <= changed.x1)) this.reach.settle(plan, plan.sea, this, this.own);
      else this.reach.touch(changed, this);
    } else { this.reach.parted.value = false; this.reach.lakes = undefined; }
    this.asked = asked;
    this.rolls = rolls;
  }
  /** Shells, pebbles and driftwood along the water. */
  private strew(plan: Landscape, sample: Bed, fx?: WaterFX) {
    const { side } = this;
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
    // The same places on every map of one size, however fine its shore is read.
    const apart = (plan.half * 2) / strand, origin = plan.half - apart / 2, fine = side / strand;
    for (let i = 0; i < strand * strand && count < capacity; i++) {
      const k = (i * 3253) % (strand * strand),
        d = this.data[4 * (Math.floor(((k % strand) + 0.5) * fine) + Math.floor((Math.floor(k / strand) + 0.5) * fine) * side)];
      if (d > 13 || d < 1) continue;
      seed = k + 191;
      random();
      if (random() > (fx.scatter / 100) * 0.52) continue;
      const x = apart * (k % strand) - origin,
        z = apart * Math.floor(k / strand) - origin,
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
