// Zoom is the brush's detail setting. A level is made from large to small: the ridges from above, then a slope, then a
// bank, at last a stair at one's own size. So the brushes that shape the ground stay as large in the hand while the world
// is pinched, and none of them makes detail that the picture under it can't show.

import { activeFocus } from "./voxel/residency.js";
import { pitches } from "./voxel/strokes.js";

/** The ground's points at one's own size (mm). */
export const finest = 250;
/** How far apart the points stand that the ground under the brush is drawn with (mm), from the piece size the picture asked for. */
export const drawnPitch = (minSpan?: number) => Math.max(finest, ((minSpan ?? 8) * 1000) / 32);

const middle = { x: 0, z: 0 };
/**
 * How far apart the ground's points stand under a brush of this radius (m) once the table is shown at `scale`. It asks the rule
 * the picture goes by, not the picture: that one is drawn coarser while the pointer is over the menu, and still changes after a pinch.
 */
export const tablePitch = (scale: number, radius: number) => drawnPitch(activeFocus(middle, { ...middle, radius }, undefined, scale).minSpan);

/**
 * The spacing (mm) of a stroke that changes only what the picture shows: as far apart as the ground's points are drawn. A narrow
 * brush keeps four points to its radius, so it has a shape at all; a very wide one is held to 128. Nothing where the ground is
 * drawn at its finest, or the brush is narrower than four of the closest.
 */
export function shownPitch(drawnMm: number, radiusMm: number) {
  if (drawnMm <= finest) return;
  const fits = pitches.filter((p) => 4 * p <= radiusMm && radiusMm <= 128 * p);
  return fits.filter((p) => p <= drawnMm).at(-1) ?? fits[0];
}

/** Said where the size control stops at what the picture can show. */
export const ZOOM_FOR_SMALLER = "Zoom in for a smaller brush";
/**
 * The scale of an Erode whose stroke has a spacing of its own: its channels are six points wide, the most the format has, and
 * four under a narrow brush. The wider they are, the closer the ground between two points is to the one that is drawn.
 */
export const channelScale = (scale: number, pitchMm: number, radiusMm: number) =>
  Math.max(scale, Math.round((Math.min(6, Math.max(4, radiusMm / 3 / pitchMm)) - 2) * 2000));

/**
 * The kinds of Erode that can be as coarse as the picture. Water at work brings a patch of its own, and worn color is drawn point
 * by point. Scree's grain is about two points wide at most: on foot that is a maze of straight ridges, so it keeps its fine ground.
 */
export const coarseErosion = (pattern: string, painted: boolean) => !painted && (pattern === "runoff" || pattern === "strata" || pattern === "gullies");

/** Wide enough (m) that the zoom alone says how coarse the picture is: under a small brush it is drawn finer, and under a huge one coarser. */
export const usualWidth = 32;
/** The smallest radius (m) a brush may have at this zoom: four of the ground's points. Nothing where they are at their finest. */
export const smallestShown = (scale: number) => {
  const mm = tablePitch(scale, usualWidth);
  return mm <= finest ? 0 : (4 * mm) / 1000;
};

/**
 * What an Erode may cut where the ground is drawn this coarsely: its channels are eight points wide, and the fine grain
 * goes. A narrow brush would be one single channel then; four points are enough for the picture to carry the shape.
 */
export function shownErosion(scale: number, noise: number, pitchMm: number, radiusMm: number) {
  if (pitchMm <= finest) return { scale, noise };
  const wide = Math.min(8 * pitchMm, Math.max(4 * pitchMm, Math.round(radiusMm / 3)));
  return { scale: Math.min(8000, Math.max(scale, wide)), noise: 0 };
}

/** The brushes' sizes: the radius of each in metres, and the height they share in millimetres. */
export type Sizes = Record<string, number>;
const round = (key: string, v: number) => {
  // As one would say it: 3.25 m, 14.5 m, 87 m; 40 mm, 0.6 m, 12 m.
  const step = key === "height" ? (v < 1000 ? 10 : v < 10000 ? 100 : 1000) : v < 10 ? .25 : v < 32 ? .5 : 1;
  return Math.round(v / step) * step;
};

