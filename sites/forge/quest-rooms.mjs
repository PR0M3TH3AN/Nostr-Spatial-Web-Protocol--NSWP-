// Bake the three read-only exhibits. Their authoring flags are never enabled
// in the editor, and generating the pub costs no headset CPU time.
import { copyFileSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { wayfarer } from "./wayfarer.mjs";
import { previewLevel } from "./src/preview-levels.ts";
import { roomFittings, faceCuts } from "./src/new-kinds.ts";
import { recipeText } from "./src/voxel/recipe.ts";

const out = process.argv[2];
cpSync(new URL("./places/",import.meta.url),join(out,"places"),{recursive:true});
roomFittings.open = faceCuts.open = true;
for (const id of ["lantern","guard","cabin"]) {
  let recipe = id==="lantern" ? await wayfarer() : await previewLevel(id==="guard"?"bunker":"cabin");
  // The Guard quarters show all of the engine: the mountain and the gate, the way down, and the machines in the rooms.
  if (id==="guard" && globalThis.__forgeLibrary) {
    const [{ guardLand }, { guardDepths }, { guardThings }] = await Promise.all([import("./src/guard-land.ts"), import("./src/guard-depths.ts"), import("./src/guard-things.ts")]);
    const { guardYard } = await import("./src/guard-yard.ts");
    const baked = recipe.studio.models;
    recipe = guardYard(guardThings(guardDepths(guardLand(recipe))));
    // bake-place-scene.ts bakes previewLevel before the tour is dressed.
    // Keep the wall, air and unchanged furniture samples for both switches.
    const { tourLight } = await import("./src/place-file.ts");
    for (const mood of ["built", "evening"]) {
      const path = join(out,"places","guard-"+mood+".light");
      const light = tourLight(gunzipSync(readFileSync(path)),baked,recipe.studio.models);
      writeFileSync(path,gzipSync(light));
    }
  }
  // Keep the entire eight-person formation inside the furnished room.
  const spawn = recipe.studio.entities.find(e=>e.kind==="spawn");
  if (id==="guard") Object.assign(spawn,{x:4400,z:7200});
  if (id==="cabin") Object.assign(spawn,{x:3450,z:-2350});
  if (id==="guard" && process.argv.includes("--speed-tests")) {
    const { packGuard } = await import("./src/speed-pack.ts");
    const rifle = readFileSync(new URL("./rifle-trial/rifle.forge-model.json",import.meta.url),"utf8");
    writeFileSync(join(out,"speed-guard.json"),JSON.stringify(packGuard(recipe,rifle)));
  }
  writeFileSync(join(out,"tour-"+id+".json"),recipeText(recipe));
}
// On the desk in the guard quarters (src/guard-dressing.ts).
copyFileSync(new URL("./rifle-trial/rifle.forge-model.json", import.meta.url), join(out, "tour-rifle.json"));
