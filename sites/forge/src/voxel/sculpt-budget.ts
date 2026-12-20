import { DEFAULTS, WIDE_BOUNDS, LARGE_BOUNDS } from "./strokes.js";
import type { Recipe } from "./recipe.js";
import { strokeBox } from "./field.js";

export const MAX_BYTES = 1024 * 1024;
// Run the candidate accounting in the scale study only. Existing clients
// must still be able to reopen everything the live editor accepts.
export function checkBudget(r: Recipe, studyColumns = false) {
  if ((![String(DEFAULTS.boundsMm),String(WIDE_BOUNDS),String(LARGE_BOUNDS)].includes(String(r.boundsMm))) || r.grid.cellMm !== 250 || r.grid.chunkCells !== 32)
    throw Error("This world needs a different terrain grid.");
  let work = 0;
  for (const s of r.edits) {
    work += strokeWork(r,s,studyColumns);
    if (work > SCULPT_BUDGET) throw Error(SCULPT_LIMIT);
  }
  return work;
}

export const SCULPT_BUDGET=600_000_000;
export const SCULPT_LIMIT="This stroke exceeds the sculpting budget. Try a smaller radius or a shorter stroke, or undo earlier sculpting.";
export function strokeWork(r:Recipe,s:Recipe["edits"][number],studyColumns=false) {
  const b = strokeBox(s);
  const samples = (i: number) => 1 + Math.ceil((Math.min(r.boundsMm[i+3], b[i+3]) - Math.max(r.boundsMm[i], b[i])) / 250);
  const n = s.pointsMm.length, depth = samples(1), volume = n * depth;
  // Profile projection walks the path once per column, then updates the
  // vertical samples. Reserve extra noise work and bound the discount.
  const cost = studyColumns && s.profile ? Math.min(volume, Math.max(volume/10, n+depth+8)) : volume;
  return samples(0) * samples(2) * cost;
}
