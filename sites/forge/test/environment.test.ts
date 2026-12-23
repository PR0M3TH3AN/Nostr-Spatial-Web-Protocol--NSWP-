import { expect, it } from "vitest";
import * as T from "three";
import { collections, paint, encodeKit, decodeKit, original, type Paint } from "../src/catalog.js";
import { noon, waves, slots, banks } from "../src/environment.js";
import { daylight, Atmosphere } from "../src/atmosphere.js";
import { baseColor, stamp } from "../src/appearance-tools.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { studio, layout } from "../src/voxel/studio.js";
import { normalize, stateRoot, recipeText } from "../src/voxel/recipe.js";
import { Landscape } from "../src/landscape.js";
import { waterGeometry } from "../src/water.js";
import { transport } from "../src/voxel/transport.js";

const full: Paint = {
  ...original,
  water: "Marsh",
  tile: "0123456789abcdef".repeat(16),
  waterFX: { still: waves.Ocean, current: waves.Stream, shore: "ice", bed: "clay" },
  finishes: Object.fromEntries(
    slots.map((k) => [
      k,
      { color: 0x55aa33, rough: 42, shine: 23, reflect: 10, bump: 34, mix: 45, pattern: "image", scale: 155 },
    ]),
  ),
};
const sky = { ...noon, shadows: true, minutes: 378, stretch: 42, pattern: 57 };
it("round-trips the complete texture and daylight kit with room for the co-op envelope", async () => {
  const before = studio(),
    after = layout({ ...before, paint: full, atmosphere: sky });
  const edit = difference(before, after);
  expect(JSON.stringify(edit).length).toBeLessThan(3200);
  const a = normalize({ seed: 5, studio: before }),
    b = applyEdit(a, JSON.parse(JSON.stringify(edit)));
  expect(b.studio).toEqual(after);
  expect(await stateRoot(b)).toBe(await stateRoot(JSON.parse(recipeText(b))));
  expect(applyEdit(b, difference(after, before)).studio).toEqual(before);
  const kit = { ...collections[5], paint: full, atmosphere: sky };
  const code = await encodeKit(kit);
  expect(code.length).toBeLessThan(3072);
  expect(await decodeKit(code)).toEqual(kit);
  expect(baseColor(full, "grass")).toBe(0x55aa33);
  expect(banks("Marsh").bed).not.toBe(banks("Glacier").bed);
  expect(paint(original)).toEqual(original);
  expect(layout(before)).toEqual(before);
});
it("refuses malformed texture, shader, wave and sky data at import", async () => {
  for (const extra of [
    { tile: "f".repeat(255) },
    { tile: "z".repeat(256) },
    { finishes: { grass: { pattern: "image" } } },
    { finishes: { soil: { url: "local" } } },
    { finishes: { rock: { bump: 101 } } },
    { finishes: { deep: { color: -1 } } },
    { waterFX: { current: waves.Ocean } },
    { waterFX: { still: { ...waves.Lake, size: 0 } } },
    { waterFX: { shore: "anything" } },
  ])
    expect(() => paint({ ...original, ...extra } as Paint)).toThrow();
  for (const extra of [{ stretch: 101 }, { pattern: -1 }, { minutes: 1440 }, { clouds: -1 }, { scale: 0 }, { shadows: 3 }, { haze: Infinity }, { speed: 3.2 }])
    expect(() => layout({ ...studio(), atmosphere: { ...sky, ...extra } as typeof sky })).toThrow();
  await expect(stamp(new Blob(["<svg/>"], { type: "image/svg+xml" }))).rejects.toThrow();
  await expect(stamp(new Blob(["x".repeat(34)], { type: "image/png" }))).rejects.toThrow();
});
it("shares ocean vertices and leaves the authored level unchanged", () => {
  const p = new Landscape();
  p.compile({ ...studio(), sea: 4100 }, [], () => true);
  const g = waterGeometry(p, true);
  expect(g.index!.count / 3).toBe(8192);
  expect(g.getAttribute("position").count).toBe(4225);
  expect(g.getAttribute("channel").count).toBe(4225);
  expect(p.level(0, 0)).toBe(4100);
  expect(waterGeometry(p).index!.count / 3).toBeLessThanOrEqual(512);
  p.compile(
    {
      ...studio(),
      sea: 3800,
      marks: [
        {
          kind: "river",
          radius: 1500,
          points: [
            [0, 0, 7000],
            [0, 1000, 3850],
            [0, 5000, 3500],
          ],
        },
      ],
    },
    [],
    () => true,
  );
  const g2 = waterGeometry(p, true);
  expect(g2.getAttribute("channel").count).toBe(g2.getAttribute("position").count);
  expect(g2.getAttribute("channel").array.some((v) => v === 1)).toBe(true);
  expect(g2.getAttribute("channel").array.some((v) => v === 0)).toBe(true);
  expect(g2.getAttribute("position").array.every(Number.isFinite)).toBe(true);
});
it("follows a solar arc with warm dawn and dusk, and caches one shadow until a change", () => {
  const rising = daylight(360, 0),
    setting = daylight(1080, 0);
  expect(rising.sun.dot(setting.sun)).toBeCloseTo(-1);
  expect(rising.horizon.r).toBeGreaterThan(rising.horizon.b);
  expect(daylight(0, 0).lit).toBe(0);
  expect(daylight(720, 0).sun.y).toBeGreaterThan(0.9);
  const scene = new T.Scene(),
    model = new T.Group(),
    sun = new T.DirectionalLight();
  const air = new Atmosphere(scene, model, sun, new T.HemisphereLight());
  air.computer = true;
  const renderer = { shadowMap: { enabled: false } } as T.WebGLRenderer;
  const apply = (minutes = 800) => air.apply({ ...studio(), atmosphere: { ...sky, minutes } }, new T.Color(), new T.Vector4());
  apply();
  air.before(renderer, true);
  expect(renderer.shadowMap.enabled).toBe(false);
  air.update(0.1, true, false, false);
  expect(scene.fog).toBeInstanceOf(T.FogExp2);
  air.before(renderer, false);
  expect(sun.shadow.autoUpdate).toBe(false);
  expect(sun.shadow.needsUpdate).toBe(true);
  sun.shadow.needsUpdate = false;
  sun.shadow.map = new T.WebGLRenderTarget(1, 1);
  model.position.y = -4;
  air.before(renderer, false);
  expect(sun.shadow.matrix.elements[13]).toBe(4);
  apply();
  air.before(renderer, false);
  expect(sun.shadow.needsUpdate).toBe(false);
  apply(860);
  expect(sun.shadow.needsUpdate).toBe(true);
  apply(0);
  air.before(renderer, false);
  expect(renderer.shadowMap.enabled).toBe(false);
  air.update(0.1, false, true, false);
  expect(scene.fog).toBeInstanceOf(T.FogExp2);
  expect(scene.getObjectByName("forge-daylight")?.visible).toBe(true);
  air.update(.1,false,true,true);
  expect(scene.getObjectByName("forge-daylight")?.visible).toBe(false);
});
it("collects upstream runoff without enlarging the signed displacement grid", () => {
  const r = normalize({ seed: 9 });
  const s = {
    id: 1,
    op: "erode" as const,
    pointsMm: [[0, 4000, 0]],
    radiusMm: 4000,
    strength: 2,
    profile: { height: 800, scale: 1500, core: 40, curve: "round" as const, noise: 55 },
  };
  const local = transport(r, { ...s, pattern: "hydraulic" });
  const regional = transport(r, { ...s, pattern: "watershed" });
  expect(regional).toHaveLength(local.length);
  expect(regional).not.toEqual(local);
  expect(regional.reduce((a, v) => a + v, 0)).toBe(0);
});
