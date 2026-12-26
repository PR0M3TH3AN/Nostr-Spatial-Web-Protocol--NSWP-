// Where the ground can have changed between two moments of one world: under the strokes that came or went, and nowhere else. A
// place's height hangs on the strokes over it alone (`fieldReader` passes by all others), so nothing beside them has to be read
// again. Not for a river or a floor that is cut anew: those move ground further away.
import { strokeBox } from "./field.js";
import type { Recipe } from "./recipe.js";

/** Whether the height at x, z (mm) can differ between the two, or undefined where strokes alone can't tell. */
export function touchedGround(before: Recipe, after: Recipe): ((x: number, z: number) => boolean) | undefined {
  if (before.studio !== after.studio || before.terrain !== after.terrain || before.seed !== after.seed ||
      before.district !== after.district || before.boundsMm.some((v, i) => v !== after.boundsMm[i])) return;
  const had = new Set(before.edits), has = new Set(after.edits), changed = [...before.edits.filter((s) => !has.has(s)), ...after.edits.filter((s) => !had.has(s))];
  // Many at once is another world, or the same one read anew.
  if (changed.length > 8) return;
  const kept = before.edits.filter((s) => has.has(s));
  let i = 0;
  for (const s of after.edits) if (had.has(s) && kept[i++] !== s) return;
  // Its whole box, not only its brush: the search for the top of a column begins at the height of every box over it.
  const over = changed.map(strokeBox);
  return (x, z) => over.some((b) => x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5]);
}
