import { describe, expect, it } from "vitest";
import { needsNewer, newRecipe, normalize, recipeText, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { BrushCache, chunkField, fieldAt, fieldReader, hillsHeight, liftedBox } from "../src/voxel/field.js";
import { LIFT_NUMBERS } from "../src/voxel/strokes.js";
import { profileHeight } from "../src/voxel/profile-height.js";
import { checkBudget } from "../src/voxel/sculpt-budget.js";

// Format 46: a stroke as coarse as the ground it was drawn on. This Forge reads it; none of its tools makes one yet.
const flat: Recipe = { ...newRecipe(7, 320), terrain: { preset: "rolling-hills", heightMm: 0, baseMm: 4000 } };
const world = (...edits: Stroke[]) => normalize({ ...flat, edits });
const profile = { curve: "round" as const, core: 20, height: 1500, noise: 0, scale: 4000, pitchMm: 1000 };
const at: Stroke["pointsMm"] = [[0, 4000, 0], [9000, 4000, 3000]];
const raise = (more: Partial<Stroke> = {}): Stroke => ({ id: 1, op: "add", radiusMm: 8000, pointsMm: at, profile, ...more });
const erode = (pattern: Stroke["pattern"], id = 1): Stroke => ({ id, op: "erode", pattern, strength: 2, shapeOnly: true, radiusMm: 12000, pointsMm: at, profile });
/** Rows of -300 mm in the middle, 120 mm around: a hilltop that was rounded. */
const lift = Array.from({ length: 13 }, (_, j) => [-6, j - 6, ...Array.from({ length: 13 }, (_, i) => Math.max(Math.abs(i - 6), Math.abs(j - 6)) < 3 ? -300 : 120)]);
const smooth = (id = 1, more: Partial<Stroke> = {}): Stroke => ({ id, op: "smooth", strength: 2, radiusMm: 12000, pointsMm: [[0, 4000, 0]], profile, lift, ...more });
const every: Record<string, Stroke> = { raise: raise(), dig: raise({ op: "dig" }), landform: raise({ profile: { ...profile, form: "mountain" } }),
  runoff: erode("runoff"), strata: erode("strata"), gullies: erode("gullies"), scree: erode("scree"), smooth: smooth() };

describe("strokes as coarse as the ground was drawn", () => {
  it("are read, say format 46, and are written the same way again", () => {
    for (const [what, s] of Object.entries(every)) {
      const r = world(s), text = recipeText(r);
      expect(r.format, what).toBe(46);
      expect(recipeText(JSON.parse(text)), what).toBe(text);
      expect(checkBudget(r), what).toBeGreaterThan(0);
    }
    // What was a lift before stays in its own format, and so does everything finer.
    expect(world(raise({ radiusMm: 16000 })).format).toBe(5);
    expect(world({ ...raise(), profile: { ...profile, pitchMm: undefined } }).format).toBeUndefined();
  });

  it("change nothing between the points that the picture has", () => {
    for (const [what, s] of Object.entries(every)) {
      const r = world(s), step = 1000;
      let most = 0, moved = 0;
      for (let x = -21000; x <= 21000; x += 250) for (let z = -19000; z <= 19000; z += 250) {
        const i = Math.floor(x / step) * step, j = Math.floor(z / step) * step, u = (x - i) / step, v = (z - j) / step;
        const drawn = (hillsHeight(r, i, j) * (1 - u) + hillsHeight(r, i + step, j) * u) * (1 - v) + (hillsHeight(r, i, j + step) * (1 - u) + hillsHeight(r, i + step, j + step) * u) * v;
        most = Math.max(most, Math.abs(hillsHeight(r, x, z) - drawn));
        moved = Math.max(moved, Math.abs(hillsHeight(r, x, z) - 4000));
      }
      expect(moved, what).toBeGreaterThan(200);
      expect(most, what).toBeLessThanOrEqual(1);
    }
  });

  it("keep a stair and a tunnel cut by hand, and carry them along", () => {
    const step = (id: number, x: number, y: number): Stroke => ({ id, op: "dig", radiusMm: 500, pointsMm: [[x, y, -500], [x, y, 500]], profile: { ...profile, pitchMm: undefined, curve: "level", core: 85, height: 400 } });
    const by = [step(1, -500, 3700), step(2, 500, 3400), { id: 3, op: "dig", radiusMm: 1000, pointsMm: [[4000, 1500, 4000]] } as Stroke];
    const before = fieldReader(world(...by, { ...raise({ id: 4 }), pointsMm: [[-60000, 4000, 0]] }));
    for (const [what, s] of Object.entries(every)) {
      const r = world(...by, { ...s, id: 4 }), after = fieldReader(r), alone = world({ ...s, id: 4 });
      const rise = (x: number, z: number) => hillsHeight(alone, x, z) - 4000;
      for (const [x, z] of [[-500, 0], [500, 0], [-500, 250], [2500, 0]] as const) expect(Math.abs(after.top(x, z) - before.top(x, z) - rise(x, z)), what).toBeLessThanOrEqual(2);
      const up = rise(4000, 4000);
      expect(fieldAt(r, 4000, 1500 + up, 4000), what).toBeGreaterThan(0);
      expect(fieldAt(r, 4000, 200 + up, 4000), what).toBeLessThan(0);
      expect(liftedBox(r, r.edits[2]!)[1], what).toBeLessThanOrEqual(liftedBox(world(...by), r.edits[2]!)[1] + Math.max(0, up));
    }
  });

  it("give the same ground however it is asked for", () => {
    const fine: Stroke = { id: 1, op: "dig", radiusMm: 1600, pointsMm: [[0, 4000, 0]], profile: { ...profile, pitchMm: undefined, height: 350 } };
    const cache = new BrushCache();
    for (const [what, s] of Object.entries(every)) {
      const r = world(fine, { ...s, id: 2 }), again = normalize(JSON.parse(recipeText(r))), read = fieldReader(r), key = { cx: 0, cy: Math.floor(read.top(0, 0) / 8000), cz: 0 };
      const chunk = chunkField(r, key);
      for (const other of [cache.prepare(r)(key), chunkField(again, key)]) expect(Buffer.from(other.values.buffer, other.values.byteOffset, other.values.byteLength).equals(Buffer.from(chunk.values.buffer)), what).toBe(true);
      const size = chunk.size;
      for (let j = 0; j < size; j++) expect(chunk.values[1 + size * (j + size)]! + 0, what).toBe(fieldAt(r, 0, (key.cy * 32 + j - 1) * 250, 0) + 0);
      expect(Math.abs(profileHeight(r, -4, -4, 8)(0, 0) - read.top(0, 0)), what).toBeLessThanOrEqual(1);
    }
  });

  it("are refused when they say anything this Forge can't stand for", () => {
    const wrong: Record<string, Stroke> = {
      "a spacing of its own": raise({ profile: { ...profile, pitchMm: 750 } }),
      "too narrow": raise({ radiusMm: 3999 }),
      "too wide": raise({ radiusMm: 128001 }),
      "a level": raise({ profile: { ...profile, curve: "level" } }),
      "worn color": { ...erode("runoff"), shapeOnly: undefined },
      "water at work": erode("hydraulic"),
      "a smooth without its lift": smooth(1, { lift: undefined }),
      "a lift on a raise": raise({ lift }),
      "a lift on a fine smooth": smooth(1, { profile: { ...profile, pitchMm: undefined } }),
      "beside its brush": smooth(1, { lift: [[13, 0, 5]] }),
      "out of order": smooth(1, { lift: [[0, 1, 5], [0, 0, 5]] }),
      "runs that are one": smooth(1, { lift: [[0, 0, 5], [1, 0, 5]] }),
      "a zero at the end": smooth(1, { lift: [[0, 0, 5, 0]] }),
      "half a millimetre": smooth(1, { lift: [[0, 0, .5]] }),
      "higher than any brush": smooth(1, { lift: [[0, 0, 320001]] }),
      "no numbers": smooth(1, { lift: [[0, 0]] }),
      "too many": smooth(1, { radiusMm: 100000, lift: Array.from({ length: 129 }, (_, j) => [-64, j - 64, ...Array(LIFT_NUMBERS / 128).fill(1)]) }),
    };
    for (const [what, s] of Object.entries(wrong)) expect(() => world(s), what).toThrow();
    // A small map has no room for lifts.
    expect(() => normalize({ ...newRecipe(7), edits: [raise()] })).toThrow();
    // One that changes nothing isn't part of the world.
    expect(world(smooth(1, { lift: [] })).edits).toEqual([]);
  });
});

it("still refuses by name what it doesn't read", () => {
  for (const format of [26, 37, 45, 47]) {
    expect(needsNewer({ format })).toBe(true);
    expect(() => normalize({ ...flat, format, edits: [] })).toThrow(/needs a newer Forge/);
  }
  for (const format of [1, 25, 36, 46]) expect(needsNewer({ format })).toBe(false);
});
