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
/** So long the door stays shut for it, ms. After that one comes in by the light of the live lamps, and it takes their place softly when it is there. */
const within = 8000;

/** Whether it is in. If not, the live light is there as in any other world, and `why` says so: once to the console, and to the check of every world. */
export async function openPlace(id: string, recipe: Recipe, kit: WorldKit, forge: Forge): Promise<string | undefined> {
  if (!finishedPlaces().includes(id) || !recipe.studio) return "none";
  const { rooms } = forge.blockout.coatings.shade, asked = new URLSearchParams(pageAddress()?.search);
  if (asked.get("light") === "old") return "not asked for";
  const without = (why: string) => { rooms.place.why = why; console.warn("The finished light of " + id + " isn't used: " + why); return why; };
  const from = placeSource(recipe.studio);
  let late = false;
  /** Puts it in, or says why not. */
  const put = (file: PlaceFile) => {
    // Somebody may have built on meanwhile.
    const { studio } = late ? forge.recipe() : recipe;
    if (file.book.from !== from || late && (!studio || placeSource(studio) !== from)) return without("it was made for other walls, lamps or furniture.");
    rooms.place.watch(kit.drawnWith?.renderer.domElement);
    rooms.place.add(file);
    if (late) rooms.place.arrive("built"); else rooms.place.show("built");
    rooms.place.why = "";
    rooms.switched();
    return undefined;
  };
  const coming = loadPlace(id, "built").then(put, (e: Error) => without(e.message));
  return Promise.race([coming, new Promise<string>((go) => setTimeout(() => { if (!rooms.place.ready) { late = true; rooms.place.why ||= "It is still on its way."; } go(rooms.place.why); }, within))]);
}
