// Bake the three read-only exhibits. Their authoring flags are never enabled
// in the editor, and generating the pub costs no headset CPU time.
import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { wayfarer } from "./wayfarer.mjs";
import { previewLevel } from "./src/preview-levels.ts";
import { roomFittings, faceCuts } from "./src/new-kinds.ts";
import { recipeText } from "./src/voxel/recipe.ts";

const out = process.argv[2];
roomFittings.open = faceCuts.open = true;
for (const id of ["lantern","guard","cabin"]) {
  const recipe = id==="lantern" ? await wayfarer() : await previewLevel(id==="guard"?"bunker":"cabin");
  // Keep the entire eight-person formation inside the furnished room.
  const spawn = recipe.studio.entities.find(e=>e.kind==="spawn");
  if (id==="guard") Object.assign(spawn,{x:4400,z:7200});
  if (id==="cabin") Object.assign(spawn,{x:3450,z:-2350});
  writeFileSync(join(out,"tour-"+id+".json"),recipeText(recipe));
}
// On the desk in the guard quarters (src/guard-dressing.ts).
copyFileSync(new URL("./rifle-trial/rifle.forge-model.json", import.meta.url), join(out, "tour-rifle.json"));
