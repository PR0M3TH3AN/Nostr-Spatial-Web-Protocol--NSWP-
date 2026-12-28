import { MeshDesk } from "../sites/forge/src/mesh/index.js";
import { recipe } from "../sites/forge/src/figure-recipe.js";
import { poses } from "./flex.js";
for (const id of ["villager", "dog"]) {
  const model = new MeshDesk().preview(recipe(id, 0));
  let line = "";
  for (const { result: r } of poses(model, id === "dog").tests()) {
    if (r.angle === 0) line += "\n" + r.label.padEnd(9);
    line += (" " + r.volumePct + "% " + r.crossings + "/" + r.internal + "/" + r.folds).padEnd(20);
  }
  console.log(id, line);
}
