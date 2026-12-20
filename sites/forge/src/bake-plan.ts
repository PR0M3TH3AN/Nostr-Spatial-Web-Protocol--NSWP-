import { strokeBox } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Mark } from "./voxel/studio.js";

// Planning for baked ground pages (the paint-and-bake design, step 1): which
// 32 m page needs which level near the viewer, what that costs in memory, and
// which pages an edit makes stale. No rendering here; the GPU bake reads this.
// The editor keeps shading live from the layers; play uses the baked pages.

/** Baked pages share the terrain's 32 m pages, so streaming and Blossom files line up. */
export const PAGE_MM = 32000;
/** Levels per page, finest first, and how near the viewer each is used (metres to the page's nearest edge). */
export const bakeLevels = [
  { level: 1, side: 512, within: 16 },
  { level: 2, side: 256, within: 40 },
  { level: 3, side: 128, within: 80 },
  { level: 4, side: 64, within: Infinity },
] as const;
export type BakeLevel = (typeof bakeLevels)[number]["level"];
const coarsest: BakeLevel = 4;

export function levelAt(metres: number): BakeLevel {
  return bakeLevels.find((l) => metres <= l.within)!.level;
}
export function sideOf(level: BakeLevel) {
  return bakeLevels.find((l) => l.level === level)!.side;
}
/** Pages along one side of a map whose half extent is `half` mm. */
export function pagesAcross(half: number) {
  return Math.max(1, Math.round((2 * half) / PAGE_MM));
}
/** A page's key: column and row from the map's west and north edges. */
export const pageKey = (i: number, j: number) => i + "," + j;
function pageRange(half: number, lo: number, hi: number) {
  const n = pagesAcross(half),
    page = (v: number) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / PAGE_MM)));
  return [page(lo), page(hi)] as const;
}
/** Pages a box (mm, x and z) touches. */
export function pagesIn(half: number, x0: number, z0: number, x1: number, z1: number, into = new Set<string>()) {
  if (x1 < -half || z1 < -half || x0 > half || z0 > half) return into;
  const [i0, i1] = pageRange(half, x0, x1),
    [j0, j1] = pageRange(half, z0, z1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) into.add(pageKey(i, j));
  return into;
}

/** The level each page needs around a viewer at (x, z) metres. */
export function residentPlan(half: number, x: number, z: number) {
  const n = pagesAcross(half),
    size = PAGE_MM / 1000,
    west = -half / 1000;
  const plan = new Map<string, BakeLevel>();
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x0 = west + i * size,
        z0 = west + j * size;
      const dx = Math.max(x0 - x, 0, x - x0 - size),
        dz = Math.max(z0 - z, 0, z - z0 - size);
      plan.set(pageKey(i, j), levelAt(Math.hypot(dx, dz)));
    }
  return plan;
}
/** Bytes resident for a plan: RGBA8 by default, a third more with mip levels. ASTC 4×4 is 1 byte a pixel. */
export function residentBytes(plan: Map<string, BakeLevel>, bytesPerPixel = 4, mips = true) {
  let pixels = 0;
  for (const level of plan.values()) pixels += sideOf(level) ** 2;
  return Math.round(pixels * bytesPerPixel * (mips ? 4 / 3 : 1));
}

// Slope, snow and paint all read neighbouring cells, so a change reaches
// a little past its own edge. One terrain cell is enough for the shading.
const reach = 250;
function markBox(m: Mark): [number, number, number, number] {
  const r = m.radius + (m.road?.walk ?? 0) + reach;
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const [x, z] of m.points) {
    x0 = Math.min(x0, x - r);
    z0 = Math.min(z0, z - r);
    x1 = Math.max(x1, x + r);
    z1 = Math.max(z1, z + r);
  }
  return [x0, z0, x1, z1];
}
/**
 * The pages whose baked colour an edit changes, or "all" when something every page reads changed (the palette,
 * the terrain material, the water level, the map size). Compares two revisions; never needs the edit itself.
 */
