import { expect, it } from "vitest";
import { crowded } from "../src/crowded.js";
import { checked } from "../src/library.js";
import { fieldReader, strokeBox } from "../src/voxel/field.js";
import { recipeText, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { activeFocus, tilePlan } from "../src/voxel/residency.js";
import { crowdedCaves, places } from "./crowded-caves.js";

/** The pieces a small stroke at this place touches, as somebody standing there sees them. */
function pieces(r: Recipe, [x, z]: readonly [number, number]) {
  const top = fieldReader(r).top(x * 1000, z * 1000), s = { id: r.edits.length + 1, op: "add", radiusMm: 2500, pointsMm: [[x * 1000, Math.round(top), z * 1000]], profile: { curve: "round", core: 35, height: 500, noise: 0, scale: 4000 } } as Stroke, b = strokeBox(s);
  const under = [...tilePlan({ ...r, edits: [...r.edits, s] }, [activeFocus({ x, z }, { x, z, radius: 2.5 }, undefined, 1)]).values()]
    .filter((p) => b[0] <= (p.x + p.span) * 1000 && b[3] >= p.x * 1000 && b[2] <= (p.z + p.span) * 1000 && b[5] >= p.z * 1000);
  return { exact: under.filter((p) => p.span === 8 && !p.surface).length, surface: under.filter((p) => p.surface).length };
}
const over = (r: Recipe, [x, z]: readonly [number, number]) => r.edits.filter((s) => { const b = strokeBox(s); return x * 1000 >= b[0] && x * 1000 <= b[3] && z * 1000 >= b[2] && z * 1000 <= b[5]; }).length;

it.each([[1, 40], [10, 170]] as const)("times %i: a world the Forge opens, with over %i strokes at each of the three places", (times, most) => {
  const r = checked(JSON.parse(recipeText(crowdedCaves(times))));
  expect(r.edits.length).toBe(times * (crowded().edits.length + 150) + 1);
  for (const at of Object.values(places)) expect(over(r, at)).toBeGreaterThan(most);
});

it("has exact cubes over the tunnel and by the river, and surface pieces on the open hill", () => {
  const r = crowdedCaves();
  expect(pieces(r, places.heap)).toMatchObject({ exact: 0 });
  expect(pieces(r, places.heap).surface).toBeGreaterThan(0);
  for (const at of [places.tunnel, places.bank]) expect(pieces(r, at).exact).toBeGreaterThan(0);
});

it("has a tunnel to walk through, with metres of ground over it, also with ten times the strokes", () => {
  for (const times of [1, 10] as const) {
    const g = fieldReader(crowdedCaves(times)), [x, z] = places.tunnel;
    expect(g(x * 1000, 6000, z * 1000)).toBeGreaterThan(1000);
    expect(g.top(x * 1000, z * 1000)).toBeGreaterThan(9500);
    expect(g(x * 1000, 9000, z * 1000)).toBeLessThan(0);
  }
});
