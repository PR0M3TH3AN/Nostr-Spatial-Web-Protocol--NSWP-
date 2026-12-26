import { crowded } from "../src/crowded.js";
import { normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

/**
 * The crowded map (src/crowded.ts) with what it lacks, for timing at the desktop: a tunnel through the heap, a river bank
 * that was sculpted over and over, and, with `times` 10, ten times as many strokes. The ground beside caves and water is made
 * of exact cubes and not of surface pieces, and a change that only helps those showed no gain on the first map (24 December 2026).
 *
 * The added strokes are small ones: ten times the large ones would be over the sculpting budget, so no world could hold them.
 * So ten times as many in the world are 1.7 to 4 times as many over one place: 177 to 327. Its text is just under the most a
 * world may have.
 * It never ships and no report names it. The first map stays as it is, or older results would be another map's.
 */
export const places = {
  /** Open hillside, many strokes over each other: surface pieces. */
  heap: [2, 12],
  /** On the hill, right over the tunnel: exact cubes. */
  tunnel: [-12, 0],
  /** On the river's bank: exact cubes, cut by the water. */
  bank: [84, -62],
} as const;

type Point = [number, number, number];
const ops = ["add", "smooth", "dig", "add", "smooth"] as const;

export function crowdedCaves(times: 1 | 10 = 1): Recipe {
  const world = crowded(), edits = world.edits.slice();
  let n = 4242;
  const between = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
  const small = (x: number, z: number, reach: number, radius: [number, number]) => {
    const op = ops[edits.length % ops.length]!, points = between(1, 2), at: Point = [between(x - reach, x + reach), between(5000, 9000), between(z - reach, z + reach)];
    edits.push({
      id: edits.length + 1, op, radiusMm: between(...radius),
      pointsMm: points === 1 ? [at] : [at, [at[0] + between(-1500, 1500), at[1], at[2] + 1000]],
      profile: { curve: "round", core: 35, height: between(150, 700), noise: 30, scale: 4000 }, ...(op === "smooth" ? { strength: 2 } : {}),
    } as Stroke);
  };
  for (let i = 0; i < 150; i++) small(82000, -61000, 9000, [3000, 6000]);
  const all = times * edits.length;
  for (let i = 0; edits.length < all; i++) small(...(i % 10 < 7 ? [0, 0, 18000] as const : i % 10 < 9 ? [82000, -61000, 10000] as const : [-60000, 60000, 50000] as const), [2000, 4500]);
  // Last, so that nothing fills it again: from one side of the heap to the other, five metres and more under its top.
  edits.push({ id: edits.length + 1, op: "dig", radiusMm: 2500, pointsMm: Array.from({ length: 19 }, (_, i): Point => [-40000 + i * 4000, 6000, [0, 500, 900, 500][i % 4]!]) });
  return normalize({ ...world, edits });
}
