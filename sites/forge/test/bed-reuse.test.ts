import { expect, it } from "vitest";
import { BasinCache, type Plan } from "../src/voxel/basins.js";
import { adjustedStudio, sculptedBasin } from "../src/voxel/field.js";
import { newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";

const river: Mark = {kind:"river", radius:2000, natural:true, after:0,
  points:[[-4000,0,4500],[5000,0,4200]]};
const stamp: Stroke = {id:1, op:"add", pointsMm:[[0,3400,1300]], radiusMm:1100};

function pages(plan: Plan) {
  return Array.from(plan.pages?.values() ?? [plan]);
}

it.each([64,320,640] as const)("replays bank edits on a pristine bed through branching history at %i m", side => {
  const cache = new BasinCache();
  const base = {...newRecipe(42,side), studio:{...studio(), marks:[river]}};
  const sample = (edits: Stroke[]) => {
    const r = {...base, edits};
    const cached = sculptedBasin(r, cache)!;
    const fresh = sculptedBasin(structuredClone(r))!;
    const expected = pages(fresh);
    expect(pages(cached)).toHaveLength(expected.length);
    for (const [i,page] of pages(cached).entries()) {
      expect(page.cut.every((value,j) => value === expected[i].cut[j])).toBe(true);
      expect(page.fill?.every((value,j) => value === expected[i].fill![j])).toBe(true);
    }
    return pages(cached);
  };
  const first = sample([stamp]);
  const branch = sample([{...stamp, op:"dig"}]);
  expect(first.some((p,i) => p.cut.some((v,j) => v !== branch[i].cut[j]))).toBe(true);
  sample([{...stamp, pointsMm:[[0,3400,0]]}]);
  sample([]);
  sample([stamp]);
});

it("reuses only matching raw water inputs and releases the bed on dry worlds", () => {
  const cache = new BasinCache();
  const r: Recipe = {...newRecipe(7), studio:{...studio(), marks:[river]}, edits:[stamp]};
  const plan = cache.read(r);
  expect(cache.read(structuredClone(r))).toBe(plan);
  const center: Recipe = {...r, edits:[{...stamp, pointsMm:[[0,3400,0]]}]};
  expect(adjustedStudio(center)).not.toBe(center.studio);
  const drain: Mark = {kind:"drain",radius:1200,points:[[0,0,0]]};
  for (const changed of [
    {...center, studio:adjustedStudio(center)}, {...r, edits:[]},
    {...r, studio:{...r.studio!, sea:5000}},
    {...r, studio:{...r.studio!, marks:[drain, river]}},
    {...r, terrain:{...r.terrain,baseMm:2000}},
    {...r, boundsMm:newRecipe(7,320).boundsMm},
  ]) {
    const prior = cache.read(structuredClone(r));
    expect(cache.read(changed)).not.toBe(prior);
  }
  const prior = cache.read(structuredClone(r));
  expect(cache.read(newRecipe(7))).toBeNull();
  expect(cache.read(structuredClone(r))).not.toBe(prior);
});
