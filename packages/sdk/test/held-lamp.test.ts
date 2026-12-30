import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { createHeldLamps, FLASH_MS, lampsOn, litWords, nextLit } from "../src/held-lamp.js";

afterEach(() => void vi.useRealTimers());

/** A held thing with a lamp on its left and a laser on its right, each with its glowing lens at no size. */
const thing = (...names: string[]) => {
  const model = new THREE.Group();
  model.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.9)));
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
    return Array.from({ length: n }, () => litWords((lit = nextLit(lit, has)), has));
  };
  expect(round({ lamp: true, laser: true }, 5)).toEqual(["Light: on", "Laser: on", "Both: on", "Light: off", "Light: on"]);
  expect(round({ lamp: true, laser: false }, 3)).toEqual(["Light: on", "Light: off", "Light: on"]);
  expect(round({ lamp: false, laser: true }, 3)).toEqual(["Laser: on", "Laser: off", "Laser: on"]);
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

/** What somebody's lamps show, each time that changes, while `say` is called every 33 ms for `ms`. */
const watched = (lamps: ReturnType<typeof createHeldLamps>, ms: number, say: (i: number) => void) => {
  const at: number[] = [];
  let was = JSON.stringify(lamps.lit("x"));
  const look = () => {
    const is = JSON.stringify(lamps.lit("x"));
    if (is !== was) at.push(performance.now());
    was = is;
  };
  for (let i = 0; i < ms / 33; i++) {
    say(i), look();
    lamps.update(), look();
    vi.advanceTimersByTime(33);
  }
  return at;
};
const mostInASecond = (at: number[]) => Math.max(0, ...at.map((t) => at.filter((u) => u >= t && u < t + 1000).length));

it("shows somebody else's changes at most twice in any second, however fast they come, and ends as they said it last", () => {
  vi.useFakeTimers();
  const all = [{ lamp: true, laser: false }, { lamp: false, laser: false }, { lamp: true, laser: true }, { lamp: false, laser: true }];
  for (const [name, say] of [
    ["on and off", (l, i) => l.heard("x", all[i % 2]!)],
    ["round all four", (l, i) => l.heard("x", all[i % 4]!)],
    ["now and then", (l, i) => i % 7 === 0 && l.heard("x", all[(i * 5) % 4]!)],
    ["put away and taken up", (l, i) => (l.hold("x", i % 2 ? null : thing(...BOTH)), l.heard("x", all[2]!))],
    ["changed, then put away", (l, i) => (i % 5 === 0 && l.hold("x", thing(...BOTH)), l.heard("x", all[i % 3]!))],
    ["muted and not", (l, i) => (l.heard("x", all[0]!), l.quiet("x", i % 3 === 0))],
  ] as [string, (l: ReturnType<typeof createHeldLamps>, i: number) => void][]) {
    const lamps = createHeldLamps({ lights: true });
    lamps.hold("x", thing(...BOTH));
    const at = watched(lamps, 6000, (i) => say(lamps, i));
    expect([name, at.length > 2, mostInASecond(at) <= 2]).toEqual([name, true, true]);
    lamps.quiet("x", false), lamps.hold("x", thing(...BOTH)), lamps.heard("x", all[3]!);
    watched(lamps, FLASH_MS + 100, () => {});
    expect([name, lamps.lit("x"), lamps.lasers[0]!.on, lamps.lasers[0]!.model.getObjectByName("laser-lit")!.scale.x]).toEqual([name, all[3], true, 1]);
  }
});

it("shows somebody's first press at once, and each of this visitor's own", () => {
  vi.useFakeTimers();
  const lamps = createHeldLamps({ lights: true });
  lamps.hold("x", thing(...BOTH)), lamps.hold("", thing(...BOTH));
  lamps.heard("x", { lamp: true, laser: false });
  expect(lamps.lit("x").lamp).toBe(true);
  for (let i = 0; i < 9; i++) lamps.set("", { lamp: i % 2 === 0 }), expect(lamps.lit("").lamp).toBe(i % 2 === 0);
});

it("keeps somebody muted dark, lens and all, and shows them as they have it by then once they no longer are", () => {
  vi.useFakeTimers();
  const lamps = createHeldLamps({ lights: true }), model = thing(...BOTH);
  lamps.hold("x", model), lamps.heard("x", { lamp: true, laser: true });
  lamps.quiet("x", true);
  expect([lamps.lit("x"), model.getObjectByName("flashlight-lit")!.scale.x]).toEqual([{ lamp: false, laser: false }, 0]);
  vi.advanceTimersByTime(5000);
  lamps.heard("x", { lamp: false, laser: true }), lamps.update();
  expect(lamps.lit("x").laser).toBe(false);
  lamps.quiet("x", false);
  expect(lamps.lit("x")).toEqual({ lamp: false, laser: true });
});

it("offers no lamp whose lens lies away from its thing, or whose glow is larger than it", () => {
  const at = (name: string, change: (o: THREE.Object3D) => void) => { const model = thing(...BOTH); change(model.getObjectByName(name)!); return lampsOn(model).lamp; };
  const glowing = (size: number) => (o: THREE.Object3D) => void o.add(new THREE.Mesh(new THREE.BoxGeometry(size, size, size)));
  expect(at("flashlight", () => {})).toBe(true);
  // At the muzzle, 4 cm out, is still on it; 6 cm isn't.
  expect([at("flashlight", (o) => o.position.z = -0.49), at("flashlight", (o) => o.position.z = -0.51), at("flashlight", (o) => o.position.z = -30)]).toEqual([true, false, false]);
  expect([at("flashlight-lit", glowing(0.03)), at("flashlight-lit", glowing(200)), at("flashlight-lit", (o) => (glowing(0.03)(o), void (o.position.z = -9)))]).toEqual([true, false, false]);
  // Nothing without a size makes the thing larger, and a lens in one points no way.
  const wide = thing(...BOTH), far = new THREE.Mesh(new THREE.BoxGeometry()), none = thing("flashlight"), squeezed = new THREE.Group();
  far.position.z = -30, far.scale.setScalar(0), wide.add(far), wide.getObjectByName("flashlight")!.position.z = -30;
  squeezed.scale.setScalar(0), none.add(squeezed), squeezed.add(none.getObjectByName("flashlight")!);
  expect([lampsOn(wide).lamp, lampsOn(none).lamp]).toEqual([false, false]);
  // Refused, its glow is dark as well, whatever size its maker left it.
  const loud = thing(...BOTH), glow = loud.getObjectByName("flashlight-lit")!, lamps = createHeldLamps({ lights: true });
  glowing(200)(glow), glow.scale.setScalar(1);
  lamps.hold("x", loud), lamps.heard("x", { lamp: true, laser: false });
  expect([lamps.has("x"), lamps.lit("x").lamp, glow.scale.x]).toEqual([{ lamp: false, laser: true }, false, 0]);
});

it("lets a clip of the item's own neither blow its glow up nor flash it, light it while it is off, nor carry its lens away", () => {
  const lamps = createHeldLamps({ lights: true }), model = thing(...BOTH), glow = model.getObjectByName("flashlight-lit")!, lens = model.getObjectByName("flashlight")!;
  lamps.hold("x", model);
  glow.scale.setScalar(500), lamps.update();
  expect(glow.scale.x).toBe(0);
  lamps.heard("x", { lamp: true, laser: false });
  glow.scale.setScalar(500), lens.position.z = -30, lamps.update();
  expect(glow.scale.x).toBe(1);
  expect(lamps.lamps[0]!.at.length()).toBeLessThan(2);
});
