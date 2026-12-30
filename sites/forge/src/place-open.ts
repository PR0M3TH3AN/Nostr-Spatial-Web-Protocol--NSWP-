// The finished light of our own levels (bake-place.ts), put in as a level opens and before its walls are built: each file is
// fetched only by the level it belongs to. The guard quarters bring theirs themselves, with their evening (quest-stops.ts).
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { pageAddress } from "./address.js";
import { loadPlace } from "./place-load.js";
import { placeSource, type PlaceFile } from "./place-file.js";
import type { Recipe } from "./voxel/recipe.js";

declare const __finishedPlaces: readonly string[] | undefined;
/** The levels whose file this build has, by the name of their stop (build.mjs). */
export const finishedPlaces = (): readonly string[] => (typeof __finishedPlaces === "undefined" ? undefined : __finishedPlaces) ?? [];
/** So long the door stays shut for it, ms. Later than that the live lamps have the visit: no light changes under somebody's eyes. */
const within = 8000;

/** Whether it is in. If not, the live light is there as in any other world, and `why` says so: once to the console, and to the check of every world. */
export async function openPlace(id: string, recipe: Recipe, kit: WorldKit, forge: Forge): Promise<string | undefined> {
  if (!finishedPlaces().includes(id) || !recipe.studio) return "none";
  const { rooms } = forge.blockout.coatings.shade, asked = new URLSearchParams(pageAddress()?.search);
  if (asked.get("light") === "old") return "not asked for";
  const without = (why: string) => { rooms.place.why = why; console.warn("The finished light of " + id + " isn't used: " + why); return why; };
  let file: PlaceFile;
  try {
    file = await Promise.race([loadPlace(id, "built"), new Promise<never>((_, late) => setTimeout(() => late(Error("It took too long.")), within))]);
  } catch (e) { return without((e as Error).message); }
  if (file.book.from !== placeSource(recipe.studio)) return without("it was made for other walls, lamps or furniture.");
  rooms.place.watch(kit.drawnWith?.renderer.domElement);
  rooms.place.add(file);
  rooms.place.show("built");
  rooms.place.why = "";
  rooms.switched();
}
