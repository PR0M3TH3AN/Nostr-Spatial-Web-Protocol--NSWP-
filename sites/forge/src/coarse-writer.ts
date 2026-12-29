declare const __coarseStrokes: boolean;
/**
 * Whether the tools here make strokes as coarse as the picture (world format 46): only in a build with `--coarse-strokes`. Every
 * build reads them. A release may open this once the one before it reads them too, so that there is always a way back.
 */
export const coarseWriter = {
  open: typeof __coarseStrokes !== "undefined" && __coarseStrokes,
  /** Erode, too. Shut: its patterns are too narrow for the picture's points and look angular on foot (docs/backlog/forge-sculpt-what-you-see.md). */
  erosion: false,
};
