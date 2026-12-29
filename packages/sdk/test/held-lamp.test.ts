import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { createHeldLamps, lampsOn, litWords, nextLit } from "../src/held-lamp.js";

/** A held thing with a lamp on its left and a laser on its right, each with its glowing lens at no size. */
const thing = (...names: string[]) => {
  const model = new THREE.Group();
  for (const name of names) {
    const part = new THREE.Group();
    part.name = name;
    part.position.set(name.startsWith("laser") ? 0.03 : -0.03, 0.2, -0.4);
    if (name.endsWith("-lit")) part.scale.setScalar(0);
    model.add(part);
  }
  return model;
};
const BOTH = ["flashlight", "flashlight-lit", "laser", "laser-lit"];
const near = (v: THREE.Vector3, to: number[]) => v.toArray().forEach((x, i) => expect(x).toBeCloseTo(to[i]!, 6));

it("knows a lamp and a laser by the names of the model's own parts", () => {
  expect([lampsOn(thing(...BOTH)), lampsOn(thing("flashlight")), lampsOn(thing("barrel")), lampsOn(null)]).toEqual([
    { lamp: true, laser: true },
    { lamp: true, laser: false },
    { lamp: false, laser: false },
    { lamp: false, laser: false },
  ]);
});

it("says where each is and which way it points, wherever the hand that holds it is", () => {
  const lamps = createHeldLamps({ lights: true });
  const hand = new THREE.Group();
  const model = thing(...BOTH);
  hand.add(model);
  lamps.hold("", model);
  hand.position.set(5, 1, 2);
  hand.rotation.y = Math.PI / 2; // front, −z, toward −x
  lamps.update();
  near(lamps.lamps[0]!.at, [4.6, 1.2, 2.03]);
  near(lamps.lamps[0]!.way, [-1, 0, 0]);
  near(lamps.lasers[0]!.at, [4.6, 1.2, 1.97]);
});

it("begins off, glows while it is on, and is dark again once put away", () => {
  const lamps = createHeldLamps({ lights: true });
  const model = thing(...BOTH);
  const glow = model.getObjectByName("flashlight-lit")!;
  const seen = vi.fn();
  lamps.onChange(seen);
  lamps.hold("", model);
  expect([lamps.lit(""), glow.scale.x]).toEqual([{ lamp: false, laser: false }, 0]);
  lamps.set("", { lamp: true });
  lamps.set("", { lamp: true });
  expect([lamps.lit(""), glow.scale.x, seen.mock.calls.length]).toEqual([{ lamp: true, laser: false }, 1, 2]);
  lamps.hold("", null);
  expect([lamps.lamps.length, lamps.lasers.length, glow.scale.x, seen.mock.calls.length]).toEqual([0, 0, 0, 3]);
});

it("turns on nothing a thing hasn't got", () => {
  const lamps = createHeldLamps({ lights: true });
  lamps.hold("", thing("flashlight", "flashlight-lit"));
  lamps.set("", { lamp: true, laser: true });
  lamps.set("nobody", { lamp: true });
  expect([lamps.has(""), lamps.lit(""), lamps.lasers.length]).toEqual([{ lamp: true, laser: false }, { lamp: true, laser: false }, 0]);
});

it("keeps this visitor's own first, and the same list and vectors from picture to picture", () => {
  const lamps = createHeldLamps({ lights: true });
  const list = lamps.lamps;
  lamps.hold("someone", thing(...BOTH));
  lamps.hold("", thing(...BOTH));
  const [own, other] = list;
  expect([own!.own, own!.who, other!.own, other!.who]).toEqual([true, "", false, "someone"]);
  const { at, way } = own!;
  lamps.update();
  expect(lamps.lamps === list && own!.at === at && own!.way === way).toBe(true);
});

it("goes round light, laser, both and off, leaving out what a thing hasn't got", () => {
  const round = (has: { lamp: boolean; laser: boolean }, n: number) => {
    let lit = { lamp: false, laser: false };
    return Array.from({ length: n }, () => litWords((lit = nextLit(lit, has))));
  };
  expect(round({ lamp: true, laser: true }, 5)).toEqual(["Light", "Laser", "Both", "Off", "Light"]);
  expect(round({ lamp: true, laser: false }, 3)).toEqual(["Light", "Off", "Light"]);
  expect(round({ lamp: false, laser: true }, 3)).toEqual(["Laser", "Off", "Laser"]);
  expect(round({ lamp: false, laser: false }, 2)).toEqual(["Off", "Off"]);
});

it("has no lamp where nobody makes its light: only the laser is offered, turned on and gone round", () => {
  const lamps = createHeldLamps();
  const model = thing(...BOTH);
  lamps.hold("", model);
  lamps.hold("someone", thing(...BOTH));
  lamps.set("", { lamp: true });
  lamps.set("someone", { lamp: true, laser: true });
  expect([lamps.has(""), lamps.lit(""), lamps.lit("someone"), lamps.lamps.length]).toEqual([{ lamp: false, laser: true }, { lamp: false, laser: false }, { lamp: false, laser: true }, 0]);
  expect(model.getObjectByName("flashlight-lit")!.scale.x).toBe(0);
  const round = [1, 2, 3].map(() => (lamps.set("", nextLit(lamps.lit(""), lamps.has(""))), lamps.lit("")));
  expect(round.map((l) => [l.lamp, l.laser])).toEqual([[false, true], [false, false], [false, true]]);
});
