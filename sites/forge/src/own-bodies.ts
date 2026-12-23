// Which water of the map each entry with settings of its own stands for. A lake is still water in one piece, without the
// rivers that run in and out. A river is moving water in one piece.
import { CELL, DRY, type ChannelPage, type Landscape } from "./landscape.js";
import type { OwnWater } from "./own-waters.js";
import type { Paint } from "./catalog.js";

/** Still water that rises more than this from one cell to the next is another water, in mm. */
const STEP = 30;
const moving = (p: ChannelPage, a: number) => p.flow[2 * a] !== 0 || p.flow[2 * a + 1] !== 0;

/** The pieces of water on one page, from 1. They are kept with the page, so a stroke looks again only at the pages it changed. */
type Pieces = {
  /** The piece at each cell, 0 where it is dry. Left out where the whole page is one sea. */
  at?: Uint16Array;
  river: boolean[];
  /** How many cells a piece has, and its lowest and highest water. */
  size: number[];
  low: number[];
  high: number[];
};
const looked = new WeakMap<ChannelPage, Pieces>();
function root(same: { [k: number]: number }, k: number) {
  while (same[k] !== k) k = same[k] = same[same[k]!]!;
  return k;
}
function pieces(page: ChannelPage): Pieces {
  let out = looked.get(page);
  if (out) return out;
  const { width: W, levels, flow, sea } = page;
  if (sea !== undefined) out = { river: [false, false], size: [0, W * W], low: [0, sea], high: [0, sea] };
  else {
    const at = new Uint16Array(W * W), found = new Int32Array(W * W), same = [0];
    for (let z = 0, k = 0; z < W; z++)
      for (let x = 0, a = page.at(page.x, page.z + z); x < W; x++, a++, k++) {
        const h = levels[a]!;
        if (h === DRY) continue;
        const river = flow[2 * a] !== 0 || flow[2 * a + 1] !== 0, b = a - page.side;
        const left = x && found[k - 1] && (flow[2 * a - 2] !== 0 || flow[2 * a - 1] !== 0) === river && (river || Math.abs(levels[a - 1]! - h) <= STEP) ? found[k - 1]! : 0;
        const up = z && found[k - W] && (flow[2 * b] !== 0 || flow[2 * b + 1] !== 0) === river && (river || Math.abs(levels[b]! - h) <= STEP) ? found[k - W]! : 0;
        if (left && up && left !== up) { const p = root(same, left), q = root(same, up); same[Math.max(p, q)] = Math.min(p, q); }
        found[k] = left || up || (same.push(same.length), same.length - 1);
      }
    const names = new Int32Array(same.length);
    out = { at, river: [false], size: [0], low: [0], high: [0] };
    for (let z = 0, k = 0; z < W; z++)
      for (let x = 0, a = page.at(page.x, page.z + z); x < W; x++, a++, k++) {
        if (!found[k]) continue;
        const r = root(same, found[k]!), h = levels[a]!;
        let n = names[r]!;
        if (!n) { n = names[r] = out.size.length; out.river.push(flow[2 * a] !== 0 || flow[2 * a + 1] !== 0); out.size.push(0); out.low.push(h); out.high.push(h); }
        at[k] = n;
        out.size[n]!++;
        if (h < out.low[n]!) out.low[n] = h;
        if (h > out.high[n]!) out.high[n] = h;
      }
  }
  looked.set(page, out);
  return out;
}

/**
 * Closed-in lakes at the sea's level, for each point of the shore's map: the entry each follows, 0 for none. The sea's level
 * lies under the whole map, so only the ground says where such a lake ends (sea-reach.ts).
 */
export type SeaLakes = { side: number; ids: Uint8Array };
/** This close to the map's edge, in cells, an entry that says it is a sea is the open one. */
const RIM = 4;
/** Stands for water at the sea's level in a page's table: there the lakes above are asked. */
const SEA = 255;

