// Every world of ours and whether its rooms have their finished light: for the command that makes it (bake-place.ts), for the build, which
// stops where one is missing or was made for other walls, and for the test (place-levels.test.ts). The list is the tour's own, which Dev
// Worlds has its doors from, and each drawing comes from the stop's own `load`, so a new world is in it by itself.
import "./place-switches.js";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { placeHead } from "./src/place-file.js";
import type { Recipe } from "./src/voxel/recipe.js";

/** Those that may be without for now, and why. The only reasons: "being made", or a hard limit of the graphics chip, said out loud. A world without a room under a roof needs none and isn't here. */
export const withoutLight: Readonly<Record<string, string>> = {
};

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url)), json = (path: string) => JSON.parse(readFileSync(here(path), "utf8")) as unknown;
/** As the rooms' build makes them (quest-rooms.mjs). */
async function fitted(place: "cabin" | "guard" | "lantern") {
  const { roomFittings, faceCuts } = await import("./src/new-kinds.js"), was = [roomFittings.open, faceCuts.open] as const;
  roomFittings.open = faceCuts.open = true;
  try { return place === "guard" ? await (await import("./guard-quarters.js")).guardQuarters() : place === "lantern" ? await (await import("./wayfarer.mjs")).wayfarer() : await (await import("./src/preview-levels.js")).previewLevel(place); }
  finally { [roomFittings.open, faceCuts.open] = was; }
}
/** The drawings that the build writes for its pages (build.mjs), by their address. */
const written: Record<string, () => unknown> = {
  "/tour-guard.json": () => fitted("guard"), "/tour-lantern.json": () => fitted("lantern"), "/tour-cabin.json": () => fitted("cabin"),
  "/pump-house.json": async () => (await import("./src/pump.js")).pumpHouse(), "/pump-dusk.json": async () => (await import("./src/pump.js")).pumpHouse(true),
  "/orchard.json": async () => (await import("./orchard.mjs")).orchard(), "/split-falls.json": async () => (await import("./split-falls.mjs")).splitFalls(),
  "/oak-grove.json": async () => (await import("./grove.mjs")).grove(), "/woodland.json": async () => (await import("./woodland.mjs")).woodland(),
  "/ravine.json": async () => (await import("./ravine.mjs")).ravine(), "/crowded-1.json": async () => (await import("./src/crowded.js")).crowded(),
  "/lantern-tarn.json": () => json("lantern-tarn.json"), "/examples/fern-falls.json": () => json("examples/fern-falls.json"),
};
/** Those that a page loads piece by piece: here in one. */
const inPieces: Record<string, () => Promise<unknown>> = {
  bellwater640: async () => (await import("./src/stress640.js")).stressWorld640(), "palmbay640-2": async () => (await import("./src/palm-bay.js")).palmBay(),
  // These two wait for a worker with their models. This is what they stand on.
  layers: async () => (await import("./src/quest-ground.js")).levelGround(), movement: async () => new (await import("./src/character-quest.js")).ChrMovementScene([]).recipe,
};

const page = globalThis as Record<string, unknown>;
async function stops() {
  page.__questTour = true;
  page.location ??= { pathname: "/", search: "?tour=guard", origin: "https://forge.invalid", href: "https://forge.invalid/?tour=guard" };
  return (await import("./src/quest-tour.js")).tour;
}
export const placeLevels = async () => (await stops()).map((stop) => stop.id);

/** A level's drawing as its page has it, without a page or a network. */
export async function levelRecipe(id: string): Promise<Recipe> {
  if (inPieces[id]) return JSON.parse(JSON.stringify(await inPieces[id]())) as Recipe;
  const stop = (await stops()).find((s) => s.id === id);
  if (!stop) throw Error("No level called " + id);
  const was = page.fetch;
  page.fetch = async (to: string | URL) => {
    const path = new URL(String(to), "https://forge.invalid").pathname;
    if (!written[path]) throw Error(id + " asks for " + path + ", which place-levels.ts doesn't know how to make.");
    return new Response(JSON.stringify(await written[path]()));
  };
  try { return JSON.parse(JSON.stringify((await stop.load()).recipe)) as Recipe; } finally { page.fetch = was; }
}

/** A different sun needs a separate solve. Lamp gains alone share a solve. */
export const sunsOf = (id: string) => id === "daylight" ? ["built", "afternoon"] : ["built"];
export const moodsOf = (id: string) => id === "guard" ? ["built", "evening"] : sunsOf(id);
export const lightFile = (id: string, mood: string) => here(`places/${id}-${mood}.light`);

export type LevelLight = { id: string; rooms: number; lamps: number; /** Which of its rooms need their light made. */ stale: number[]; /** "": it fits. */ wrong: string };
/** Whether a level's rooms have their light, made of the walls, lamps and furniture that stand there now. `change` is for a test that moves something. */
export async function lightOf(id: string, change?: (recipe: Recipe) => void): Promise<LevelLight> {
  const { levelPlace } = await import("./bake-place-scene.js"), { roomKeys } = await import("./src/place-keys.js"), { roomsOf } = await import("./src/place-job.js"), { checked } = await import("./src/library.js");
  const recipe = await levelRecipe(id);
  change?.(recipe);
  const studio = checked(recipe).studio, rooms = studio ? roomsOf(studio).length : 0, all = { id, rooms, lamps: studio?.lights.length ?? 0 };
  if (!rooms) return { ...all, stale: [], wrong: "" };
  if (moodsOf(id).some((mood) => !existsSync(lightFile(id, mood)))) return { ...all, stale: Array.from({ length: rooms }, (_, i) => i), wrong: `The light of ${id} hasn't been made.` };
  const stale = new Set<number>();
  let fits = true;
  for (const sun of sunsOf(id)) {
    const job = await levelPlace(id, recipe, sun), keys = roomKeys(job);
    for (const mood of job.moods) {
      const h = placeHead(readFileSync(lightFile(id, mood)));
      if (h.mood !== mood || h.from !== job.from || h.rooms.length !== keys.length) fits = false;
      keys.forEach((key, i) => { if (h.rooms[i]?.key !== key) stale.add(i); });
    }
  }
  return { ...all, stale: [...stale], wrong: fits && !stale.size ? "" : `The light of ${id} was made for other walls, lamps or furniture, or another sun.` };
}
export const howTo = "Run: node --import tsx sites/forge/bake-place.ts --missing";
