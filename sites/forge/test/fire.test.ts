import * as T from "three";
import { it, expect } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { layout, studio } from "../src/voxel/studio.js";
import { trace } from "../src/voxel/sketch.js";
import { bakeStroke, connected } from "../src/spread.js";
import { PlacedModels } from "../src/studio-instances.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { FireSurfaces } from "../src/fire-surfaces.js";
import { site, sites, readEffects } from "../src/fx-data.js";
import { Expedition } from "../src/dive.js";
import { Workshop } from "../src/fx.js";
import { Stickers } from "../src/decals.js";
import type { WorldKit } from "../../shared/world.js";

const paint = { ...site("Paint"), w: 900, y: 4030, growth: 0, path: [[4000, 0, 0]] };
const all = () => true;
const build = () => {
  const group = new T.Group();
  const b = new Blockout(new T.Scene(), group, groundMaterial());
  b.soil = () => 4000;
  return { b, group };
};
it("bakes sloped terrain, stops on a submerged strip and masks without resampling", () => {
  const { b } = build();
  let samples = 0;
  b.bed = (x, z) => {
    samples++;
    return 4000 + 0.12 * x + 0.06 * z;
  };
  b.water.waterLevel = (x) => (x > 3050 ? 5000 : -Infinity);
  const cells = bakeStroke(paint, new FireSurfaces(b));
  const total = samples;
  const wet = connected(cells, all);
  expect(wet.at(-1)!.point.x).toBeGreaterThan(2.5);
  for (const { point: p } of wet) {
    expect(p.y).toBeCloseTo(4.03 + 0.12 * p.x + 0.06 * p.z);
    expect(p.x).toBeLessThanOrEqual(3.05);
  }
  expect(connected(cells, (p) => p.x < 1).length).toBeLessThan(wet.length);
  expect(samples).toBe(total);
  expect(connected(cells, all).length).toBe(wet.length);
});
it("does not jump across a thin traced wall or a ledge, but accepts a free-space stroke", () => {
  const { b } = build();
  const wall = trace(
    "wall",
    [
      [1980, -1400],
      [2010, 0],
      [1980, 1400],
    ],
    4000,
    3000,
    100,
    "orange",
    1600,
  );
  b.apply(layout({ ...studio(), blocks: [wall] }));
  const crossed = (c: ReturnType<typeof bakeStroke>) => connected(c, all).some((p) => p.point.x > 2.4);
  expect(crossed(bakeStroke(paint, new FireSurfaces(b)))).toBe(false);
  expect(crossed(bakeStroke(paint))).toBe(true);
  b.apply(layout({ ...studio(), blocks: [] }));
  b.soil = (x) => (x > 1700 ? 1200 : 4000);
  expect(crossed(bakeStroke(paint, new FireSurfaces(b)))).toBe(false);
});
it("follows the triangles of a concave floor and refuses the void in its notch", () => {
  const { b } = build();
  b.soil = () => 0;
  const floor = trace(
    "floor",
    [
      [0, 0],
      [8000, 0],
      [8000, 3000],
      [4000, 3000],
      [4000, 6000],
      [0, 6000],
    ],
    4000,
    3000,
    200,
    "orange",
    1600,
  );
  b.apply(layout({ ...studio(), blocks: [floor] }));
  const cells = connected(bakeStroke({ ...paint, x: 1500, y: 4230, z: 4000 }, new FireSurfaces(b)), all);
  expect(cells.length).toBeGreaterThan(20);
  for (const { point: p } of cells) {
    expect(p.x).toBeLessThanOrEqual(4);
    expect(p.y).toBeCloseTo(4.23);
  }
});
it("bounds and preserves kit damage and surface settings", () => {
  const stamp = sites([{ ...paint, damage: 12, follow: 0 }])![0];
  expect(readEffects({ stamp }).stamp).toMatchObject({ ...stamp, y: 0 });
  for (const change of [{ follow: 2 }, { damage: -1 }, { damage: 101 }, { damage: 1.5 }])
    expect(() => sites([{ ...stamp, ...change }])).toThrow();
  const actor = new Expedition();
  actor.advance(2, false, false, 12);
  expect(actor.health).toBe(76);
  actor.advance(2, false, false);
  expect(actor.health).toBe(86);
});
it("uses a single visible light for several fires and only the strongest touching hazard", () => {
  const { b, group } = build();
  group.position.y = -4;
  const stickers = new Stickers(group);
  stickers.deposit = () => {}; // The Pump House browser trial exercises the canvas atlas.
  const fx = new Workshop(group, b, stickers, { context: { state: "suspended" } } as unknown as WorldKit["audio"]);
  b.apply(
    layout({
      ...studio(),
      effects: sites([0, 200, 4500].map((x, i) => ({ ...paint, x, damage: 10 * (i + 1), path: [] }))),
    }),
  );
  fx.apply(true);
  const tick = (x: number) => {
    for (let i = 0; i < 15; i++) fx.tick(1 / 60, null, new T.Vector3(x, 5.65, 0), false, true, () => false);
  };
  tick(0);
  expect(fx.lightSource).toBe(0);
  expect(fx.heatRate).toBe(20);
  tick(4.5);
  expect(fx.heatRate).toBe(30);
  expect(fx.lightSource).toBe(2);
  tick(2.4);
  expect(fx.heatRate).toBe(0);
  expect(fx.root.children.filter((m) => m instanceof T.PointLight)).toHaveLength(1);
  expect(fx.batch.count).toBeLessThanOrEqual(256);
});

