import * as T from "three";
import { expect, it } from "vitest";
import { Atmosphere } from "../src/atmosphere.js";
import { noon, type Climate } from "../src/environment.js";
import { resolveSky } from "../src/solar.js";
import { studio } from "../src/voxel/studio.js";

function rig() {
  const scene = new T.Scene(), model = new T.Group();
  const sun = new T.DirectionalLight(), fill = new T.HemisphereLight();
  model.add(sun, sun.target, fill);
  scene.add(model);
  const air = new Atmosphere(scene, model, sun, fill);
  const reflected = new T.Color(), specular = new T.Vector4();
  return { scene, model, sun, air, reflected, specular };
}

const day = { ...studio(), atmosphere: { ...noon }, sun: 195, fill: 115 };
const rain: Climate = { kind: "Rain", amount: 100, fog: 65, channel: 1, sound: 0 };

it("keeps the sky, scene light and local water reflection aligned across orbit, pan, zoom and Explore", () => {
  const { scene, model, sun, air, reflected, specular } = rig();
  air.apply(day, reflected, specular);
  const local = resolveSky(day).sun;
  for (const overview of [true, false]) {
    model.rotation.set(overview ? -.8 : 0, overview ? 1.4 : 0, 0);
    model.position.set(0, -3, 9);
    model.scale.setScalar(overview ? .03 : 1);
    air.update(.1, false, overview, false);
    const direction = sun.getWorldPosition(new T.Vector3()).sub(sun.target.getWorldPosition(new T.Vector3())).normalize();
    const dome = scene.getObjectByName("forge-daylight")!;
    dome.updateMatrixWorld();
    expect(local.clone().transformDirection(dome.matrixWorld).dot(direction)).toBeCloseTo(1);
    expect(new T.Vector3(specular.x, specular.y, specular.z).dot(local)).toBeCloseTo(1);
    expect(air.reading().horizon).toEqual(reflected.toArray());
  }
});

it("responds to a Director signal without replacing the water uniforms or changing the recipe", () => {
  const { air, reflected, specular } = rig();
  const recipe = { ...day, climate: rain };
  const original = JSON.stringify(recipe);
  air.apply(recipe, reflected, specular);
  const wind = new T.Vector4(0, 1, .4, 0);
  const tick = (active: boolean, motion = false) => {
    air.update(.1, motion, true, false, active ? .06 : 0, 0x7799aa, active, wind);
    return air.reading();
  };
  const clear = tick(false), storm = tick(true);
  expect(storm.clouds).toBeGreaterThan(clear.clouds);
  expect(storm.sunPower).toBeLessThan(clear.sunPower);
  expect(storm.fog).not.toEqual(clear.fog);
  expect(storm.horizon).toEqual(reflected.toArray());
  expect(air.reflection.drift.value.length()).toBe(0);
  expect(tick(false, true)).toEqual(clear);
  expect(air.reflection.drift.value.y).toBeGreaterThan(0);
  expect(air.reflection.drift.value.x).toBe(0);
  expect(JSON.stringify(recipe)).toBe(original);
});

it("scales the whole sky with exposure, keeping cool fill after sunset without a direct sun", () => {
  const dark = resolveSky({ ...day, sun: 0, fill: 0 });
  expect([dark.sunPower, dark.fillPower, dark.glare, dark.light.getHex(), dark.horizon.getHex()]).toEqual([0,0,0,0,0]);
  const night = resolveSky({ ...day, atmosphere: { ...noon, minutes: 0 } });
  expect(night.sunPower).toBe(0);
  expect(night.fill.b).toBeGreaterThan(night.fill.r);
  expect(night.fill.g * night.fillPower).toBeGreaterThan(.04);
  expect(night.fillPower).toBeLessThan(resolveSky(day).fillPower);
});

it("uses the same sky dome for a starfield, phased planet and airless light without fog or clouds", () => {
  const { scene, air, reflected, specular } = rig();
  const d = { ...noon, space:true, body:"Planet" as const, rings:true, phase:25, cycle:1 };
  const source = { ...day, climate:rain, atmosphere:d };
  air.apply(source, reflected, specular);
  const count = scene.children.length;
  air.update(15, true, true, false, .117, 0xdddddd, true);
  expect(scene.fog).toBeNull();
  expect(air.reading()).toMatchObject({ phase:.5, space:true, rings:true, clouds:0, sunPower:1.95 });
  expect(air.reading().stars).toBeGreaterThan(0);
  air.update(15, false, false, false);
  expect(air.reading().phase).toBe(.5);
  air.update(45, true, false, false);
  expect(air.reading().phase).toBe(.25);
  expect(d.phase).toBe(25);
  air.apply({ ...day, atmosphere:{ ...d, body:"None", stars:0 } }, reflected, specular);
  expect(air.reading()).toMatchObject({ rings:false, stars:0 });
  expect(scene.children).toHaveLength(count);
});