export function stalePages(before: Recipe | undefined, after: Recipe): Set<string> | "all" {
  const half = after.boundsMm[3];
  if (!before || before.boundsMm[3] !== half) return "all";
  const a = before.studio,
    b = after.studio;
  if (JSON.stringify([a?.paint, a?.surface, a?.sea]) !== JSON.stringify([b?.paint, b?.surface, b?.sea])) return "all";
  const pages = new Set<string>();
  // Sculpt strokes have stable ids: anything added, removed or changed.
  const old = new Map(before.edits.map((s) => [s.id, JSON.stringify(s)]));
  const now = new Map(after.edits.map((s) => [s.id, JSON.stringify(s)]));
  for (const list of [before.edits, after.edits])
    for (const s of list)
      if (old.get(s.id) !== now.get(s.id)) {
        const box = strokeBox(s);
        pagesIn(half, box[0] - reach, box[2] - reach, box[3] + reach, box[5] + reach, pages);
      }
  // Landscape marks and brushes are lists: compare by position in the list.
  const marks = [a?.marks ?? [], b?.marks ?? []];
  for (let i = 0; i < Math.max(marks[0].length, marks[1].length); i++) {
    const m0 = marks[0][i],
      m1 = marks[1][i];
    if (JSON.stringify(m0) === JSON.stringify(m1)) continue;
    for (const m of [m0, m1]) if (m) pagesIn(half, ...markBox(m), pages);
  }
  const blocks = [a?.blocks ?? [], b?.blocks ?? []];
  for (let i = 0; i < Math.max(blocks[0].length, blocks[1].length); i++) {
    const k0 = blocks[0][i],
      k1 = blocks[1][i];
    if (JSON.stringify(k0) === JSON.stringify(k1)) continue;
    // A room grades the ground around it (blend), so take its whole footprint and apron.
    for (const k of [k0, k1])
      if (k) {
        const pad = (k.blend ?? 0) + reach + Math.max(k.w, k.d);
        pagesIn(half, k.x - pad, k.z - pad, k.x + k.w + pad, k.z + k.d + pad, pages);
      }
  }
  return pages;
}

/**
 * What to bake next. A stale page bakes coarsest level first, nearest page first, so the far view settles before
 * detail arrives; then pages refine as the viewer comes nearer. A bake that finishes after a newer edit to its page
 * is thrown away.
 */
export class BakeQueue {
  private version = new Map<string, number>();
  /** The finest level baked for each page at its current version. */
  private baked = new Map<string, BakeLevel>();
  /** `levels` is the subset this baker makes; a wanted level between two made ones rounds to the coarser. */
  constructor(readonly half: number, readonly levels: readonly BakeLevel[] = [4, 3, 2, 1]) {}
  stale(pages: Set<string> | "all") {
    const keys = pages === "all" ? [...residentPlan(this.half, 0, 0).keys()] : pages;
    for (const k of keys) {
      this.version.set(k, (this.version.get(k) ?? 0) + 1);
      this.baked.delete(k);
    }
  }
  /** The next page and level to bake for a viewer at (x, z) metres, or undefined when everything wanted is baked. */
  next(x: number, z: number): { key: string; level: BakeLevel; version: number } | undefined {
    const plan = residentPlan(this.half, x, z);
    const centre = (k: string) => {
      const [i, j] = k.split(",").map(Number),
        size = PAGE_MM / 1000,
        west = -this.half / 1000;
      return Math.hypot(west + (i + 0.5) * size - x, west + (j + 0.5) * size - z);
    };
    let best: { key: string; level: BakeLevel; version: number } | undefined,
      score = Infinity;
    const made = [...this.levels].sort((a, b) => b - a);
    for (const [key, wantedAny] of plan) {
      // The finest level made that is no finer than wanted (so the finest level's few slots go only where it is
      // wanted); if every level made is finer, the coarsest made.
      const wanted = [...made].reverse().find((l) => l >= wantedAny) ?? made[0];
      const have = this.baked.get(key);
      if (have !== undefined && have <= wanted) continue;
      const level = have === undefined ? made[0] : made.find((l) => l < have)!;
      if (level === undefined) continue;
      // Coarse work before fine, then nearest first.
      const s = (coarsest - level) * 1e6 + centre(key);
      if (s < score) {
        score = s;
        best = { key, level, version: this.version.get(key) ?? 0 };
      }
    }
    return best;
  }
  /** Record a finished bake. Returns false when the page changed while it baked. */
  done(key: string, level: BakeLevel, version: number) {
    if ((this.version.get(key) ?? 0) !== version) return false;
    const have = this.baked.get(key);
    if (have === undefined || level < have) this.baked.set(key, level);
    return true;
  }
  /** Only the fine slot was recycled. The coarser page still holds the current version. */
  evictFine(key: string, remaining: BakeLevel) {
    if (this.baked.get(key) === 1) this.baked.set(key, remaining);
  }
  level(key: string) {
    return this.baked.get(key);
  }
}
