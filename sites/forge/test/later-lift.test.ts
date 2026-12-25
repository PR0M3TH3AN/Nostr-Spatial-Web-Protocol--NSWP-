import { expect, it } from "vitest";
import { fieldReader, hillsHeight, laterLift } from "../src/voxel/field.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

// Broad strokes lift what was sculpted before them. The answers for one column are kept for the strokes over it, and must
// be those of a recipe that has never been asked before.
let n = 9;
const rnd = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
const world = (broad: number, height: number): Recipe => {
  const edits = Array.from({ length: 60 }, (_, i): Stroke => {
    const x = rnd(-20000, 20000), z = rnd(-20000, 20000), wide = i % Math.floor(60 / broad) === 1;
    return { id: i + 1, op: rnd(0, 3) ? "add" : "dig", radiusMm: wide ? rnd(16000, 25000) : rnd(2000, 6000), pointsMm: [[x, 4000, z], [x + 6000, 5000, z + 2000]],
      profile: { curve: "round", core: 30, noise: wide ? 20 : 0, scale: 6000, height: wide ? height : 1500, ...(wide ? { pitchMm: 1000 } : {}) } };
  });
  return normalize({ ...newRecipe(5, 320), boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000], edits });
};
/** The same world as a new object, so that nothing kept for the first one can answer for it. */
const anew = (r: Recipe): Recipe => ({ ...r, edits: [...r.edits] });

it.each([["a few broad strokes", 3, 9000], ["many, found by place", 20, 9000], ["so high that the ceiling cuts them", 12, 190000]])("lifts every older stroke as before: %s", (_, broad, height) => {
  const r = world(broad, height), other = world(broad, height + 500);
  let lifted = 0, different = 0;
  for (let k = 0; k < 40; k++) {
    const x = rnd(-24000, 24000), z = rnd(-24000, 24000), layers = r.edits.filter((s) => s.profile?.pitchMm);
    // Asked in any order, with another world and another column in between.
    for (const s of [...r.edits].sort(() => rnd(0, 1) - 0.5).slice(0, 20)) {
      const got = laterLift(r, s, x, z);
      expect(laterLift(anew(r), s, x, z)).toBe(got);
      if (laterLift(other, s, x, z) !== got) different++;
      laterLift(r, s, x + 1, z);
      expect(laterLift(r, s, x, z)).toBe(got);
      if (got) lifted++;
      if (s.id > layers.at(-1)!.id) expect(got).toBe(0);
    }
    // The oldest stroke rises with the ground itself, as long as no broad stroke came before it.
    expect(laterLift(r, r.edits[0]!, x, z)).toBeCloseTo(hillsHeight(r, x, z) - hillsHeight({ ...r, edits: [] }, x, z), 6);
    expect(fieldReader(r).top(x, z)).toBe(fieldReader(anew(r)).top(x, z));
  }
  expect(lifted).toBeGreaterThan(200);
  expect(different).toBeGreaterThan(200);
});
