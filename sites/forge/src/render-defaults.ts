// One opt-in at a time, across all worlds. Promote only after checking both
// eyes, edits, context recovery and sustained timings beyond the X10 tour.
// No URL, saved preference or dependency on the benchmark in this module.
export const renderDefaults: Readonly<{
  quality: Partial<import("./quality-trials.js").QualityPolicy>;
  questPace: "full" | "native" | "72" | "fast" | "half" | "stress";
  instanceRanges: boolean;
  terrainSuffix: boolean;
  baseTopology: boolean;
  landFast: boolean;
  reliefDepth: 1 | 1.4 | 2 | 3;
  opaqueCrowns: boolean;
  probeAxes: boolean;
  giPacking: boolean;
  skyReuse: boolean;
  discardMirrorDepth: boolean;
  farCuts: boolean;
  leanRules: boolean;
  visibleAtlas: boolean;
  visiblePits: boolean;
  separateEyes: boolean;
  combineStudio: boolean;
  plantOrder: boolean;
}> = Object.freeze({
  quality: Object.freeze({}),
  questPace: "full",
  instanceRanges: false,
  terrainSuffix: false,
  baseTopology: false,
  landFast: false,
  reliefDepth: 1,
  opaqueCrowns: false,
  probeAxes: false,
  giPacking: false,
  skyReuse: false,
  discardMirrorDepth: false,
  farCuts: false,
  leanRules: false,
  visibleAtlas: false,
  visiblePits: false,
  separateEyes: false,
  combineStudio: false,
  plantOrder: false,
});
