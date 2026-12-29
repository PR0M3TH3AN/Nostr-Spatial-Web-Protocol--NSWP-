// How far a rolling sea reaches. Water at the sea's level that touches the map's edge is sea; closed in by land it lies
// still. Where a river or a lake that stands higher meets it, the waves die down over a few metres, and the sea's sheet and
// the river's own surface fade into each other there. Both shaders and whatever floats read this one map.
import * as T from "three";
import { CELL, DRY, type Landscape } from "./landscape.js";
import type { OwnBodies, SeaLakes } from "./own-bodies.js";

/** Over so many metres the sea gives way to a river, counted along the water. */
export const RAMP = 6;
/** Water up to this much above the sea still counts as its own, in mm, and so many metres up a river. */
const LEVEL = 60, INLAND = 4;
/** The river's own surface is drawn so far into the sea, in metres: past where nothing of it can be seen any more. */
const BESIDE = RAMP + 2;
/** How far the last values of the water go on under the land beside it, so that reading between two points finds them. */
const UNDER = 3;
/** Points looked at in one go while somebody is there. */
const SLICE = 30_000;
const smooth = (t: number) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };

/** What the shore knows: the water's level at every point and how deep it is, in mm. */
export type Depths = { side: number; step: number; levels: Int16Array | Int32Array; depth(k: number): number };

/**
 * For every metre of the map, whether water stands above the sea there: 1 a little, 2 more. A stream narrower than a metre
 * is found too. `cells` is how many of the plan's cells one point spans.
 */
function above(plan: Landscape, sea: number, side: number, cells: number) {
  const out = new Uint8Array(side * side);
  let any = false;
  for (const p of plan.channels.values()) {
    if (p.sea !== undefined) continue;
    for (let z = 0; z < p.width; z++)
      for (let x = 0, a = p.at(p.x, p.z + z); x < p.width; x++, a++) {
        const y = p.levels[a]!;
        if (y === DRY || y <= sea) continue;
        const k = Math.floor((p.x + x) / cells) + side * Math.floor((p.z + z) / cells);
        out[k] = Math.max(out[k]!, y > sea + LEVEL ? 2 : 1);
        any = true;
      }
  }
  return any ? out : undefined;
}

/** The squares of a metre where a river's or a lake's own surface is drawn beside a rolling sea. Undefined for none. */
export function besideSea(plan: Landscape, sea: number, lakes?: SeaLakes) {
  const cells = 4, side = plan.side / cells;
  let high = above(plan, sea, side, cells);
  if (lakes) {
    high ??= new Uint8Array(side * side);
    const part = lakes.side / side;
    for (let z = 0, k = 0; z < side; z++) for (let x = 0; x < side; x++, k++) if (lakes.ids[Math.floor(x * part) + lakes.side * Math.floor(z * part)]) high[k] = 2;
  }
  if (!high) return undefined;
  // Once along the rows and once along the columns: a square around each point, which is a little more than is needed.
  let from = high;
  for (const [step, across] of [[1, side], [side, 1]] as const) {
    const to = new Uint8Array(side * side);
    for (let line = 0; line < side; line++)
      for (let i = 0, k = line * across, done = 0; i < side; i++, k += step) {
        if (!from[k]) continue;
        for (done = Math.max(done, i - BESIDE); done <= i + BESIDE && done < side; done++) to[line * across + done * step] = 1;
      }
    from = to;
  }
  return from;
}

export class SeaReach {
  side = 1;
  /** Four figures a point: whether the sea's waves go there, the same before the last change, how much of the water is the sea's, and before. */
  private data = new Uint8Array(4).fill(255);
  readonly texture = new T.DataTexture(this.data, 1, 1, T.RGBAFormat);
  /** From how it was (0) to how it is (1). */
  readonly turn = { value: 1 };
  /** There is something to tell: a river, a higher lake, or closed-in water. */
  readonly parted = { value: false };
  private high?: Uint8Array;
  private plan?: Landscape;
  private wet = new Uint8Array(0);
  private working?: Generator<void, void>;
  private stale = false;
  private parts = false;
  /** Where waters at the sea's level have settings of their own, and the closed-in lakes that were found there. */
  private spots: OwnBodies["spots"] = [];
  lakes?: SeaLakes;
  constructor() { this.texture.magFilter = this.texture.minFilter = T.LinearFilter; }

