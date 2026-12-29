import { expect, it } from "vitest";
import { chrPlace } from "../src/character-place.js";
import * as T from "three";
import { chrNames, chrExample } from "../src/character-examples.js";
import { ChrActor, ChrMeasures, chrGround, chrFloor, chrStep } from "../src/character-course.js";
import { ChrBatch } from "../src/character-draw.js";
import { ChrCast } from "../src/character-cast.js";
import { chrEye, chrMoment } from "../src/character-preview.js";

it.each(chrNames)("keeps each %s sole on its support across the course in both directions", (name) => {
  const a = new ChrActor(chrExample(name)),
    p = a.pose,
    m = new ChrMeasures(p);
  const batch = new ChrBatch([a]),
    b = batch.bindings[0],
    v = new T.Vector3(),
    world = new T.Matrix4();
  let sink = 0,
    float = 0,
    swingSink = 0,
    plants = 0;
  const soles = p.rig.legs.map((l) => b.parts.find((q) => q.bone === l.first + 2)!);
  const frames = Math.ceil((((1.23 + 11.8 - 1.3) * 2) / a.speed + 5) * 72);
  for (let k = 0; k < frames; k++) {
    a.route(k * chrStep, chrEye, name === "villager");
    p.step(a.root, chrStep, chrGround, a.input);
    m.sample(p, a.input.reach);
    b.solve();
    for (let i = 0; i < soles.length; i++) {
      const q = soles[i],
        pos = q.near.geometry.attributes.position,
        f = p.walk.feet[i];
      world.multiplyMatrices(b.matrices[q.bone], q.local);
      let closest = Infinity;
      for (let n = 0; n < pos.count; n++) {
        v.fromBufferAttribute(pos, n).applyMatrix4(world);
        closest = Math.min(closest, v.y - chrFloor(v.z));
      }
      if (f.planted) {
        plants++;
        sink = Math.max(sink, -closest);
        float = Math.max(float, closest);
      } else swingSink = Math.max(swingSink, -closest);
    }
  }
  batch.dispose();
  console.log(name, {
    plants,
    slipMm: m.slipMm,
    sinkMm: sink * 1000,
    floatMm: float * 1000,
    swingSinkMm: swingSink * 1000,
    reachMm: m.reachMm,
  });
  if (name === "spirit") {
    expect(plants).toBe(0);
    expect(p.pelvis.y).toBeGreaterThan(a.root.y + 0.3);
  } else {
    expect(plants).toBeGreaterThan(frames / 2);
    expect(m.supportFraction).toBeGreaterThan(0.75);
  }
  expect(m.slipMm).toBeLessThan(0.01);
  expect(m.heightMm).toBeLessThan(0.01);
  expect(Math.max(sink, float, swingSink)).toBeLessThan(0.001);
  if (name === "villager") expect(m.reachMm).toBeCloseTo(0);
});
it("budgets one cast, sharing geometry across counts and distances", () => {
  const cast = new ChrCast(24);
  for (let i = 0; i < 100; i++) cast.frame(chrEye);
  expect(cast.tiers.filter((t) => t === 0).length).toBeLessThanOrEqual(4);
  expect(cast.tiers.filter((t) => t === 1).length).toBeLessThanOrEqual(8);
  expect(cast.batch.draws).toBeLessThanOrEqual(16);
  expect(cast.batch.triangles).toBeGreaterThan(0);
  for (let i = 0; i < 20; i++) cast.frame({ x: 0, y: 1.6, z: 100 });
  expect(cast.tiers.every((t) => t === 3)).toBe(true);
  cast.dispose();
});

it.each(chrNames)("samples four distinct %s phases on the flat, slope and stairs", (name) => {
  const a = new ChrActor(chrExample(name)),
    batch = new ChrBatch([a]);
  for (const center of [-10.6, -7.5, -1.35]) {
    for (const moment of [0, 0.25, 0.5, 0.75]) {
      const frame = chrMoment(a, moment, center, batch);
      expect(Math.abs(frame.phase - moment), name + " at " + center + " and " + moment).toBeLessThan(0.05);
      expect(Math.abs(a.root.z - center)).toBeLessThan(1);
    }
  }
  batch.dispose();
});

it("draws the same ground the walker sampled, including the six tread heights", () => {
  const place = chrPlace();
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  place.group.updateMatrixWorld(true);
  for (let i = 0; i < 300; i++) {
    const z = -12.975 + i * 0.05;
    ray.ray.origin.set(1, 3, z);
    const hit = ray.intersectObject(place.group)[0];
    expect(hit.point.y).toBeCloseTo(chrFloor(z), 5);
  }
  place.dispose();
});
