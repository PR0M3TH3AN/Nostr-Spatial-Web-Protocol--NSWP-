import { expect, it } from "vitest";
import { bedsFrom, cutBeds, newBeds } from "../src/beds-ahead.js";
import { palmBay } from "../src/palm-bay.js";
import { stressWorld640 } from "../src/stress640.js";
import { sculptedBasin } from "../src/voxel/field.js";
import { normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

// The rivers' beds of a stroke come from a worker, and the page has nothing left to cut in the picture in which the ground comes.
const raise = (r: Recipe, x: number, z: number): Recipe => ({ ...r, edits: [...r.edits, { id: (r.edits.at(-1)?.id ?? 0) + 1, op: "add", radiusMm: 4000,
  profile: { curve: "round", core: 10, height: 1200, noise: 0, scale: 2000 }, pointsMm: [[x, 5000, z]] } as Stroke] });
const bytes = (a?: ArrayBufferView) => Buffer.from(a?.buffer as ArrayBuffer ?? new ArrayBuffer(0));

it.each([["Palm Bay", palmBay], ["Bellwater", stressWorld640]] as const)("%s: the beds are the same to the last bit, and kept for the strokes after", (_, make) => {
  const world = normalize(make()), first = raise(world, 120000, -80000);
  const beds = bedsFrom(structuredClone(cutBeds(first)))!, page = structuredClone(first);
  const pages = new Map([...beds.sculpted ?? []].map(([key, { page }]) => [key, page])), here = sculptedBasin(page, beds)!, fresh = sculptedBasin(structuredClone(first))!;
  expect([...here.pages!.keys()]).toEqual([...fresh.pages!.keys()]);
  for (const [key, bed] of fresh.pages!) for (const part of ["cut", "fill", "banks", "rim"] as const) expect(Buffer.compare(bytes(here.pages!.get(key)![part]), bytes(bed[part]))).toBe(0);
  // Not one page is cut here again.
  expect(beds.keeps).toBe(true);
  if (newBeds(world, first, false)) expect(pages.size).toBeGreaterThan(0);
  for (const [key, bed] of pages) expect(here.pages!.get(key)).toBe(bed);
  if (!pages.size) return; // Bellwater's rivers take no strokes: they lie as they were drawn.
  const next = sculptedBasin(raise(page, 121000, -80000), beds)!;
  expect([...next.pages!].filter(([key, bed]) => bed !== pages.get(key)).length).toBeLessThan(5);
});
it("asks for them where the page can't know them: the first stroke after the water, its Undo, and one that moves water", () => {
  const world = normalize(palmBay()), first = raise(world, 120000, -80000), second = raise(first, 121000, -80000);
  expect(newBeds(world, first, false)).toBe(true);
  expect(newBeds(first, world, false)).toBe(true);
  expect(newBeds(first, second, false)).toBe(false);
  expect(newBeds(first, second, true)).toBe(true);
  const dry = { ...world, studio: { ...world.studio!, marks: [] } };
  expect(newBeds(dry, raise(dry, 0, 0), true)).toBe(false);
});
