import { DEFAULTS, WIDE_BOUNDS, LARGE_BOUNDS } from "./strokes.js";
import type { Recipe } from "./recipe.js";
import { strokeBox } from "./field.js";

export const MAX_BYTES = 1024 * 1024;
// Old signed scenes reserve path × volume. Keep that calculation exact.
type Accounting = "volume" | "columns";
export function checkBudget(r: Recipe, model: Accounting = "columns") {
  if ((![String(DEFAULTS.boundsMm),String(WIDE_BOUNDS),String(LARGE_BOUNDS)].includes(String(r.boundsMm))) || r.grid.cellMm !== 250 || r.grid.chunkCells !== 32)
    throw Error("This world needs a different terrain grid.");
  let work = 0;
  for (const s of r.edits) {
    work += strokeWork(r,s,model);
    if (work > SCULPT_BUDGET) throw Error(SCULPT_LIMIT);
  }
  return work;
}

export const SCULPT_BUDGET=600_000_000;
export const SCULPT_LIMIT="This stroke exceeds the sculpting budget. Try a smaller radius or a shorter stroke, or undo earlier sculpting.";
export function strokeWork(r:Recipe,s:Recipe["edits"][number],model: Accounting = "columns") {
  const b = strokeBox(s);
  const samples = (i: number) => 1 + Math.ceil((Math.min(r.boundsMm[i+3], b[i+3]) - Math.max(r.boundsMm[i], b[i])) / 250);
  const n = s.pointsMm.length, depth = samples(1), volume = n * depth;
  const columns=samples(0)*samples(2);
  // Volumetric tools evaluate every segment per voxel. Keep the old guard
  // for them and for single footprints covering over 1/4 of the work limit.
  if(model==="volume" || !s.profile || columns*depth>SCULPT_BUDGET/4)return columns*volume;
  // Surface paths project once per column. Weight the simpler inner vertical
  // updates in groups of eight and reserve extra work for procedural noise.
  // Cap the saving at 20x and never increase an existing stroke's cost.
  const projected=n+Math.ceil(depth/8)+(s.profile.noise || s.profile.form || s.op==="erode" ? 8 : 0);
  return Math.min(columns*volume, Math.max(Math.ceil(columns*volume/20), columns*projected));
}
