// The worlds of ours whose light can be worked out ahead of time (bake-place.ts), each with its drawing as its page has it: by the
// same name as its stop of the tour (quest-tour.ts, quest-stops.ts), and without a page or a network.
import type { Recipe } from "./src/voxel/recipe.js";

/** As the rooms' build makes them (quest-rooms.mjs). */
async function fitted(place: "cabin" | "bunker" | "lantern") {
  const { roomFittings, faceCuts } = await import("./src/new-kinds.js"), was = [roomFittings.open, faceCuts.open] as const;
  roomFittings.open = faceCuts.open = true;
  try { return JSON.parse(JSON.stringify(place === "lantern" ? await (await import("./wayfarer.mjs")).wayfarer() : await (await import("./src/preview-levels.js")).previewLevel(place))) as Recipe; }
  finally { [roomFittings.open, faceCuts.open] = was; }
}
const pump = async (dusk?: boolean) => JSON.parse(JSON.stringify((await import("./src/pump.js")).pumpHouse(dusk))) as Recipe;

export const placeLevels: Record<string, () => Promise<Recipe>> = {
  guard: () => fitted("bunker"),
  lantern: () => fitted("lantern"),
  cabin: () => fitted("cabin"),
  ferry: async () => (await import("./src/ferry-trial.js")).ferryTrial(),
  bunker: async () => (await import("./src/bunker.js")).bunker(),
  "cabin-cuts": async () => (await import("./src/cut-examples.js")).furnished((await import("./src/lakeside.js")).lakeside(), "cabin"),
  "pump-house": () => pump(),
  "pump-dusk": () => pump(true),
  orchard: async () => (await import("./orchard.mjs")).orchard(),
  weather: async () => (await import("./src/lakeside.js")).lakeside(),
  "split-falls": async () => (await import("./split-falls.mjs")).splitFalls(),
  woodland: async () => (await import("./woodland.mjs")).woodland(),
  ravine: async () => (await import("./ravine.mjs")).ravine(),
  highlands: async () => (await import("./src/highlands.js")).highlands(),
  bellwater: async () => (await import("./src/stress.js")).stressWorld(),
  bellwater640: async () => (await import("./src/stress640.js")).stressWorld640(),
  "palmbay640-2": async () => (await import("./src/palm-bay.js")).palmBay(),
  "crowded-1": async () => (await import("./src/crowded.js")).crowded(),
};
