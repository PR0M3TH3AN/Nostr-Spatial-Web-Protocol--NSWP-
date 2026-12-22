import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { basin, BasinCache } from "../src/voxel/basins.js";
import { adjustedStudio, hillsHeight, previewBasin, profileColumn, sculptedBasin } from "../src/voxel/field.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { hillGrid, previewTiles, tilePlan } from "../src/voxel/residency.js";

const saved = JSON.parse(readFileSync(new URL("../lantern-tarn.json", import.meta.url), "utf8"));
const tarn: Recipe = normalize(saved.recipe ?? saved);
const id = tarn.edits.at(-1)!.id + 1;
const drawn = (points: number, x = -120000, bend = 60000): Stroke => ({
  id, op: "add", radiusMm: 24000,
  pointsMm: Array.from({ length: points }, (_, i) => [Math.round(x + i * 4800 + Math.sin(i * .35) * 12000), 10000, Math.round(Math.sin(i * .5) * bend)]),
  profile: { curve: "round", core: 10, height: 4000, noise: 20, scale: 2000, pitchMm: 500 },
});

it("gives a long landscape stroke the ground its whole path gives, from nearby segments alone", () => {
  // Switchbacks and a crossing, where two passes meet and ties matter.
  const s: Stroke = { ...drawn(40), pointsMm: Array.from({ length: 40 }, (_, i) => [((i * 7) % 11) * 9000 - 45000, 4000 + i * 50, ((i * 5) % 13) * 8000 - 48000]) };
  const flat = { ...newRecipe(3, 640), terrain: { heightMm: 0, baseMm: 4000 } }, r = normalize({ ...flat, edits: [s] });
  const step = s.profile!.pitchMm!, stroke = r.edits[0]!;
  let raised = 0;
  for (let i = -160; i <= 160; i += 3) for (let j = -160; j <= 160; j += 3) {
    const whole = profileColumn(r, stroke, i * step, j * step), lift = whole ? Math.round(-whole.delta * whole.weight) : 0;
    if (lift) raised++;
    expect(hillsHeight(r, i * step, j * step)).toBe(4000 + lift);
  }
  expect(raised).toBeGreaterThan(1000);
});

it("keeps Lantern Tarn's streams from one preview to the next", () => {
  const cache = new BasinCache(), streams = { ...tarn, studio: adjustedStudio(tarn) };
  const kept = cache.read(streams)!;
  expect(kept.pages!.size).toBeGreaterThan(20);
  expect(cache.read(structuredClone(streams))).toBe(kept);
  expect(basin(structuredClone(streams))!.pages!.size).toBe(kept.pages!.size);
});

it("previews the ground the finished stroke will have, also where it moves a stream", () => {
  const cache = new BasinCache(), tiles = tilePlan(tarn, [{ x: 0, z: 0 }]);
  let crossed = 0;
  for (const s of [drawn(2), drawn(12), drawn(32), drawn(20, 200000, 9000), drawn(20, -300000, 9000)]) {
    const wanted = new Map<string, Parameters<typeof hillGrid>[1]>();
    previewTiles(tarn, tiles, { ...s, pointsMm: s.pointsMm.slice(-2) }, wanted as never);
    const patches = [...wanted.values()], preview = { ...tarn, edits: [...tarn.edits, s] }, finished = { ...preview, edits: [...preview.edits] };
    previewBasin(tarn, preview, s, patches, cache);
    const moved = JSON.stringify(adjustedStudio(finished)!.marks) !== JSON.stringify(adjustedStudio(tarn)!.marks);
    let furthest = 0;
    for (const patch of patches) {
      const a = hillGrid(preview, patch).positions, b = hillGrid(finished, patch).positions;
      for (let i = 0; i < b.length; i++) furthest = Math.max(furthest, Math.abs(a[i]! - b[i]!));
    }
    expect(patches.length).toBeGreaterThan(0);
    if (moved) crossed++;
    expect(furthest).toBe(0);
  }
  expect(crossed).toBeGreaterThan(0);
  // The finished stroke never reads a preview's bed.
  expect(sculptedBasin({ ...tarn, edits: [...tarn.edits, drawn(12)] }, cache)!.pages!.size).toBeGreaterThan(20);
});
