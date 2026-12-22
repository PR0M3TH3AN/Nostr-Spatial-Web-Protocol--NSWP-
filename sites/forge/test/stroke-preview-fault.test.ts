import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { normalize, type Stroke } from "../src/voxel/recipe.js";
import { previewTiles, tilePlan, type Tile } from "../src/voxel/residency.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

vi.mock("../src/voxel/field.js", async (original) => ({
  ...await original<typeof import("../src/voxel/field.js")>(),
  previewBasin() { throw Error("no page here"); },
}));

it("still previews the ground when the streams under the brush can't be cut alone, and says so once", async () => {
  const answers: MeshAnswer[] = [];
  const worker = { onmessage: undefined as unknown as (e: { data: MeshJob }) => Promise<void>, postMessage(a: MeshAnswer) { answers.push(a); } };
  vi.stubGlobal("self", worker);
  try {
    await import("../src/voxel/worker.js");
    const saved = JSON.parse(readFileSync(new URL("../lantern-tarn.json", import.meta.url), "utf8")), tarn = normalize(saved.recipe ?? saved);
    const tip: Stroke = { id: tarn.edits.at(-1)!.id + 1, op: "add", radiusMm: 24000, pointsMm: [[0, 10000, 0], [4800, 10000, 0]], profile: { curve: "round", core: 10, height: 4000, noise: 20, scale: 2000, pitchMm: 500 } };
    const tiles = new Map<string, Tile>();
    previewTiles(tarn, tilePlan(tarn, [{ x: 0, z: 0 }]), tip, tiles);
    const patches = Object.fromEntries(tiles), keys = Object.keys(patches);
    await worker.onmessage({ data: { job: 1, recipe: tarn, revision: 1, tip, preview: true, keys, patches } });
    expect(keys.length).toBeGreaterThan(1);
    expect(answers.map((a) => a.key)).toEqual(keys);
    expect(answers.every((a) => a.mesh && !a.error)).toBe(true);
    expect(answers.map((a) => a.slow)).toEqual(["no page here", ...keys.slice(1).map(() => undefined)]);
  } finally { vi.unstubAllGlobals(); }
});
