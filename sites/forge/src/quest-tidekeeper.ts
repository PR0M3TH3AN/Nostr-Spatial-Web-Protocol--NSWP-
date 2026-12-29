// A visit has its own model. No Studio draft, inventory or cloud state is opened.
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { PaintedModel } from "./painted-model.js";
import { newRecipe } from "./voxel/recipe.js";

export function tidekeeperScene() {
  const recipe = newRecipe(1729);
  recipe.terrain.heightMm = 0;
  return {
    recipe,
    async enter(kit: WorldKit, forge: Forge) {
      const response = await fetch("/Tidekeeper.glb", {
        mode: "same-origin", credentials: "omit", redirect: "error"
      });
      if (!response.ok) throw Error("Could not load Tidekeeper.");
      const prop = await PaintedModel.open(new Uint8Array(await response.arrayBuffer()));
      // The editor scales imports onto its small stand. The tour shows the
      // original 2.28 m model, facing the default entrance at (0, 4).
      prop.outline.visible = false;
      prop.root.scale.setScalar(1);
      const z = 1.15;
      const ground = forge.groundBelow(recipe, 0, z, recipe.boundsMm[4] / 1000);
      prop.root.position.set(0, ground ?? forge.groundOffset, z);
      prop.root.name = "quest-tidekeeper";
      forge.group.add(prop.root);
      let yaw = 0;
      kit.controls.add({
        id: "fg-tour-tidekeeper-yaw", section: "my-worlds", kind: "slider", label: "Turn Tidekeeper",
        slider: { max: () => 360, value: () => yaw, text: () => yaw + "°" },
        act(value) {
          const angle = Number(value);
          if (!Number.isInteger(angle) || angle < 0 || angle > 360) return;
          yaw = angle;
          prop.root.rotation.y = yaw * Math.PI / 180;
          kit.controls.add();
        }
      });
      const leave = (event: PageTransitionEvent) => {
        if (event.persisted) return; // The same page can return from the back cache.
        removeEventListener("pagehide", leave);
        prop.dispose();
      };
      addEventListener("pagehide", leave);
    }
  };
}
