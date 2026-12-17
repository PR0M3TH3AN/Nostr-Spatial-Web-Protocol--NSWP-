// node --import tsx sites/forge/bench-oaks.mjs
// Model-space geometry submitted before frustum and shadow passes. No GPU timings.
import { Group } from "three";
import { grove } from "./grove.mjs";
import { checked } from "./src/library.ts";
import { Planting, template } from "./src/planting.ts";
import { Wind } from "./src/wind.ts";
import { MAX_TREES } from "./src/voxel/studio.ts";

const { studio } = checked(grove());
const oakRow = studio.plants.filter((p) => p.kind === "oak");
const forest = Array.from({ length: MAX_TREES }, (_, i) => ({
  kind: "oak",
  x: ((i % 12) - 6) * 2300,
  z: (Math.floor(i / 12) - 4) * 2300,
}));
for (const [name, plants, paint] of [
  ["Oak Grove", oakRow, studio.paint],
  ["Dense realistic", forest, { ...studio.paint, garden: { oak: { style: 3 } } }],
]) {
  const batch = new Planting(new Group(), new Wind());
  batch.apply(
    plants,
    () => 4000,
    paint,
    () => true,
  );
  // The seed changes the shape but not how many indices a design uses.
  const full = plants.reduce((n, p) => n + template("oak", p.form ?? paint.garden.oak, 2).index.count / 3, 0);
  const report = [];
  for (const z of [4, 15, 26, 90]) {
    batch.viewer(0, z, false, 5.6);
    let triangles = 0,
      batches = 0;
    const counts = [0, 0, 0];
    for (const [key, mesh] of batch.batches) {
      if (!mesh.visible) continue;
      counts[Number(key.at(-1))] += mesh.count;
      batches++;
      triangles += (mesh.count * mesh.geometry.index.count) / 3;
    }
    const [far, mid, close] = counts;
    report.push({
      z,
      close,
      mid,
      far,
      batches,
      triangles,
      full,
      saved: Math.round(100 * (1 - triangles / full)) + "%",
    });
  }
  console.log(name);
  console.table(report);
}
