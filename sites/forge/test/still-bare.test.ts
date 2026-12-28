import { expect, it } from "vitest";
import { newRecipe, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { defaultEntrance } from "../src/entities.js";
import { original } from "../src/catalog.js";
import { stillBare } from "../src/still-bare.js";
import { lakeside } from "../src/lakeside.js";

// Where nothing is there to walk by, the measured lines stay in Explore. The first thing somebody makes ends that.
const fresh = (): Recipe => { const r = newRecipe(1); r.terrain.heightMm = 0; return r; };
const having = (more: Partial<Studio>): Recipe => ({ ...fresh(), studio: { ...studio(), ...more } });

it("keeps the measured lines in a new world until something is sculpted, built, planted or painted", () => {
  expect([fresh(), having({}), having({ sun: 90, elevation: 12 }), having({ entities: [{ ...defaultEntrance, x: 9000 }], plants: [], marks: [] })].map(stillBare)).toEqual([true, true, true, true]);
  const made: Record<string, Recipe> = {
    sculpted: { ...fresh(), edits: [{ id: 1, op: "add", radiusMm: 2000, pointsMm: [[0, 0, 0]] }] as unknown as Recipe["edits"] },
    hills: newRecipe(1),
    built: having({ blocks: lakeside().studio!.blocks.slice(0, 1) }),
    planted: having({ plants: [{ kind: "oak", x: 0, z: 0, scale: 100 }] as Studio["plants"] }),
    painted: having({ marks: [{ kind: "road", radius: 1500, points: [[0, 0, 0]] }] as unknown as Studio["marks"] }),
    colored: having({ paint: original }),
    natural: having({ surface: "natural" }),
    "under water": having({ sea: 1000 }),
  };
  for (const [what, r] of Object.entries(made)) expect(stillBare(r), what).toBe(false);
});