/** The first brushes at the table: they cover as much of it as the usual ones do of a 64 m map, which is shown at `small`. */
export function firstAtTable(usual: Sizes, small: number, scale: number, fits: (key: string, v: number) => number): Sizes {
  const out: Sizes = {};
  for (const [key, v] of Object.entries(usual)) out[key] = fits(key, round(key, v * (small > 0 && scale > 0 ? small / scale : 1)));
  return out;
}

/**
 * Keeps the exact sizes behind the ones that are shown and used, so that pinching in and out again brings back the same
 * brush. Whoever changes a size by hand has changed the exact one too: it is seen by its being another than was given out.
 */
export class BrushInHand {
  private exact: Sizes = {};
  private shown: Sizes = {};
  /** What the hand held at the table, and at which scale, while one is out on foot; and the other way round. */
  private table?: { exact: Sizes; scale: number };
  private foot?: Sizes;

  private take(now: Sizes) {
    for (const [key, v] of Object.entries(now)) if (this.shown[key] !== v) this.exact[key] = this.shown[key] = v;
  }
  private give(keys: string[], fits: (key: string, v: number) => number) {
    const out: Sizes = {};
    for (const key of keys) out[key] = this.shown[key] = fits(key, round(key, this.exact[key]!));
    return out;
  }
  /** The world was shown at `was` and is at `now`: the same brush in the hand, in the world's new measure. */
  zoom(was: number, now: number, sizes: Sizes, fits: (key: string, v: number) => number): Sizes {
    if (!(was > 0) || !(now > 0) || was === now) return sizes;
    this.take(sizes);
    for (const key of Object.keys(sizes)) this.exact[key]! *= was / now;
    return this.give(Object.keys(sizes), fits);
  }
  /**
   * What fits has changed under the brush, as the ground is drawn finer or coarser now. A size that was held at a limit comes
   * back as far as it may; one that fits as it is stays to the millimetre.
   */
  refit(sizes: Sizes, fits: (key: string, v: number) => number): Sizes {
    this.take(sizes);
    const out: Sizes = {};
    for (const [key, v] of Object.entries(sizes)) {
      const free = round(key, this.exact[key]!), held = v !== free && v !== this.exact[key];
      out[key] = this.shown[key] = fits(key, held ? free : v);
    }
    return out;
  }
  /**
   * From the table down to one's own size. What is a hand's breadth on the table is far too small to work with on foot, and
   * a step's breadth on foot would cover the whole table: so each place has its brush, and keeps it until one is back.
   */
  down(scale: number, sizes: Sizes, start: Sizes): Sizes {
    this.take(sizes);
    this.table = { exact: { ...this.exact }, scale };
    this.exact = {};
    this.shown = {};
    const out = { ...sizes };
    for (const key of Object.keys(sizes)) out[key] = this.foot?.[key] ?? Math.min(sizes[key]!, start[key]!);
    this.take(out);
    return out;
  }
  /**
   * And back up again: the table's own brush, for the scale it is shown at now. The first time it is one that suits the
   * table (`first`), as the brush from below would be a grain of sand on a large map; a larger one from below stays.
   */
  up(scale: number, sizes: Sizes, first: Sizes, fits: (key: string, v: number) => number): Sizes {
    this.foot = { ...sizes };
    this.exact = {};
    this.shown = {};
    this.take(sizes);
    if (!this.table) for (const key of Object.keys(sizes)) this.exact[key] = Math.max(sizes[key]!, first[key] ?? 0);
    else for (const [key, v] of Object.entries(this.table.exact)) if (key in sizes) this.exact[key] = v * this.table.scale / scale;
    return this.give(Object.keys(sizes), fits);
  }
}
