import "../place-switches.js";
import * as T from "three";
import { expect, it, vi } from "vitest";
import { original } from "../src/catalog.js";
import { highland } from "../src/geology.js";
import { slots, type PaintLayer } from "../src/environment.js";
import { groundMaterials } from "../src/terrain-library.js";
import { weathered } from "../src/weathering.js";

vi.hoisted(() => { vi.stubGlobal("__roomFittings", true); vi.stubGlobal("__questTour", true); });

function compile(m: T.Material) {
  const shader = { ...T.ShaderLib.lambert, uniforms: {} as Record<string, T.IUniform> };
  m.onBeforeCompile(shader as never, { getContext: () => ({}) } as never);
  return shader.uniforms;
}

it("keeps X10's wall finishes out of the land program's table branch", async () => {
  const { b } = await (await import("../bake-place-scene.js")).guardScene();
  const land = compile(b.terrainMaterial(false));
  expect(land.forgeLandOn.value).toBe(true);
  expect(land.forgeKinds.value.x).toBeGreaterThanOrEqual(0);
  const table = land.coatTable.value.image.data;
  for (const [i, slot] of slots.entries()) {
    if (slot === "water" || slot === "deep") continue;
    const wall = slot === "gray" || slot === "orange";
    expect(table[4 * (16 + i) + 3], slot).toBe(+wall);
    if (!wall) {
      expect([...table.slice(4*i+2, 4*i+4)], slot).toEqual([0, 0]);
      expect(land.coatReady.value[i], slot).toBe(0);
    }
  }
  expect(land.coatOn.value).toBe(false);
});

it("keeps wall, road, painted, layered and legacy normal paths independent across edits", () => {
  const grid = weathered(new T.MeshLambertMaterial(), true);
  const land = compile(grid), wall = { uniforms: {} as Record<string, T.IUniform>, vertexShader: "", fragmentShader: "" };
  grid.coating.bind(wall as never, new T.Texture(), "building");
  const gray = { bump: 55 }, paint = { ...original, geology: highland, finishes: { gray } };
  grid.paint(paint);
  expect(wall.uniforms.coatOn.value).toBe(true);
  expect(land.coatOn.value).toBe(false);
  for (const material of groundMaterials) expect(["gray", "orange"]).not.toContain(material.slot);
  for (const slot of slots.filter(k => !["gray", "orange", "water", "deep"].includes(k))) {
    grid.paint({ ...paint, finishes: { gray, [slot]: { shine: 25 } } });
    expect(land.coatOn.value, slot).toBe(true);
  }
  const layer: PaintLayer = { noise: [0,100,0,50,0,0,0], ramp: [[0,0],[100,0xffffff]], blend: "Normal", opacity: 50 };
  for (const off of [undefined, true] as const) {
    grid.paint({ ...paint, finishes: { gray, grass: { color: 0xffcc00, layers: [{ ...layer, off }] } } });
    expect(land.coatOn.value).toBe(!off);
  }
  grid.paint({ ...paint, geology: undefined });
  expect(land.coatOn.value).toBe(true); // Without geology, coatOn itself enables the normal calculation.
  grid.paint({ ...paint, finishes: {} });
  expect(wall.uniforms.coatOn.value).toBe(false);
  expect(land.coatOn.value).toBe(false);
});
