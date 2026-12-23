import { afterEach, expect, it } from "vitest";
import { Vector2, Vector4 } from "three";
import { clarityFor, coatings, fadeDepth, fades, rollingSea, waves } from "../src/environment.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { generateLandscape } from "../src/landscape-generation.js";
import { newKinds, waveSettings } from "../src/new-kinds.js";
import { oceanEnds, oceanStarts } from "../src/ocean-start.js";
import { crestShape, newSea, seaAt, seaHeight } from "../src/sea.js";
import { formatNeeded, normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { Group } from "three";
import { Water } from "../src/water.js";
import { Wind } from "../src/wind.js";

afterEach(() => { newKinds.open = true; });
const heading = new Vector2(0, 1), at = (steep?: number) => seaAt(1_790_000_000, waves.Ocean, 0, heading, newSea(), steep);

it("draws the sea as before when nobody chose how steep its crests are", () => {
  const c = crestShape(50, new Vector4());
  expect([c.x, c.y, c.z, c.w].map((v) => +v.toFixed(9))).toEqual([0, 1.6, 0, 0.6]);
  for (let x = 0; x < 60; x += 1.7) expect(seaHeight(x, 3, 8, 32, at())).toBe(seaHeight(x, 3, 8, 32, at(50)));
});
it("keeps the water's level and the height of its crests, however steep", () => {
  for (const steep of [0, 20, 50, 80, 100]) {
    const c = crestShape(steep, new Vector4()), f = (s: number) => s * (c.x + s * (c.y + s * s * c.z)) - c.w;
    let sum = 0, steepest = 0;
    for (let i = 0; i < 3600; i++) { const s = 0.5 + 0.5 * Math.sin((i * Math.PI) / 1800); sum += f(s); steepest = Math.max(steepest, f(s)); }
    expect(sum / 3600).toBeCloseTo(0, 6);
    expect(steepest).toBeCloseTo(1, 6);
  }
  // Sharper crests are narrower: less of the wave stands above the middle.
  const above = (steep: number) => { const c = crestShape(steep, new Vector4()); let n = 0; for (let i = 0; i < 3600; i++) { const s = 0.5 + 0.5 * Math.sin((i * Math.PI) / 1800); if (s * (c.x + s * (c.y + s * s * c.z)) > c.w) n++; } return n; };
  expect(above(0)).toBeGreaterThan(above(50));
  expect(above(50)).toBeGreaterThan(above(100));
});
it("shows the depth fade in metres, and comes back to the same clarity", () => {
  expect(fadeDepth(65)).toBe(37);
  for (let clarity = 0; clarity <= 100; clarity++) expect(fadeDepth(clarityFor(fadeDepth(clarity)))).toBe(fadeDepth(clarity));
  for (let depth = fades.least; depth <= fades.most; depth++) expect(clarityFor(depth)).toBeGreaterThanOrEqual(0);
  expect(clarityFor(fades.most)).toBeLessThanOrEqual(100);
});
it("reads a sea with its own direction and crests, and says which Forge such a world needs", () => {
  expect(coatings({ waterFX: { heading: 225, steep: 80 } }).waterFX).toEqual({ heading: 225, steep: 80 });
  for (const bad of [{ heading: 360 }, { heading: -1 }, { heading: 0.5 }, { steep: 101 }]) expect(() => coatings({ waterFX: bad })).toThrow();
  const world = (waterFX: object) => ({ ...studio(), paint: { ...landscapeWorld(1, 64, "volcano").studio!.paint!, waterFX } });
  expect(formatNeeded(world({ surf: 60 }))).toBe(14);
  expect(formatNeeded(world({ surf: 60, steep: 50 }))).toBe(15);
  expect(formatNeeded(world({ heading: 0 }))).toBe(15);
  // The Forge we would go back to reads them too, so they are open, and a saved world keeps them.
  expect(waveSettings.open).toBe(true);
  const saved = normalize(JSON.parse(JSON.stringify(normalize({ ...landscapeWorld(1, 64, "volcano"), studio: world({ surf: 60, heading: 225, steep: 80 }) }))));
  expect([saved.format, saved.studio!.paint!.waterFX]).toEqual([15, { surf: 60, heading: 225, steep: 80 }]);
});
it("sends the waves with the wind, or where the builder wants them", () => {
  const water = new Water(new Group(), new Wind()), way = () => (water as unknown as { world: { heading: Vector2 } }).world.heading.toArray().map((v) => Math.round(v) + 0);
  water.configure({}, 90); expect(way()).toEqual([1, 0]);
  water.configure({ waterFX: { heading: 180 } }, 90); expect(way()).toEqual([0, 1]);
  water.configure({ waterFX: {} }, 270); expect(way()).toEqual([-1, 0]);
});
it("lets an ocean roll from the start, and keeps lakes, and water that was set, as they are", () => {
  for (const kind of ["volcano", "islands"] as const) expect(landscapeWorld(5, 64, kind).studio?.paint?.waterFX).toEqual(rollingSea());
  for (const kind of ["moor", "valley", "alpine", "canyon"] as const) expect(landscapeWorld(5, 64, kind).studio?.paint?.waterFX).toBeUndefined();
  const lake = { ...studio(), sea: 4100 }; oceanStarts(lake); expect(lake.paint).toBeUndefined();
  const mine = { ...lake, ocean: true, paint: { ...landscapeWorld(1, 64, "volcano").studio!.paint!, waterFX: { still: waves.Lake } } };
  oceanStarts(mine); expect(mine.paint.waterFX).toEqual({ still: waves.Lake });
  const fresh = { ...lake, ocean: true } as ReturnType<typeof studio>; oceanStarts(fresh);
  expect(normalize({ ...landscapeWorld(1, 64, "flat"), studio: fresh }).studio?.paint?.waterFX?.surf).toBe(60);
  const dry = generateLandscape(5, 64, "islands", 100, 60, { erosion: 0, rivers: false, vegetation: false, sea: null });
  expect(dry.studio?.paint?.waterFX).toBeUndefined();
  oceanEnds(mine); expect(mine.paint.waterFX).toEqual({ still: waves.Lake });
  oceanEnds(fresh); expect([fresh.ocean, fresh.paint?.waterFX]).toEqual([undefined, undefined]);
  newKinds.open = false;
  expect(landscapeWorld(5, 64, "volcano").studio?.paint?.waterFX).toBeUndefined();
});