it("uses the pinned Studio mesh even when the renderer has hidden all copies", () => {
  const { b, group } = build(),
    models = new PlacedModels(group);
  models.apply(putModel(undefined, lantern(), { x: 1500, y: 4000, z: 500, yaw: 45, scale: 100 }), () => 4);
  group.visible = false;
  const surface = new FireSurfaces(b, models);
  const onTop = new T.Vector3(1.52, 4.35, 0.52);
  expect(surface.project(onTop)).toBe(true);
  expect(onTop.y).toBeGreaterThan(4.29);
  expect(surface.blocked(new T.Vector3(-5, 4.05, 0.5), new T.Vector3(7, 4.05, 0.5))).toBe(true);
  expect(surface.blocked(new T.Vector3(7, 5, 0.5), new T.Vector3(-5, 5, 0.5))).toBe(false);
});

it("transfers heat from a burning crate only after ignition, within reach and through open space", () => {
  const { b, group } = build();
  const fx = new Workshop(group, b, new Stickers(group), {
    context: { state: "suspended" },
  } as unknown as WorldKit["audio"]);
  const crate = { ...site("Crate"), x: 1700, y: 4360, z: 0, w: 700, d: 700, h: 700 };
  const wall = trace(
    "wall",
    [
      [1980, -1400],
      [2010, 0],
      [1980, 1400],
    ],
    4000,
    3000,
    100,
    "orange",
    1600,
  );
  b.apply(layout({ ...studio(), blocks: [wall], effects: sites([crate, paint]) }));
  fx.apply(true);
  const m = fx.fixtures.get(0)!;
  const near = new T.Vector3(1, 4.36, 0);
  Object.assign(m.userData, { burning: true, burnAge: 0.1 });
  expect(fx.heatAt(near, 0.35)).toBe(false);
  m.userData.burnAge = 1;
  expect(fx.heatAt(near, 0.35)).toBe(true);
  expect(fx.heatAt(near, 0.35, m)).toBe(false);
  expect(fx.heatAt(new T.Vector3(2.4, 4.36, 0), 0.35)).toBe(false);
  expect(fx.heatAt(new T.Vector3(0.1, 4.36, 0), 0.35)).toBe(false);
  m.visible = false;
  expect(fx.heatAt(near, 0.35)).toBe(false);
});
