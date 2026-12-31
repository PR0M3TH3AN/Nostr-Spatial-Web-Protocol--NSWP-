import { expect, it, vi } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { x10Try } from "../src/address.js";
import { questPace, reducedTerrain } from "../src/quest-budget.js";
import { groundLayers, maxGroundLayers } from "../src/terrain-layers.js";
import { weathered } from "../src/weathering.js";

// Promote the profile as a Forge default in this test only. No example world,
// tour flags, URL parameters, preset palette or special material names.
vi.mock("../src/render-defaults.js", async load => {
  const { renderDefaults } = await load<typeof import("../src/render-defaults.js")>();
  return { renderDefaults: { ...renderDefaults, questPace: "72" } };
});

it("specializes every editor layer count through the shared renderer profile outside X10", () => {
  expect(x10Try).toBe(false);
  expect(questPace).toBe("72");
  expect(reducedTerrain).toBe(true);
  const m = weathered(new T.MeshLambertMaterial());
  const source = () => {
    const shader = { ...T.ShaderLib.lambert, uniforms: {} };
    m.onBeforeCompile(shader as never, {getContext: () => ({})} as never);
    return shader.fragmentShader;
  };
  m.paint(original);
  const legacy = source();
  expect(legacy).toContain("if(forgeLandOn)");
  const variants = new Set<string>();
  for (let n = 1; n <= maxGroundLayers; n++) {
    const layers = groundLayers(Array.from({length:n}, (_, i) => i === 0
      ? {material:"humus"}
      : {material:"slate", slope:[5*i,90], coverage:75}));
    m.land({...original, layers});
    const key = m.customProgramCacheKey(), version = m.version, stack = source();
    variants.add(key);
    expect(stack).toContain(`const int layers=${n};`);
    expect(stack).not.toContain("if(forgeLandOn)");
    expect(stack).toContain("int area=landSet;");
    // Changing the finish or color at fixed count only updates data.
    m.land({...original, layers:groundLayers(layers.map(l => ({...l, material:"talus", color:0x445566})))});
    expect(m.version).toBe(version);
    expect(m.customProgramCacheKey()).toBe(key);
    expect(source()).toBe(stack);
  }
  expect(variants.size).toBe(maxGroundLayers);
  m.land(original);
  expect(source()).toBe(legacy);
  m.dispose();
});
