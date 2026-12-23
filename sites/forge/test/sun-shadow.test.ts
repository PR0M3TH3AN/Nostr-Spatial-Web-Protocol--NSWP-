import { expect, it } from "vitest";
import * as T from "three";
import { Atmosphere } from "../src/atmosphere.js";
import { noon } from "../src/environment.js";
import { studio } from "../src/voxel/studio.js";

it("takes the sun's shadow along with the visitor in steps, and never turns the sun", () => {
  const sun = new T.DirectionalLight(), a = new Atmosphere(new T.Scene(), new T.Group(), sun, new T.HemisphereLight());
  a.apply({ ...studio(), atmosphere: { ...noon, minutes: 900, shadows: true } }, new T.Color(), new T.Vector4());
  const way = () => sun.position.clone().sub(sun.target.position), first = way();
  const drawn = () => { const now = sun.shadow.needsUpdate; sun.shadow.needsUpdate = false; return now; };
  drawn();
  // A small world is covered whole from its middle.
  a.follow(new T.Vector3(30, 5, -30), 32); expect(sun.target.position.toArray()).toEqual([0, 0, 0]); expect(drawn()).toBe(false);
  // A wide one is not: the shadow stands around the visitor, and is drawn again only after a walk.
  a.follow(new T.Vector3(127.3, 6.2, -100.4), 320); expect(sun.target.position.toArray()).toEqual([127, 6, -100]); expect(drawn()).toBe(true);
  a.follow(new T.Vector3(135, 6, -100), 320); expect(sun.target.position.x).toBe(127); expect(drawn()).toBe(false);
  a.follow(new T.Vector3(140, 6, -100), 320); expect(sun.target.position.x).toBe(140); expect(drawn()).toBe(true);
  expect(way().distanceTo(first)).toBeLessThan(1e-9);
  // Another hour turns the sun around the same place.
  a.apply({ ...studio(), atmosphere: { ...noon, minutes: 700, shadows: true } }, new T.Color(), new T.Vector4());
  expect(sun.target.position.x).toBe(140); expect(way().length()).toBeCloseTo(90); expect(way().distanceTo(first)).toBeGreaterThan(5); expect(drawn()).toBe(true);
  // Back in a small world.
  a.follow(new T.Vector3(3, 2, 3), 32); expect(sun.target.position.length()).toBe(0); expect(drawn()).toBe(true);
});
