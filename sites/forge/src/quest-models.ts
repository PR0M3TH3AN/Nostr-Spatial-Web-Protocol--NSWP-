import type { QuestScene } from "./quest-stops.js";
import { writeVan } from "./van-placement.js";
import { studio } from "./voxel/studio.js";
import { newRecipe,normalize } from "./voxel/recipe.js";

function stand() {
  const recipe = newRecipe(1729);
  recipe.terrain.heightMm = 0;
  return recipe;
}
function onExit(dispose: () => void) {
  const close = (event: PageTransitionEvent) => {
    if (event.persisted) return;
    removeEventListener("pagehide", close);
    dispose();
  };
  addEventListener("pagehide", close);
}

export function van(): QuestScene {
  const recipe = stand();
  if(writeVan)return {
    recipe:normalize({...recipe,studio:{...studio(),vans:[{x:0,y:recipe.terrain.baseMm,z:-1000,yaw:323}]}}),
    enter(_kit,forge){onExit(()=>forge.surveyVans?.dispose());},
  };
  let update: (() => void) | undefined;
  return {
    recipe,
    async enter(kit, forge) {
      const { FieldParty07 } = await import("./vehicle-tour.js");
      const van = new FieldParty07();
      van.group.position.set(0, forge.groundBelow(recipe, 0, -1, recipe.boundsMm[4]/1000) ?? forge.groundOffset, -1);
      van.group.rotation.y = -0.64;
      forge.group.add(van.group);
      onExit(() => van.dispose());
      if (!await van.preload("far")) throw Error("Could not load the survey van.");
      update = () => van.update(kit.head);
      update();
    },
    frame() { update?.(); }
  };
}

export function cast(): QuestScene {
  const recipe = stand();
  let update: ((dt: number) => void) | undefined;
  return {
    recipe,
    async enter(kit, forge) {
      const { FigureGallery, figureCast } = await import("./figure-gallery.js");
      const gallery = new FigureGallery(forge.group, "/figure-worker.js");
      gallery.root.position.set(0, forge.groundBelow(recipe,0,0,recipe.boundsMm[4]/1000) ?? forge.groundOffset, 4);
      onExit(() => gallery.dispose());
      let elapsed = 0;
      update = dt => gallery.update(kit.head, elapsed += dt);
      const choices = [{ id: "all" as const, name: "Whole cast" }, ...figureCast];
      let chosen: typeof choices[number]["id"] = "all";
      kit.controls.add(...choices.map(({id, name}) => ({
        id: "fg-cast-" + id, section: "my-worlds", label: name,
        on: () => id === chosen,
        async act() {
          if (await gallery.show(id)) { chosen = id; kit.controls.add(); }
        }
      })));
      await gallery.show("all");
    },
    frame(dt) { update?.(dt); }
  };
}
