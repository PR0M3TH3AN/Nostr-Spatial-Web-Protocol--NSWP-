import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Mark } from "./voxel/studio.js";

// Define for both the page and terrain workers. Only an opted-in page creates
// projections. Workers receive their plain data, never a URL.
declare const __forgeLayers: boolean;
export const layersBuild = typeof __forgeLayers !== "undefined" && __forgeLayers;

// A projection for sampling, never input to a writer. Enumerable so a
// worker copy and the existing per-stroke cache keys carry the same number.
export type LayerStroke = Stroke & { readonly reliefSeed: number };

function freshNumber(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

export function checkedNumber(n: number) {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw Error("Choose a whole number from 0 to 4294967295.");
  return n;
}

// Only on an explicit preview. A second preview keeps the first frame.
export function protect(source: Recipe) {
  return {
    ...source,
    edits: source.edits.map((s: Stroke & { reliefSeed?:number }): LayerStroke =>
      ({ ...s, reliefSeed: checkedNumber(s.reliefSeed ?? source.seed) })),
  };
}

export function layerTools(search: string, random = freshNumber) {
  if (!layersBuild || new URLSearchParams(search).get("layers") !== "1") return;
  const draw = () => checkedNumber(random());
  // Once on press, before the path splits across districts. Pass this same
  // stroke through every extension, worker job, Undo and Redo.
  function begin(s: Stroke): LayerStroke {
    return { ...s, reliefSeed: draw() };
  }
  // Only for a fresh brush. Copies, named presets and edits keep their
  // original numbers. Use the existing width of each kind of variation.
  function beginMark(m: Mark): Mark {
    const mark = {...m};
    if (m.formation) mark.formation = {...m.formation,seed:draw() & 65535};
    if (m.falls) mark.falls = {...m.falls,seed:draw() & 65535};
    if (m.sow) mark.sow = {...m.sow,seed:draw()};
    return mark;
  }
  return { begin, beginMark, protect, draw };
}

export type LayerTools = NonNullable<ReturnType<typeof layerTools>>;
