import { expect, it } from "vitest";
import { shapeTour } from "../src/shape-tour.js";
import { architecture, isBox } from "../src/voxel/architecture.js";
import { toPlan } from "../src/voxel/frame.js";
import { fieldReader } from "../src/voxel/field.js";
import { normalize, recipeText } from "../src/voxel/recipe.js";
import { underfoot } from "../src/voxel/shapes.js";

it("the bridge in Dev Worlds is walked from one bank to the other without a step, and there is a way under it", () => {
  const r = shapeTour(), bridge = r.studio!.blocks.slice(0, 3);
  expect(normalize(JSON.parse(recipeText(r)))).toEqual(r);
  const top = (x: number, from = Infinity) => Math.max(...bridge.flatMap((b) => { const at = toPlan(b.frame, x, 0, true); return architecture(b).map((p) => (isBox(p) ? NaN : underfoot(p.shape, at.x, at.z, from, -Infinity, 1))); }));
  expect(top(-8990)).toBeCloseTo(3, 0); expect(top(8990)).toBeCloseTo(3, 0); expect(top(0)).toBe(1600);
  for (let x = -8990; x < 8900; x += 100) expect(Math.abs(top(x + 100) - top(x)), "at " + x).toBeLessThan(50);
  expect(top(0, 900)).toBe(-Infinity);
  // The ramps begin on the ground, and the ditch is open to the sky.
  const ground = fieldReader(r);
  for (const x of [-9500, -5000, 5000, 9500]) expect(Math.abs(ground.top(x, 0)), "ground at " + x).toBeLessThan(100);
  expect(ground.top(0, 0)).toBeLessThan(-1500);
  expect(r.studio!.blocks.filter((b) => b.shape?.kind === "block" && b.shape.lean?.[0])).toHaveLength(6);
  expect(r.studio!.blocks.filter((b) => b.shape?.kind === "arch" && b.shape.lean?.[0])).toHaveLength(1);
});
