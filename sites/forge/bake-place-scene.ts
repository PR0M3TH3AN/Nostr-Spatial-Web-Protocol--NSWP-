// A level of ours, set up as its page does it but without a screen, for bake-place.ts and its check.
import * as T from "three";
import { lighting } from "./src/fx-data.js";
import { eveningMood } from "./src/place-moods.js";
import { asBuilt, placeJob } from "./src/place-job.js";
import { placeSource } from "./src/place-file.js";
import { levelRecipe } from "./place-levels.js";
import type { Recipe } from "./src/voxel/recipe.js";
import { fieldReader } from "./src/voxel/field.js";
import { windowSky } from "./src/room-daylight-stop.js";

export async function guardScene() { return placeScene(await levelRecipe("guard")); }

/** Any room of the tour. `dress`: what the page puts in it that isn't saved with it. */
export async function placeScene(recipe: unknown, dress?: import("./src/studio-instances.js").PlacedModels["previewDressing"]) {
  const page = globalThis as Record<string, unknown>, blank = { style: {}, addEventListener() {}, getContext: () => null };
  page.__questTour = true;
  if (!(page.location as { search?: string } | undefined)?.search) page.location = { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" };
  page.document ??= { baseURI: "file:///", createElement: () => blank, createElementNS: () => blank };
  const { Blockout, groundMaterial } = await import("./src/blockout.js"), { PlacedModels } = await import("./src/studio-instances.js"), { checked } = await import("./src/library.js");
  const drawing = checked(recipe), studio = drawing.studio!, scene = new T.Scene(), model = new T.Group();
  scene.add(model);
  const b = new Blockout(scene, model, groundMaterial() as ConstructorParameters<typeof Blockout>[2]), models = new PlacedModels(model);
  if (dress) models.previewDressing = dress;
  // The page has a ground mesh. Offline, resolve terrain-relative lamps from the
  // drawing's field before Blockout.apply, or the bulbs wait invisibly at y=0.
  if (studio.lights.some(l => l.aboveSoil !== undefined) && studio.motion?.ground !== false)
    b.soil = fieldReader(drawing).top;
  b.apply(studio);
  models.apply(studio.models as never, (_x: number, _z: number, from: number) => from - .08, studio.effects as never);
  return { studio, scene, model, b, models };
}

/** What fx.ts makes of a drawing's doors and its one spotlight. */
function fixturesOf({ studio, models }: Awaited<ReturnType<typeof placeScene>>) {
  const list = studio.effects ?? [], fixtures = new Map<number, T.Object3D>(), root = new T.Group();
  const light = studio.paint?.effects?.light ?? lighting;
  list.forEach((s, i) => {
    const m = new T.Object3D();
    m.position.set(s.x / 1000, s.y / 1000, s.z / 1000);
    if (s.kind === "Gate") { m.scale.set(s.w / 1000, s.h / 1000, s.d / 1000); m.rotation.y = (s.yaw ?? 0) * Math.PI / 180; fixtures.set(i, m); }
    if (s.kind === "Lamp") {
      const l = new T.SpotLight(light.tint, light.power * .18, s.h / 1000, Math.atan2(s.w, s.h), light.falloff / 100);
      l.position.copy(m.position); l.target.position.copy(m.position).y -= 1;
      root.add(l, l.target);
    }
  });
  return { models, root, fixtures, list } as never;
}

export async function guardPlace(recipe?: Recipe) {
  const made = recipe ? await placeScene(recipe) : await guardScene();
  return { ...placeJob(made.b, fixturesOf(made), [asBuilt, eveningMood], 3), from: placeSource(made.studio) };
}
/** Of any other level: all its rooms, each floor of them, and the air around. The first `fine` with 2 cm to a sample. */
export async function levelPlace(id: string, recipe?: Recipe, mood = "built") {
  if (id === "guard") return guardPlace(recipe);
  const made = await placeScene(recipe ?? await levelRecipe(id), id === "cabin" ? (await import("./src/preview-levels.js")).cabinDressing(() => true) : undefined);
  const s = id === "daylight" ? windowSky(made.studio, mood === "afternoon" ? "afternoon" : "morning") : made.studio;
  if (s !== made.studio) made.b.atmosphere.apply(s, made.b.water.sky, made.b.water.sunlight);
  return { ...placeJob(made.b, fixturesOf(made), [{ ...asBuilt, name: mood }], 3, true), from: placeSource(s) };
}
