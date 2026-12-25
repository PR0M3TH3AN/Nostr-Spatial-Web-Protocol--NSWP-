import { expect, it } from "vitest";
import { crowded, heap, riverWood } from "../src/crowded.js";
import { checked, MAX_BYTES } from "../src/library.js";
import { fieldReader } from "../src/voxel/field.js";
import { recipeText, stateRoot } from "../src/voxel/recipe.js";

const r = crowded(), top = (x: number, z: number) => fieldReader(r).top(x * 1000, z * 1000)!;

it("is the same map in every build, so two results can be compared", async () => {
  // A change here makes another map: its results need a new name, and BitPulse has to know that name first.
  expect(await stateRoot(checked(JSON.parse(recipeText(r))))).toBe("98ac584593797c1c0460b301f34623b7101836cc4b2eff9f4c4583088cb5ca9e");
  expect(recipeText(r).length).toBeLessThan(MAX_BYTES / 4);
});

it("has high ground from the start, as every map that was once made with the large brush", () => {
  expect([r.boundsMm[1], r.boundsMm[3], r.boundsMm[4]]).toEqual([-128000, 160000, 384000]);
  const broad = r.edits.filter((s) => s.profile?.pitchMm);
  // Under the heap, not on top of it: the strokes over them are the many.
  expect([broad.length, broad.every((s) => s.id <= broad.length), r.edits.length]).toEqual([7, true, 457]);
  const over = r.edits.filter((s) => s.pointsMm.some(([x, , z]) => Math.hypot(x, z) < s.radiusMm));
  expect(over.length).toBeGreaterThan(100);
});

it("shows each place at the height of its ground, dry, with the river under the last one", () => {
  expect(Math.abs(top(heap[0], heap[2]) / 1000 - heap[1])).toBeLessThan(3);
  expect(Math.abs(top(riverWood[0], riverWood[2]) / 1000 - riverWood[1])).toBeLessThan(3);
  for (const [x, z] of [[heap[0], heap[2]], [60, -60], [100, -60]] as const) expect(top(x, z)).toBeGreaterThan(r.studio!.sea!);
  const river = r.studio!.marks!.find((m) => m.kind === "river")!;
  expect(river.points.some(([x, z]) => Math.hypot(x / 1000 - riverWood[0], z / 1000 - riverWood[2]) < 5)).toBe(true);
  // Lines on the heap, two hands long with the large brush and up to 25 m off, don't reach the wood.
  const wood = r.studio!.marks!.filter((m) => m.kind === "forest").at(-1)!;
  for (const [x, z] of wood.points) expect(Math.abs(z / 1000) - wood.radius / 1000 > 25 || x / 1000 - wood.radius / 1000 > 50 + 25).toBe(true);
});
