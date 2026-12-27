// Where the ground can have changed between two moments of one world: under the strokes that came or went, and nowhere else. A
// place's height hangs on the strokes over it alone (`fieldReader` passes by all others), so nothing beside them has to be read
// again. Not for a river or a floor that is cut anew: those move ground further away.
import { strokeBox } from "./field.js";
import type { Recipe, Stroke } from "./recipe.js";
import { boxColumns } from "./shore-ground.js";

/** The strokes that came or went between the two, or undefined where strokes alone can't tell what changed. */
function changedStrokes(before: Recipe, after: Recipe): Stroke[] | undefined {
  if (before.studio !== after.studio || before.terrain !== after.terrain || before.seed !== after.seed ||
      before.district !== after.district || before.boundsMm.some((v, i) => v !== after.boundsMm[i])) return;
  const had = new Set(before.edits), has = new Set(after.edits), changed = [...before.edits.filter((s) => !has.has(s)), ...after.edits.filter((s) => !had.has(s))];
  // Many at once is another world, or the same one read anew.
  if (changed.length > 8) return;
  const kept = before.edits.filter((s) => has.has(s));
  let i = 0;
  for (const s of after.edits) if (had.has(s) && kept[i++] !== s) return;
  return changed;
}
/** Whether the height at x, z (mm) can differ between the two, or undefined where strokes alone can't tell. */
export function touchedGround(before: Recipe, after: Recipe): ((x: number, z: number) => boolean) | undefined {
  // Its whole box, not only its brush: the search for the top of a column begins at the height of every box over it.
  const over = changedStrokes(before, after)?.map(strokeBox);
  if (!over) return;
  return (x, z) => over.some((b) => x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5]);
}
/** Which of these columns of the shore keep the ground they have: no stroke that came or went reaches them. */
export function stillColumns(before: Recipe, after: Recipe, columns: Iterable<number>): Set<number> {
  const changed = changedStrokes(before, after), half = after.boundsMm[3];
  if (!changed) return new Set();
  // A box that ends exactly between two columns belongs to both.
  const under = boxColumns(changed.map(strokeBox).map((b) => [b[0] - 1, b[2] - 1, b[3], b[5]]), half);
  return new Set([...columns].filter((c) => !under.has(c)));
}
