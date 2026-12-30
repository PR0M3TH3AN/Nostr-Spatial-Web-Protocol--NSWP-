// The finished light of our own levels (bake-place.ts), put in as a level opens and before its walls are built: each file is
// fetched only by the level it belongs to. The guard quarters bring theirs themselves, with their evening (quest-stops.ts).
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { pageAddress } from "./address.js";
import { loadPlace } from "./place-load.js";
import { placeSource, type PlaceFile } from "./place-file.js";
import type { Recipe } from "./voxel/recipe.js";

/** By the name of its stop, and as it is built. place-levels.test.ts holds this list to the files there are. */
export const finishedPlaces: ReadonlySet<string> = new Set(["lantern", "cabin"]);
/** So long the door stays shut for it, ms. Later than that the live lamps have the visit: no light changes under somebody's eyes. */
const within = 8000;

/** Whether it is in. If not, `why` says it to a trial, and the live light is there as in any other world. */
export async function openPlace(id: string, recipe: Recipe, kit: WorldKit, forge: Forge): Promise<string | undefined> {
  if (!finishedPlaces.has(id) || !recipe.studio) return "none";
  const { rooms } = forge.blockout.coatings.shade, asked = new URLSearchParams(pageAddress()?.search);
  if (asked.get("light") === "old") return "not asked for";
  let file: PlaceFile;
  try {
    file = await Promise.race([loadPlace(id, "built"), new Promise<never>((_, late) => setTimeout(() => late(Error("It took too long.")), within))]);
  } catch (e) { return rooms.place.why = (e as Error).message; }
  if (file.book.from !== placeSource(recipe.studio)) return rooms.place.why = "The place is no longer the one it was made of.";
  rooms.place.watch(kit.drawnWith?.renderer.domElement);
  rooms.place.add(file);
  rooms.place.show("built");
  rooms.switched();
}
