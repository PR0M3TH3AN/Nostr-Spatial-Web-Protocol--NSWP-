import * as T from "three";
import { createControls } from "nswp-sdk/three";
import { afterEach, expect, it, vi } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import { Atmosphere } from "../src/atmosphere.js";
import { noon } from "../src/environment.js";
import type { Forge } from "../src/forge.js";
import { highlands } from "../src/highlands.js";
import { sceneBenchmark } from "../src/scene-benchmark.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { Weather } from "../src/weather.js";
import { palettes } from "../src/workspace.js";

afterEach(() => vi.unstubAllGlobals());

function yard(visiting = false, path = "/") {
  const page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", page);
  vi.stubGlobal("location", new URL(path, "https://forge.test/"));
  const scene = new T.Scene(), group = new T.Group();
  const sky = new Atmosphere(scene, group, new T.DirectionalLight(), new T.HemisphereLight());
  const weather = new Weather(scene);
  const controls = createControls({ title: "Forge" });
  const xr = Object.assign(new EventTarget(), { getSession: () => null });
  const kit = { head: new T.Vector3(0, 1.6, 0), controls, editorXR: () => xr, audio: { context: null } } as unknown as WorldKit;
  const state: Studio = { ...studio(), atmosphere: { ...noon, haze: 0 },
    climate: { kind: "Snow", fog: 12, amount: 55, channel: 4, sound: 15 } };
  const recipe = { studio: state };
  const apply = () => sky.apply(state, new T.Color(), new T.Vector4());
  apply();
  let roof = false;
  const b = { state, planting:{hasGrass:false}, atmosphere: sky, weather, water: { submerged: false },
    clear: () => !roof, wind: { vector: { value: new T.Vector4() } } };
  const f = { ready: true, group, view: { active: false }, blockout: b, inXR: visiting, recipe: () => recipe } as unknown as Forge;
  sceneBenchmark(kit, f, visiting);
  const id = (key: string) => "fg-access-weather" + key;
  const rows = () => controls.view().sections.find(s => s.id === (visiting ? "travel" : "world-settings"))!
    .items.filter(r => r.id.startsWith(id("")));
  const press = async (key = "") => {
    expect(controls.run(id(key)), id(key)).toBe(true);
    await Promise.resolve();
  };
  // Same signal split and call order as the Forge frame loop.
  function frame(signal = false, overview = false) {
    const w = state.climate, active = !!w && (!w.channel || signal);
    weather.update(kit, .25, active ? w : undefined, f.blockout, overview || b.water.submerged, 0);
    sky.update(.25, controls.theme.motion, overview, b.water.submerged, weather.fog, weather.tint, active);
    const batch = scene.getObjectByName("forge-weather") as T.Mesh<T.InstancedBufferGeometry> | undefined;
    return { sky: sky.reading(), fog: weather.fog, particles: batch?.visible ? batch.geometry.instanceCount : 0 };
  }
  return { state, frame, controls, rows, press, sky, scene, f, page, xr, apply, water: b.water, shelter: () => { roof = true; } };
}

it("compares the same view on desktop and the wrist and returns to the current signal without editing the world", async () => {
  for (const visiting of [false, true]) {
    const { state, frame, controls, rows, press, sky, scene } = yard(visiting);
    const saved = structuredClone(state), normal = frame(true), dry = frame();
    expect(rows().map(r => r.id)).toEqual(["fg-access-weather"]);
    expect(controls.run("fg-access-weather-snow")).toBe(false);
    await press();
    const rain = frame();
    expect(frame(true)).toEqual(rain);
    expect(rain.particles).toBe(420);
    expect(rain.fog).toBeGreaterThan(.03);
    expect(rain.sky.sunPower).toBeLessThan(dry.sky.sunPower);
    expect(sky.weatherAir).toBe(true);
    expect(rows().find(r => r.on)?.label).toBe("Downpour");
    if (!visiting) expect(rows().every(r => palettes.Settings.test(r.id))).toBe(true);
    await press("-fog");
    expect(frame()).toMatchObject({ fog: 0, particles: 420 });
    await press("-fog");
    expect(frame()).toEqual(rain);
    await press("-mist");
    expect(frame().fog).toBeGreaterThan(.09);
    expect(frame().particles).toBe(0);
    await press("-dust");
    const dust = frame();
    expect(dust.sky.horizon[0]).toBeGreaterThan(dust.sky.horizon[2]);
    await press("-snow");
    expect(frame().particles).toBe(420);
    await press("-clear");
    expect(frame(true)).toEqual(dry);
    expect(state).toEqual(saved);
    await press("-end");
    expect(frame(true)).toEqual(normal);
    expect(scene.children.filter(o => o.name === "forge-weather")).toHaveLength(1);
    await press();
    frame(true);
    await press("-end");
    expect(frame()).toEqual(dry);
    expect(state).toEqual(saved);
  }
});

