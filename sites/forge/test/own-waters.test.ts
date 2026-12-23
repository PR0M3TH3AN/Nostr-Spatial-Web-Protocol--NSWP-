import { expect, it } from "vitest";
import { applyEdit, difference } from "../src/collaboration.js";
import { waves } from "../src/environment.js";
import { checked } from "../src/library.js";
import { resizedMap } from "../src/map-size.js";
import { maxOwnWaters, type OwnWater } from "../src/own-waters.js";
import { compose, partition, readScene, footprint } from "../src/spatial-pages.js";
import type { Pin } from "../src/release-codec.js";
import { FORMAT, newRecipe, normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";

const pond: Mark = { kind: "pond", natural: true, after: 0, radius: 6000, depth: 1200, points: [[0, 0, 3900]] };
const lake: OwnWater = { x: 0, z: 0, kind: "lake", look: "Marsh", shallow: 0x446633, deep: 0, fx: { clarity: 0, still: { ...waves.Lake, height: 20 } } };
const sea: OwnWater = { x: -20000, z: 31000, kind: "sea", fx: { edge: 40, reach: 10, surf: 0, heading: 359, steep: 100, current: waves.Stream } };
const world = (waters?: unknown, side: 64 | 320 | 640 = 64) =>
  normalize({ ...newRecipe(4, side), studio: { ...studio(), marks: [pond], ...(waters === undefined ? {} : { waters }) } });

it("reads a world whose waters have settings of their own, and saves every one of them again", () => {
  const r = world([lake, sea]);
  expect(r.format).toBe(18);
  expect(FORMAT).toBeGreaterThanOrEqual(18);
  expect(r.studio!.waters).toEqual([lake, sea]);
  expect(recipeText(JSON.parse(recipeText(r)))).toBe(recipeText(r));
  expect(checked(r).studio!.waters).toEqual([lake, sea]);
  expect(resizedMap(r, 320).studio!.waters).toEqual([lake, sea]);
});

it("leaves every other world as it was, byte for byte", () => {
  expect(world().format).toBeUndefined();
  for (const none of [[], [{ x: 3, z: 4 }], [{ x: 3, z: 4, fx: {} }]]) expect(recipeText(world(none))).toBe(recipeText(world()));
});

it("keeps them on a large map that is saved in pages", () => {
  const r = world([lake, { ...sea, z: 310000 }], 640), { scene, pages } = partition(r);
  const opened = readScene(JSON.parse(JSON.stringify(scene)), r.seed);
  expect(opened.base.format).toBe(18);
  expect(opened.base.studio!.waters).toEqual(r.studio!.waters);
  const held = new Map(pages.map(({ rows, cell }) => [{ region: { cell, bounds: footprint(rows), count: 0 } } as unknown as Pin, rows]));
  expect(recipeText(compose(opened, held, true))).toBe(recipeText(r));
});

it("carries them between two people who build together", () => {
  const steps: Recipe[] = [world(), world([lake]), world([lake, sea]), world([{ ...lake, kind: "sea" }, sea]), world([sea]), world()];
  for (let i = 1; i < steps.length; i++)
    expect(recipeText(applyEdit(steps[i - 1]!, difference(steps[i - 1]!.studio!, steps[i]!.studio!)))).toBe(recipeText(steps[i]!));
});

it("refuses what it can't keep, instead of dropping it", () => {
  const own = (o: object) => () => world([{ x: 0, z: 0, kind: "lake", ...o }]);
  for (const o of [{ kind: "bog" }, { look: "toString" }, { x: 32001 }, { z: 0.5 }, { deep: 0x1000000 }, { shallow: -1 }, { tide: 3 }, { fx: null }, { fx: { debris: "Shells" } },
    { fx: { clarity: 101 } }, { fx: { heading: 360 } }, { fx: { still: { ...waves.Lake, height: 601 } } }]) expect(own(o), JSON.stringify(o)).toThrow(/Invalid (water|environment) settings/);
  for (const list of [{}, "all", [null], Array(maxOwnWaters + 1).fill(lake)]) expect(() => world(list)).toThrow("Invalid water settings.");
  expect(world(Array(maxOwnWaters).fill(lake)).studio!.waters).toHaveLength(maxOwnWaters);
  expect(() => normalize({ seed: 4, format: FORMAT + 1 })).toThrow(/needs a newer Forge/);
});
