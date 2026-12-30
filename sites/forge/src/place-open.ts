// The finished light of our own levels (bake-place.ts), put in as a level opens and before its walls are built: each file is
// fetched only by the level it belongs to. The guard quarters bring theirs themselves, with their evening (quest-stops.ts).
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { pageAddress } from "./address.js";
import { loadPlace } from "./place-load.js";
import { windowSky } from "./room-daylight-stop.js";
import { placeSource, type PlaceFile } from "./place-file.js";
import type { Recipe } from "./voxel/recipe.js";

declare const __finishedStreams: Record<string, { root: string; from: string; lights: NonNullable<Recipe["studio"]>["lights"] }> | undefined;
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
  // Only the built-in tour has a known full drawing behind its partial tiles.
  const stream = forge.stream;
  const match = () => {
    const full = typeof __finishedStreams !== "undefined" && __finishedStreams[id];
    return full && stream && forge.stream === stream && stream.map === id && stream.bundled &&
      !stream.editing && !stream.post && !stream.overlay.length && stream.index.info.root === full.root ? full : undefined;
  };
  const bundled = match(), from = bundled?.from ?? placeSource(recipe.studio);
  let late = false;
  /** Puts it in, or says why not. */
  const put = ([file, afternoon]: [PlaceFile, PlaceFile | undefined]) => {
    // Somebody may have built on meanwhile.
    const { studio } = late ? forge.recipe() : recipe;
    if (!studio || (bundled ? !match() : late && placeSource(studio) !== from)) return without("it was made for other walls, lamps or furniture.");
    const morning = afternoon ? windowSky(studio, "morning") : studio;
    const later = afternoon && windowSky(studio, "afternoon");
    if (file.book.mood !== "built" || file.book.from !== (afternoon ? placeSource(morning) : from) ||
        afternoon && later && (afternoon.book.mood !== "afternoon" || afternoon.book.from !== placeSource(later)))
      return without("it was made for other walls, lamps or furniture, or another sun.");
    rooms.place.watch(kit.drawnWith?.renderer.domElement);
    rooms.place.add(file, morning, bundled?.lights);
    // The stop selects the first picture when it sets the hour, never under the recipe's noon sun.
    if (afternoon) rooms.place.add(afternoon, later);
    else if (late) rooms.place.arrive("built"); else rooms.place.show("built");
    rooms.place.why = "";
    rooms.switched();
    return undefined;
  };
  const coming = Promise.all([loadPlace(id, "built"), id === "daylight" ? loadPlace(id, "afternoon") : undefined])
    .then(put, (e: Error) => without(e.message));
  return Promise.race([coming, new Promise<string>((go) => setTimeout(() => { if (!rooms.place.ready) { late = true; rooms.place.why ||= "It is still on its way."; } go(rooms.place.why); }, within))]);
}
