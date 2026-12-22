import { beforeEach, expect, it } from "vitest";
import { palmBay } from "../src/palm-bay.js";
import { rollingSea, waves } from "../src/environment.js";
import { newKinds, tooNew } from "../src/new-kinds.js";
import type { Studio } from "../src/voxel/studio.js";

beforeEach(() => { newKinds.open = false; });
const empty = { blocks: [], lights: [], plants: [] } as unknown as Studio;
const plant = (kind: string) => ({ ...empty, plants: [{ id: "a", kind, x: 0, z: 0, seed: 1, scale: 300 }] }) as unknown as Studio;

it("keeps the new plants and the rolling sea out of people's own worlds for one release", () => {
  expect(tooNew(palmBay().studio)).toBe(true);
  expect(tooNew(plant("coconut"))).toBe(true);
  expect(tooNew({ ...empty, paint: { waterFX: { surf: 0 } } } as unknown as Studio)).toBe(true);
  expect(tooNew({ ...empty, paint: { garden: { bamboo: {} } } } as unknown as Studio)).toBe(true);
  // What people have today stays theirs, trees in real sizes too.
  for (const s of [undefined, empty, plant("oak"), plant("pine")]) expect(tooNew(s)).toBe(false);
  newKinds.open = true; // as it is released now
  expect(tooNew(palmBay().studio)).toBe(false);
});

it("gives a sea at rest waves as it starts to roll, and leaves chosen ones alone", () => {
  expect(rollingSea(undefined)).toEqual({ surf: 60, still: waves.Ocean });
  expect(rollingSea({ still: waves.Lake }).still).toEqual(waves.Ocean);
  const mine = { still: { ...waves.Ocean, height: 400 } };
  expect(rollingSea(mine)).toEqual({ ...mine, surf: 60 });
  expect(rollingSea(rollingSea(mine))).toEqual(mine);
});
