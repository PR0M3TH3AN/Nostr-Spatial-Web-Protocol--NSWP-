// The guard tour's place, set up as the page does it but without a screen, for bake-place.ts and its check.
import * as T from "three";
import { lighting } from "./src/fx-data.js";
import { eveningMood } from "./src/place-moods.js";
import { asBuilt, placeJob } from "./src/place-job.js";

/** The recipe as the tour's build makes it (quest-rooms.mjs). */
async function guardRecipe() {
  const { roomFittings, faceCuts } = await import("./src/new-kinds.js"), { previewLevel } = await import("./src/preview-levels.js"), was = [roomFittings.open, faceCuts.open] as const;
  roomFittings.open = faceCuts.open = true;
  try { return JSON.parse(JSON.stringify(await previewLevel("bunker"))); } finally { [roomFittings.open, faceCuts.open] = was; }
}

export async function guardScene() { return placeScene(await guardRecipe()); }

/** Any room of the tour. `dress`: what the page puts in it that isn't saved with it. */
export async function placeScene(recipe: unknown, dress?: import("./src/studio-instances.js").PlacedModels["previewDressing"]) {
  const page = globalThis as Record<string, unknown>, blank = { style: {}, addEventListener() {}, getContext: () => null };
  page.__questTour = true;
  if (!(page.location as { search?: string } | undefined)?.search) page.location = { pathname: "/", search: "?tour=guard", href: "https://forge.invalid/?tour=guard" };
  page.document ??= { baseURI: "file:///", createElement: () => blank, createElementNS: () => blank };
  const { Blockout, groundMaterial } = await import("./src/blockout.js"), { PlacedModels } = await import("./src/studio-instances.js"), { checked } = await import("./src/library.js");
  const studio = checked(recipe).studio!, scene = new T.Scene(), model = new T.Group();
  scene.add(model);
  const b = new Blockout(scene, model, groundMaterial() as ConstructorParameters<typeof Blockout>[2]), models = new PlacedModels(model);
  if (dress) models.previewDressing = dress;
  b.apply(studio);
  models.apply(studio.models as never, (_x: number, _z: number, from: number) => from - .08, studio.effects as never);
  return { studio, scene, model, b, models };
}

export async function guardPlace() {
  const { studio, b, models } = await guardScene();
  // What fx.ts makes of the recipe's doors and its one spotlight.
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
  return placeJob(b, { models, root, fixtures, list } as never, [asBuilt, eveningMood], 3);
}
