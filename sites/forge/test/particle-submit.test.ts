import * as T from "three";
import { expect, it, vi } from "vitest";
import { Particles } from "../src/particles.js";
import { styleOf } from "../src/effect-style.js";
import { starters } from "../src/effect-starters.js";
import { Motion } from "../src/timeline.js";
import { site } from "../src/fx-data.js";

const at = new T.Vector3(0, 0, -4);
function eye(x = 0) {
  const c = new T.PerspectiveCamera(60, 1, .05, 100);
  c.position.x = x;
  c.updateMatrixWorld();
  return c;
}
const star = { ...styleOf({}, "Smoke").layers[0], look: "Star" as const, spin: 10 };

it("keeps one stable draw and only uses the extended shader when a selected sprite needs it", () => {
  const batch = new Particles();
  const small = batch.mesh.material as T.ShaderMaterial;
  const kin = batch.mesh.geometry.getAttribute("kin") as T.InstancedBufferAttribute;
  batch.expect([star]);
  const extended = batch.mesh.material as T.ShaderMaterial;
  batch.emit({}, "Fire", at, undefined, 3);
  batch.add(star, new T.Vector3(10, 0, -4));
  batch.configureView(eye());
  const tick = () => batch.tick(0, 0, 0);
  tick();
  expect(batch.count).toBe(3);
  expect(batch.mesh.material === small).toBe(true);
  expect(kin.version).toBe(0);
  expect(batch.instanceBytes).toBe(3 * 36);
  expect(batch.submittedFill).toBeCloseTo(batch.filling);
  // A custom look selected by the other eye alone needs the table in both.
  batch.configureView(new T.ArrayCamera([eye(), eye(10)]));
  tick();
  expect(batch.mesh.material === extended).toBe(true);
  expect(batch.count).toBe(4);
  expect(kin.version).toBe(1);
  expect(batch.instanceBytes).toBe(4 * 60);
  const table = extended.uniforms.styles.value.image.data;
  const first = kin.getX(0) * 16, last = kin.getX(3) * 16;
  expect(table[first]).toBe(1); // Flame
  expect(table[last]).toBe(4); // Star
  const heart = Array.from(table.slice(first + 8, first + 11));
  batch.configureView(eye());
  tick();
  expect(batch.mesh.material === small).toBe(true);
  expect(kin.version).toBe(1);
  expect(small.uniforms.flameHeart.value.toArray().map(Math.fround)).toEqual(heart);
  batch.reset();
  expect(small.uniforms.flameHeart.value.toArray()).toEqual([.5, .66, .095]);
  expect([batch.filling, batch.submittedFill, batch.instanceBytes]).toEqual([0, 0, 0]);
});

it("reports only the surviving projected area and skips rows for an oversized look", () => {
  const batch = new Particles();
  batch.emit({}, "Smoke", at);
  batch.add({ ...star, start:1200, wide:600, tall:600 }, new T.Vector3(0,0,-1));
  batch.configureView(eye());
  batch.tick(0,0,0);
  expect(batch.live).toBe(2);
  expect(batch.filling).toBeGreaterThan(1);
  expect(batch.submittedFill).toBeLessThan(.01);
  const material=batch.mesh.material as T.ShaderMaterial;
  expect(material.uniforms.styles).toBeUndefined();
  expect(material.defines?.EVERY_LOOK).toBeUndefined();
  expect((batch.mesh.geometry.getAttribute("kin") as T.InstancedBufferAttribute).version).toBe(0);
});

it("reads a gust once per tick, including after a channel or heading change", () => {
  const gust = new Motion({ ...site("Gust"), yaw:0, channel:4 }, at);
  const batch = new Particles();
  batch.add({ ...star, speed:0, gravity:0, area:0 }, at, undefined, 64);
  const enabled = vi.fn(() => true);
  batch.tick(.01, 0, 0, undefined, [gust], enabled);
  const centers = batch.mesh.geometry.getAttribute("centerFX");
  expect(enabled).toHaveBeenCalledTimes(1);
  const x = centers.getX(0);
  expect(x).toBeGreaterThan(0);
  gust.site.yaw = 90;
  batch.tick(.01, 0, 0, undefined, [gust], enabled);
  expect(centers.getX(0)).toBeCloseTo(x);
  expect(centers.getZ(0)).toBeGreaterThan(at.z);
  enabled.mockReturnValue(false);
  const z = centers.getZ(0);
  batch.tick(.01, 0, 0, undefined, [gust], enabled);
  expect(centers.getZ(0)).toBe(z);
  expect(enabled).toHaveBeenCalledTimes(3);
});

it("ships reusable material effects in existing particle recipes", () => {
  expect(starters.map(s => s.name)).toEqual(expect.arrayContaining([
    "Welding sparks", "Cooling embers", "Steam vent", "Underwater bubbles", "Drifting dust",
  ]));
});