export class OwnBodies {
  /** For each page the number of the entry (1 for the first) that each of its pieces follows, 0 for the world's settings. */
  private readonly pages = new Map<ChannelPage, Uint8Array>();
  /** Which entries stand on water of their own, but for the ones in `spots`. One on dry ground, or on a water an earlier one has, waits. */
  readonly found: boolean[];
  /** Whether one of them is a river. */
  rivers = false;
  /** The entry the open sea follows, 0 for none: the first that says it is a sea and stands at the map's edge. */
  sea = 0;
  /** Entries on water at the sea's level that may be closed in, by their cell. `rolls` for one that was made a sea. */
  readonly spots: { id: number; x: number; z: number; rolls: boolean }[] = [];
  constructor(private readonly plan: Landscape, waters: readonly Pick<OwnWater, "x" | "z" | "kind">[], readonly lakes?: SeaLakes) {
    const { side } = plan, level = plan.sea, first = new Map<ChannelPage, number>(), same: number[] = [0];
    for (const p of plan.channels.values()) {
      first.set(p, same.length - 1);
      for (let n = pieces(p).size.length - 1; n > 0; n--) same.push(same.length);
    }
    const join = (p: ChannelPage, x: number, z: number, q: ChannelPage, u: number, v: number) => {
      const a = p.at(x, z), b = q.at(u, v), h = p.levels[a]!, l = q.levels[b]!;
      if (h === DRY || l === DRY) return;
      const river = moving(p, a);
      if (moving(q, b) !== river || !river && Math.abs(h - l) > STEP) return;
      const r = root(same, first.get(p)! + this.piece(p, x, z)), t = root(same, first.get(q)! + this.piece(q, u, v));
      same[Math.max(r, t)] = Math.min(r, t);
    };
    // Across the borders of the pages. Two pages of open sea share a whole one.
    for (const p of plan.channels.values()) {
      const right = p.x + p.width, low = p.z + p.width, east = right < side ? plan.channel(right + p.z * side) : undefined, south = low < side ? plan.channel(p.x + low * side) : undefined;
      if (east) for (let z = p.z, end = p.sea !== undefined && east.sea !== undefined ? z + 1 : low; z < end; z++) join(p, right - 1, z, east, right, z);
      if (south) for (let x = p.x, end = p.sea !== undefined && south.sea !== undefined ? x + 1 : right; x < end; x++) join(p, x, low - 1, south, x, low);
    }
    const owner = new Map<number, number>();
    this.found = waters.map((w, i) => {
      const x = this.cell(w.x), z = this.cell(w.z), page = plan.channel(x + z * side), n = page ? this.piece(page, x, z) : 0;
      if (!page || !n) return false;
      if (!pieces(page).river[n] && page.levels[page.at(x, z)] === level) {
        if (w.kind !== "sea" || Math.min(x, z, side - 1 - x, side - 1 - z) >= RIM) { this.spots.push({ id: i + 1, x, z, rolls: w.kind === "sea" }); return false; }
        if (this.sea) return false;
        this.sea = i + 1;
        return true;
      }
      const body = root(same, first.get(page)! + n);
      if (owner.has(body)) return false;
      owner.set(body, i + 1);
      this.rivers ||= pieces(page).river[n]!;
      return true;
    });
    for (const [p, from] of first) {
      const { river, size, low, high } = pieces(p);
      this.pages.set(p, Uint8Array.from(size, (_, n) => !n ? 0 : level !== undefined && !river[n] && low[n]! <= level && high[n]! >= level ? SEA : owner.get(root(same, from + n)) ?? 0));
    }
  }
  private cell(mm: number) { return Math.min(this.plan.side - 1, Math.max(0, Math.floor((mm + this.plan.half) / CELL))); }
  private piece(page: ChannelPage, x: number, z: number) {
    const { at } = pieces(page);
    return at ? at[x - page.x + (z - page.z) * page.width]! : 1;
  }
  /** The entry at one of the map's cells, from 1. 0 for the world's own settings, and where there is no water. */
  of(x: number, z: number) {
    if (x < 0 || z < 0 || x >= this.plan.side || z >= this.plan.side) return 0;
    const page = this.plan.channel(x + z * this.plan.side), id = page ? this.pages.get(page)?.[this.piece(page, x, z)] ?? 0 : 0;
    return id === SEA ? this.lake(x, z) || this.sea : id;
  }
  private lake(x: number, z: number) {
    if (!this.lakes) return 0;
    const { side, ids } = this.lakes, part = side / this.plan.side;
    return ids[Math.floor(x * part) + side * Math.floor(z * part)]!;
  }
  /** The same at a point in millimetres. */
  at(x: number, z: number) { return this.of(this.cell(x), this.cell(z)); }
  /** The points of the lakes' map on a page, and one around it. */
  private *points(page: ChannelPage, { side }: SeaLakes) {
    const part = side / this.plan.side, from = (v: number) => Math.max(0, Math.floor(v * part) - 1), to = (v: number) => Math.min(side - 1, Math.floor((v + page.width) * part));
    for (let z = from(page.z); z <= to(page.z); z++) for (let x = from(page.x); x <= to(page.x); x++) yield x + z * side;
  }
  private split = new Map<ChannelPage, boolean>();
  /** Whether a page of open sea has such a lake on it, and is drawn in small pieces for it. */
  parted(page: ChannelPage) {
    if (!this.lakes) return false;
    let out = this.split.get(page);
    if (out === undefined) {
      out = false;
      for (const k of this.points(page, this.lakes)) if (this.lakes.ids[k]) { out = true; break; }
      this.split.set(page, out);
    }
    return out;
  }
  /** Whether a page and those around it, whose rivers reach into it, have the same settings here as there. */
  same(page: ChannelPage, was: OwnBodies) {
    const { plan } = this;
    if (this.sea !== was.sea) return false;
    if (this.lakes !== was.lakes) {
      const map = (this.lakes ?? was.lakes)!;
      for (const k of this.points(page, map)) if ((this.lakes?.ids[k] ?? 0) !== (was.lakes?.ids[k] ?? 0)) return false;
    }
    for (const dz of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
      const x = page.x + dx * page.width, z = page.z + dz * page.width;
      if (x < 0 || z < 0 || x >= plan.side || z >= plan.side) continue;
      const now = plan.channel(x + z * plan.side), before = was.around(now, x, z);
      if (now !== before && !this.alike(now, before, was)) return false;
      if (now && now === before) { const a = this.pages.get(now)!, b = was.pages.get(now)!; if (a.some((id, n) => id !== b[n])) return false; }
    }
    return true;
  }
  /** The page that was at a place when this was made. The plan itself has moved on since. */
  private places?: Map<number, ChannelPage>;
  private around(now: ChannelPage | undefined, x: number, z: number) {
    if (now && this.pages.has(now)) return now;
    this.places ??= new Map([...this.pages.keys()].map((p) => [p.x + p.z * this.plan.side, p]));
    return this.places.get(x + z * this.plan.side);
  }
  /** Two pages' entries, each pair looked at once: every page asks for its neighbours too. */
  private seen = new Map<ChannelPage | undefined, { with?: ChannelPage; same: boolean }>();
  private alike(now: ChannelPage | undefined, before: ChannelPage | undefined, was: OwnBodies) {
    const known = this.seen.get(now);
    if (known && known.with === before) return known.same;
    const a = now && this.pages.get(now), b = before && was.pages.get(before), p = now && pieces(now).at, q = before && pieces(before).at;
    let same = true;
    if (a?.some(Boolean) || b?.some(Boolean))
      for (let k = 0, n = (now ?? before)!.width ** 2; same && k < n; k++) same = (a?.[p ? p[k]! : 1] ?? 0) === (b?.[q ? q[k]! : 1] ?? 0);
    this.seen.set(now, { with: before, same });
    return same;
  }
}
type Settings = { paint?: Pick<Paint, "waterFX">; waters?: readonly OwnWater[] };
/** What the surface is built for: which waters have settings of their own, whether any still water has waves, and whether there is a sea that rolls. */
export function waterWays(s: Settings, plan: Landscape, lakes?: SeaLakes) {
  const fx = s.paint?.waterFX, own = s.waters?.length ? new OwnBodies(plan, s.waters, lakes) : undefined, sea = own?.sea ? s.waters![own.sea - 1] : undefined;
  return {
    own,
    swell: (fx?.still?.height ?? 0) > 0 || !!s.waters?.some((w) => (w.fx?.still?.height ?? 0) > 0),
    rolls: (sea?.fx?.surf ?? fx?.surf) !== undefined,
  };
}
/** Everything in a world's settings that the surface is built from. Colours and the like are left out: they only paint it. */
export const waysKey = (s: Settings) => {
  const shape = (fx?: { still?: { height: number }; surf?: number }) => [!!fx?.still?.height, fx?.surf !== undefined];
  return [...shape(s.paint?.waterFX), s.waters?.map((w) => [w.x, w.z, w.kind, ...shape(w.fx)])];
};
