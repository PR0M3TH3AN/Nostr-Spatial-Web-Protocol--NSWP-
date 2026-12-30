import { expect, it } from "vitest";
import recipes from "../examples/forest-recipes.json" with { type: "json" };
import { openWood } from "../src/tree-files.js";
import { buildPlant } from "../src/tree-worker.js";
import type { Growth } from "../src/growth.js";

it("opens every ready forest as a maker's own file, beside designs that are there", () => {
  for (const [name, wood] of Object.entries(recipes)) {
    const own = { treeA: { model: 3, girth: 70 } }, { next, sow } = openWood(JSON.stringify(wood), own);
    expect(next, name).toMatchObject(own);
    expect(sow.plants.length, name).toBe(wood.sow.plants.length);
    // Only settings that a Forge of today reads: nothing here needs a newer world format.
    expect(Object.values(wood.designs).flatMap(Object.keys).filter((k) => !["model", "seed", "height", "spread", "foliage", "autumn"].includes(k)), name).toEqual([]);
  }
});
it("grows a bare tree with its wood and without a leaf", () => {
  const { treeA } = recipes["Winter hardwoods"].designs;
  // Leaves have the lower half of the picture's rows (tree-worker.ts).
  const leaves = (form: Growth) => buildPlant({ key: "bare", kind: "treeA", form }).shape.uv.filter((v, i) => i % 2 === 1 && v < 0).length;
  expect(leaves(treeA)).toBe(0);
  expect(leaves({ ...treeA, foliage: 100 })).toBeGreaterThan(300);
}, 60000);
