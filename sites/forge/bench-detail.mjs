// node --import tsx sites/forge/bench-detail.mjs
// Count submitted triangles before frustum culling and shadow passes. These
// are geometry counts for fixed fixtures, not elapsed GPU or headset time.
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "./src/blockout.ts";
import { original } from "./src/catalog.ts";
import { Planting } from "./src/planting.ts";
import { Wind } from "./src/wind.ts";
import { PlacedModels } from "./src/studio-instances.ts";
import { lantern } from "./src/studio-model.ts";
import { putModel } from "./src/studio-assets.ts";
import { Coast } from "./src/coast.ts";
import { Landscape } from "./src/landscape.ts";
import { footprint, layout, studio } from "./src/voxel/studio.ts";
import { normalize } from "./src/voxel/recipe.ts";
import { candidateChunks, chunkField } from "./src/voxel/field.ts";
import { meshChunk } from "./src/voxel/mc.ts";
import { distantIndices } from "./src/voxel/distant.ts";
import { ravine } from "./ravine.mjs";

const rows = [];
function record(fixture, full, distant, batches) {
  rows.push({ fixture, full, distant, fewer: Math.round(100 * (1 - distant / full)) + "%", batches });
}
const far = new Vector3(0, 110, 0);
function compare(name, group, update) {
  const active = () => group.children.filter((m) => m.visible && m.isMesh && m.geometry.index);
  const triangles = () =>
    active().reduce(
      (n, m) =>
        n + ((m.isInstancedMesh ? m.count : 1) * Math.min(m.geometry.index.count, m.geometry.drawRange.count)) / 3,
      0,
    );
  const before = triangles();
  update();
  record(name, before, triangles(), active().length);
}
{
  const g = new Group(),
    plants = new Planting(g, new Wind());
  const rows = Array.from({ length: 384 }, (_, i) => ({
    kind: i < 96 ? (i % 2 ? "pine" : "oak") : i % 2 ? "fern" : "grass",
    x: (i % 20) * 3000 - 30000,
    z: Math.floor(i / 20) * 3000 - 30000,
  }));
  plants.apply(
    rows,
    () => 0,
    original,
    () => true,
  );
  compare("96 trees + 288 patches", g, () => plants.viewer(0, 0, true, 110));
}
{
  const g = new Group(),
    rooms = new Blockout(new Scene(), g, groundMaterial());
  const blocks = Array.from({ length: 64 }, (_, i) => {
    const x = (i % 8) * 8 - 31,
      z = Math.floor(i / 8) * 8 - 31;
    return {
      ...footprint("room", [x, 4, z], [x + 6, 4, z + 5], 500, 3000, 200, "gray"),
      profile: "timber",
      windows: true,
      trim: true,
      roof: true,
    };
  });
  rooms.apply(layout({ ...studio(), blocks }));
  compare("64 timber rooms", g, () => rooms.viewer(far));
}
{
  const g = new Group(),
    coast = new Coast(g),
    plan = new Landscape();
  plan.compile({ ...studio(), sea: 4100 }, [], () => true);
  coast.update(plan, () => 4150, { scatter: 100 });
  compare("Shore scatter", g, () => coast.viewer(far));
}
{
  const g = new Group(),
    models = new PlacedModels(g);
  let assets;
  for (let x = -12; x < 12; x++) assets = putModel(assets, lantern(), { x: x * 1000, y: 0, z: 0, scale: 100, yaw: 45 });
  models.apply(assets, () => 0);
  compare("24 lanterns", g, () => models.viewer(far));
}
for (const [label, r] of [
  ["Rolling hills", normalize({ seed: 7 })],
  ["Ravine", normalize(ravine())],
]) {
  let full = 0,
    distant = 0,
    batches = 0;
  for (const c of candidateChunks(r)) {
    const f = chunkField(r, c);
    if (!f.crosses) continue;
    const m = meshChunk(f, 250, true);
    if (!m.indices.length) continue;
    const paint = new Uint8Array(m.wear.length * 8);
    for (let i = 0; i < m.wear.length; i++) paint[i * 8 + 6] = m.relief[2 * i];
    const packed = await distantIndices(m, paint);
    full += m.indices.length / 3;
    distant += (packed === m.indices ? m.indices.length : packed.length - m.indices.length) / 3;
    batches++;
  }
  record(label, full, distant, batches);
}
console.table(rows);