it("runs the hub action on Bellwater Pass without changing its authored haze or adding a climate", async () => {
  const { state, frame, press, rows, apply, scene } = yard(true, "/?example=highlands");
  const world = highlands();
  delete state.climate;
  Object.assign(state, world.studio);
  apply();
  const saved = JSON.stringify(state), before = frame();
  const haze = (scene.fog as T.FogExp2).density;
  expect(haze).toBeGreaterThan(0);
  expect(rows()[0].label).toBe("Compare weather & fog");
  await press();
  expect(frame().particles).toBe(420);
  expect((scene.fog as T.FogExp2).density).toBeGreaterThan(haze);
  await press("-end");
  expect(frame()).toEqual(before);
  expect((scene.fog as T.FogExp2).density).toBe(haze);
  expect(JSON.stringify(state)).toBe(saved);
  expect(state).not.toHaveProperty("climate");
});

it("clears a preview when leaving XR, hiding the page, switching skies or starting a benchmark", async () => {
  const { frame, press, sky, page, xr, state, apply, scene } = yard(true);
  delete state.climate;
  apply();
  const before = frame();
  expect(scene.getObjectByName("forge-weather")).toBeUndefined();
  for (const leave of [
    () => xr.dispatchEvent(new Event("sessionend")),
    () => {
      page.hidden = true;
      page.dispatchEvent(new Event("visibilitychange"));
      page.hidden = false;
    },
    () => sky.resetSkyPreview(),
    () => sky.holdStart().release(),
    async () => {
      const hold = sky.holdSkyTest();
      expect(hold.weather).toBe(false);
      await hold.ready;
      hold.release();
    },
    apply,
  ]) {
    await press();
    expect(frame().particles).toBe(420);
    await leave();
    expect(sky.weatherPreview).toBeUndefined();
    expect(frame()).toEqual(before);
    expect(scene.fog).toBeNull();
  }
  await press();
  state.climate = { kind: "Ash", amount: 40, channel: 0, sound: 0 };
  apply();
  expect(frame().particles).toBe(168);
});

it("respects shelter, tabletop and reduced motion, and keeps the exit reachable underwater", async () => {
  const { frame, press, controls, water, shelter, sky } = yard();
  await press();
  const rain = frame();
  expect(frame(false, true)).toMatchObject({ particles: 0, fog: rain.fog });
  controls.setTheme({ motion: false });
  expect(frame()).toMatchObject({ particles: 0, fog: rain.fog });
  controls.setTheme({ motion: true });
  expect(frame()).toEqual(rain);
  shelter();
  const inside = frame();
  expect(inside.particles).toBe(0);
  expect(inside.fog).toBeCloseTo(rain.fog * .23);
  water.submerged = true;
  expect(frame().particles).toBe(0);
  await press("-end");
  expect(sky.weatherPreview).toBeUndefined();
});

it("leaves authored visibility alone on published game pages", () => {
  expect(yard(true, "/published-game").controls.has("fg-access-weather")).toBe(false);
});

it("keeps comparisons out of airless and flat skies and waits for a usable map", async () => {
  const { controls, state, f, sky, apply, press } = yard();
  f.sceneFrame = vi.fn();
  expect(controls.run("fg-access-weather")).toBe(false);
  f.sceneFrame = undefined;
  f.benchmarkFrame = vi.fn();
  expect(controls.run("fg-access-weather")).toBe(false);
  f.benchmarkFrame = undefined;
  f.group.visible = false;
  await press();
  expect(sky.weatherPreview).toBeUndefined();
  f.group.visible = true;
  state.atmosphere!.space = true;
  apply();
  expect(controls.run("fg-access-weather")).toBe(false);
  delete state.atmosphere;
  apply();
  expect(controls.run("fg-access-weather")).toBe(false);
});
