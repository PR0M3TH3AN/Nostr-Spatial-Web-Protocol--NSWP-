// The beds of a world's rivers and lakes, cut off the page. The first stroke after the water was drawn, and one across a river,
// need them cut anew: 50 to 100 ms in a large world, and the page asked for them in the picture in which the new ground came.
import { BasinCache, channels, locateBed, needsBanks, type Plan } from "./voxel/basins.js";
import { sculptedBasin } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";

/** Whether the beds of `after` can't be told from those of `before`, once a stroke between them moved no water (`recut`). */
export function newBeds(before: Recipe, after: Recipe, recut: boolean) {
  const marks = channels(after);
  return !!marks.length && (recut || needsBanks(before, channels(before)) !== needsBanks(after, marks));
}
/** In a worker: everything there is to know of this world's beds. */
export function cutBeds(r: Recipe): BasinCache {
  const beds = new BasinCache();
  sculptedBasin(r, beds);
  return beds;
}
/** On the page: what came over from the worker, as if it had been cut here. Nothing where they are too many to keep. */
export function bedsFrom(sent: BasinCache): BasinCache | undefined {
  const beds = Object.assign(new BasinCache(), sent);
  if (!beds.keeps) return;
  const locate = (p?: Plan) => { if (p) { locateBed(p); for (const page of p.pages?.values() ?? []) locateBed(page); } };
  locate((sent as unknown as { previous?: { plan: Plan } }).previous?.plan);
  for (const { page } of beds.sculpted?.values() ?? []) locateBed(page);
  return beds;
}