  /** Everything that was found, for another one of these. */
  pack() {
    const { side, data, high, wet, parts, spots, lakes } = this;
    return { side, data, high, wet, parts, spots, lakes, parted: this.parted.value };
  }
  /** Goes on from what another one found, as if this one had looked. */
  take(from: ReturnType<SeaReach["pack"]>, plan: Landscape) {
    this.resize(from.side);
    Object.assign(this, { data: from.data, high: from.high, wet: from.wet, parts: from.parts, spots: from.spots, lakes: from.lakes, plan, working: undefined, stale: false });
    this.texture.image = { data: from.data, width: from.side, height: from.side };
    this.texture.needsUpdate = true;
    this.parted.value = from.parted;
    this.turn.value = 1;
  }

  private resize(side: number) {
    if (this.side === side) return;
    this.side = side;
    this.data = new Uint8Array(side * side * 4).fill(255);
    this.wet = new Uint8Array(side * side);
    this.texture.dispose();
    this.texture.image = { data: this.data, width: side, height: side };
    this.texture.needsUpdate = true;
  }
  /** The water has changed: work it all out now. The surfaces were built again and need it at once. */
  settle(plan: Landscape, sea: number, now: Depths, own?: OwnBodies) {
    this.resize(now.side);
    this.plan = plan;
    this.high = above(plan, sea, now.side, now.step / CELL);
    this.spots = own?.spots ?? [];
    this.working = this.find(sea, now, true);
    this.stale = false;
    while (!this.working.next().done);
    this.working = undefined;
  }
  /** The ground changed here: once the stroke is over it is looked at again, where that put a place under water or dried one. */
  touch(r: { x0: number; z0: number; x1: number; z1: number }, now: Depths) {
    for (let z = r.z0; z <= r.z1; z++)
      for (let x = r.x0; x <= r.x1; x++) {
        const k = x + z * this.side;
        if (this.wet[k] !== Number(now.depth(k) > 0)) { this.stale = true; return; }
      }
  }
  /** A little of the work, each frame that nobody draws in. What was found is faded in, never switched. */
  step(dt: number, sea: number, now: Depths, busy: boolean) {
    if (this.turn.value < 1) {
      this.turn.value = Math.min(1, this.turn.value + dt / 1.5);
      if (this.turn.value === 1) this.parted.value = this.parts;
    }
    if (busy) { if (this.working) { this.working = undefined; this.stale = true; } return; }
    if (this.stale && this.plan && this.turn.value === 1) { this.stale = false; this.working = this.find(sea, now, false); }
    if (this.working?.next().done) this.working = undefined;
  }
  private *find(sea: number, now: Depths, atOnce: boolean): Generator<void, void> {
    const { side, step, levels } = now, n = side * side, { high } = this, metres = step / 1000;
    // 1 the sea's level, 2 a hand's breadth above it, 3 higher.
    const kind = new Uint8Array(n), wet = new Uint8Array(n), rivers: number[] = [];
    let work = 0;
    for (let k = 0; k < n; k++) {
      const under = now.depth(k) > 0, h = high ? high[k]! : 0;
      wet[k] = Number(under);
      kind[k] = h === 2 ? 3 : under && levels[k] === sea ? 1 : h === 1 ? 2 : 0;
      if (kind[k]! > 1) rivers.push(k);
      if (++work > SLICE) { work = 0; yield; }
    }
    const beside = (k: number) => [k % side ? k - 1 : -1, k % side < side - 1 ? k + 1 : -1, k - side, k + side < n ? k + side : -1];
    // Each body of the sea's level by itself. Row by row, whole runs at a time: a run takes the number of the one it touches
    // in the row before, and where it touches two they are the same water.
    const body = new Int32Array(n), same = [0], root = (id: number) => { while (same[id] !== id) id = same[id] = same[same[id]!]!; return id; };
    for (let z = 0, k = 0; z < side; z++) {
      for (let x = 0; x < side; x++, k++) {
        if (kind[k] !== 1) continue;
        let id = x && kind[k - 1] === 1 ? body[k - 1]! : 0;
        const over = z ? body[k - side]! : 0;
        if (!id) { id = over; if (!id) same.push(id = same.length); }
        else if (over && over !== id && over !== body[k - side - 1]) { const p = root(over), q = root(id); same[Math.max(p, q)] = Math.min(p, q); }
        body[k] = id;
      }
      if ((work += side) > SLICE) { work = 0; yield; }
    }
    const sizes = same.map(() => 0), edges = same.map(() => false);
    for (let z = 0, k = 0; z < side; z++) {
      for (let x = 0; x < side; x++, k++) {
        if (!body[k]) continue;
        const id = body[k] = root(body[k]!);
        sizes[id]!++;
        if (!x || !z || x === side - 1 || z === side - 1) edges[id] = true;
      }
      if ((work += side) > SLICE) { work = 0; yield; }
    }
    // Where no water touches the map's edge, the largest is the sea: a rolling sea was asked for.
    const largest = sizes.reduce((best, size, id) => size > sizes[best]! ? id : best, 0), open = edges.some(Boolean) ? edges : sizes.map((_, id) => id === largest);
    // A closed-in lake with settings of its own lies there like a higher one. One that is open to the sea is a part of it.
    const mine = same.map(() => 0);
    let ids: Uint8Array | undefined;
    for (const s of this.spots) {
      const b = body[Math.floor((s.x * CELL) / step) + side * Math.floor((s.z * CELL) / step)]!;
      if (!b || mine[b] || open[b]) continue;
      if (s.rolls) open[b] = true;
      else { mine[b] = s.id; ids ??= new Uint8Array(n); }
    }
    if (ids) for (let k = 0; k < n; k++) {
      if (!mine[body[k]!]) continue;
      ids[k] = mine[body[k]!]!; kind[k] = 3; rivers.push(k);
      if (++work > SLICE) { work = 0; yield; }
    }
    const waves = new Uint8Array(n), share = new Uint8Array(n).fill(255);
    let parted = false, rim: number[] = [];
    // And the edge of all water, from where its figures go on under the land.
    const known = new Uint8Array(n);
    for (let z = 0, k = 0; z < side; z++) {
      for (let x = 0; x < side; x++, k++) {
        if (!kind[k]) continue;
        known[k] = 1;
        if (kind[k] === 1) { if (open[body[k]!]) waves[k] = 255; else parted = true; }
        if (x && !kind[k - 1] || x < side - 1 && !kind[k + 1] || z && !kind[k - side] || z < side - 1 && !kind[k + side]) rim.push(k);
      }
      if ((work += side) > SLICE) { work = 0; yield; }
    }
    if (high || ids) {
      parted = true;
      yield* this.mouths(kind, rivers, (k) => wet[k] === 1 || levels[k]! <= sea, waves, share, metres, beside);
    }
    // Under the land the nearest water's figures go on for a little.
    for (let round = 0; round < Math.ceil(UNDER / metres); round++) {
      const next: number[] = [];
      for (const k of rim) {
        if (++work > SLICE) { work = 0; yield; }
        for (const o of beside(k)) {
          if (o < 0) continue;
          if (known[o] === 1 || known[o] && known[o] !== round + 2) continue;
          if (!known[o]) { known[o] = round + 2; next.push(o); waves[o] = waves[k]!; share[o] = share[k]!; if (ids) ids[o] = ids[k]!; }
          else { waves[o] = Math.max(waves[o]!, waves[k]!); share[o] = Math.min(share[o]!, share[k]!); }
        }
      }
      rim = next;
    }
    this.show(waves, share, atOnce);
    if (!ids !== !this.lakes || ids && (this.lakes!.side !== side || ids.some((id, k) => id !== this.lakes!.ids[k]))) this.lakes = ids && { side, ids };
    this.wet = wet;
    // Once nothing is left to tell, it is still told until the last of it has faded.
    this.parts = parted;
    this.parted.value = parted || this.turn.value < 1;
  }
  /** Where water that stands higher meets the sea: how much of it is the sea's, from none to all. */
  private *mouths(kind: Uint8Array, rivers: number[], seen: (k: number) => boolean, waves: Uint8Array, share: Uint8Array, metres: number, beside: (k: number) => number[]) {
    const { side } = this;
    let work = 0;
    // The sea goes a few metres up a river that lies hardly higher.
    const inland = new Map<number, number>(), front: number[] = [];
    for (const k of rivers) {
      if (kind[k] !== 2) continue;
      for (const o of beside(k)) if (o >= 0 && kind[o] === 1) { inland.set(k, metres); waves[k] = Math.max(waves[k]!, waves[o]!); }
      if (inland.has(k)) front.push(k);
    }
    for (let i = 0; i < front.length; i++) {
      const k = front[i]!, d = inland.get(k)! + metres;
      if (d > INLAND) continue;
      for (const o of beside(k)) if (o >= 0 && kind[o] === 2 && !inland.has(o)) { inland.set(o, d); waves[o] = waves[k]!; front.push(o); }
    }
    // From the river's own water outward, along the water only: a bank between the two keeps them apart.
    const reach = Math.round(RAMP / metres * 10), rings: number[][] = Array.from({ length: reach + 15 }, () => []), away = new Map<number, number>();
    const own = (k: number) => kind[k] === 3 || kind[k] === 2 && !inland.has(k);
    for (const k of rivers) {
      if (!own(k)) continue;
      share[k] = 0;
      // Not where it lies under its bank. A stream narrower than a metre is there though its middle isn't seen.
      if (seen(k)) { away.set(k, 0); rings[0]!.push(k); }
    }
    for (let d = 0; d < reach; d++)
      for (const k of rings[d]!) {
        if (away.get(k) !== d) continue;
        if (++work > SLICE / 4) { work = 0; yield; }
        const x = k % side, z = Math.floor(k / side);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          if (!i && !j || x + i < 0 || x + i >= side || z + j < 0 || z + j >= side) continue;
          const o = k + i + j * side, far = d + (i && j ? 14 : 10);
          if (!kind[o] || own(o) || far >= (away.get(o) ?? reach)) continue;
          away.set(o, far); rings[far]!.push(o);
        }
      }
    for (const [k, d] of away) share[k] = Math.round(255 * smooth(d / reach));
  }
  private show(waves: Uint8Array, share: Uint8Array, atOnce: boolean) {
    const { data } = this;
    let changed = false;
    for (let k = 0, q = 0; k < waves.length; k++, q += 4) {
      if (data[q] !== waves[k] || data[q + 2] !== share[k]) changed = true;
      data[q + 1] = atOnce ? waves[k]! : data[q]!; data[q + 3] = atOnce ? share[k]! : data[q + 2]!;
      data[q] = waves[k]!; data[q + 2] = share[k]!;
    }
    if (atOnce || changed) this.texture.needsUpdate = true;
    this.turn.value = atOnce || !changed ? 1 : 0;
  }
  /** Whether the sea's waves go to a point of the map. */
  waves(k: number) { return this.data[4 * k]! > 0; }
  /** At a point in metres: whether the sea's waves go there, and how much of the water is the sea's. As the shaders read it. */
  at(x: number, z: number, span: number) {
    if (!this.parted.value) return { waves: 1, share: 1 };
    const n = this.side, outside = Math.max(Math.abs(x), Math.abs(z)) - span / 2;
    const u = (x / span + 0.5) * n - 0.5, v = (z / span + 0.5) * n - 0.5, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const clamp = (k: number) => Math.min(n - 1, Math.max(0, k)), l = clamp(i), r = clamp(i + 1), top = clamp(j) * n, low = clamp(j + 1) * n, d = this.data;
    const read = (c: number) => ((d[4 * (l + top) + c]! * (1 - s) + d[4 * (r + top) + c]! * s) * (1 - t) + (d[4 * (l + low) + c]! * (1 - s) + d[4 * (r + low) + c]! * s) * t) / 255;
    const now = this.turn.value, waves = read(1) + (read(0) - read(1)) * now, share = read(3) + (read(2) - read(3)) * now;
    if (outside <= 0) return { waves, share };
    return { waves: waves * share + (1 - waves * share) * smooth(outside / 10), share: 1 };
  }
}
/** x: whether the sea's waves go here. y: how much of the water is the sea's. */
export const reachGLSL = `
      uniform sampler2D seaReach;
      uniform float reachTurn;
      uniform bool parted;
      vec2 reachAt(vec2 at){
        if(!parted)return vec2(1.);
        vec4 r=texture2D(seaReach,at/waterSpan+.5);
        vec2 now=mix(r.ga,r.rb,reachTurn);
        float outside=max(abs(at.x),abs(at.y))-waterSpan*.5;
        return outside>0.?vec2(mix(now.x*now.y,1.,smoothstep(0.,10.,outside)),1.):now;
      }`;
/**
 * Two sheets of water over each other let through as much light together as one of them would. Water that lets through
 * nothing at all, because it draws its own bed, would stay whole to the last: it counts as letting a little through.
 */
export const fadeGLSL = (part: string) => `{float part=${part};gl_FragColor.a=1.-pow(max(1.-gl_FragColor.a,.02*(1.-part)),part);}`;
