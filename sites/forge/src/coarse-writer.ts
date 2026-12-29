import { coarseErosion } from "./brush-in-hand.js";

declare const __coarseStrokes: boolean;
/**
 * Whether the tools here make strokes as coarse as the picture (world format 46): only in a build with `--coarse-strokes`. Every
 * build reads them. A release may open this once the one before it reads them too, so that there is always a way back.
 */
export const coarseWriter = {
  open: typeof __coarseStrokes !== "undefined" && __coarseStrokes,
  /**
   * The kinds of Erode that do so too. Each joins alone, after a picture of a stroke 4 m high, fine beside coarse, from above and on
   * foot: one that shows straight lines or steps there stays out, as Gullies does (docs/backlog/forge-sculpt-what-you-see.md).
   */
  erosion: ["runoff", "strata"] as readonly string[],
};

/** Whether this Erode is kept as coarse as the picture. */
export const erodesCoarsely = (pattern: string, painted: boolean) =>
  coarseWriter.open && coarseWriter.erosion.includes(pattern) && coarseErosion(pattern, painted);
