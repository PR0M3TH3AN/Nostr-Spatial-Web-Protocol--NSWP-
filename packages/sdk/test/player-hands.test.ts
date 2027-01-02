import { expect, it, vi } from "vitest";
import * as T from "three";
import { handGuide } from "../src/hand-guide.js";
import { createPlayerHands } from "../src/player-hands.js";

it("waits for a continuous glance, then fades in physical metres with label hysteresis", () => {
  const guide = handGuide();
  const near = (d: number, c = 1, dt = 0.05) => guide.step(d, c, dt, "near", false);
  expect(near(.28, 1, 1)).toBe(0);
  expect(near(.41)).toBe(0);
  expect(near(.28)).toBe(0);
  expect(near(.28)).toBe(1);
  expect(guide.labels).toBe(true);
  expect(near(.4)).toBeCloseTo(.5);
  expect(guide.labels).toBe(true);
  near(.43);
  expect(guide.labels).toBe(false);
  expect(near(.28, 0)).toBe(1);
  expect(guide.labels).toBe(false);
  expect(near(.28, 0, .03)).toBe(0);
  expect(near(.28)).toBe(0);
  expect(near(.28)).toBe(1);
  expect(near(.52)).toBe(0);
  expect(near(.3)).toBe(0);
  guide.reset();
  expect(guide.step(.4, -1, .01, "distance", false)).toBeCloseTo(.5);
  expect(guide.step(1, -1, .01, "always", false)).toBe(1);
  expect(guide.step(.2, 1, .01, "never", false)).toBe(0);
});

it("damps only visibility and snaps both ends", () => {
  const g = handGuide();
  for (let i = 0; i < 3; i++) g.step(.24, 1, .05, "distance", true);
  expect(g.step(.24, 1, .045, "distance", true)).toBeCloseTo(1 - Math.exp(-3));
  for (let i = 0; i < 7; i++) g.step(.24, 1, .05, "distance", true);
  expect(g.step(.24, 1, 0, "distance", true)).toBe(1);
  for (let i = 0; i < 10; i++) g.step(.6, 1, .05, "distance", true);
  expect(g.step(.6, 1, 0, "distance", true)).toBe(0);
});

it("draws once across eyes, allows one prop lease, and leaves disabled worlds idle", () => {
  const camera = new T.PerspectiveCamera(), rig = new T.Group();
  rig.add(camera);
  const load = vi.fn(async () => new T.Group());
  const options = { rig, camera, at: "/", enabled: false, load };
  const h = createPlayerHands(options);
  expect(() => createPlayerHands(options)).toThrow();
  const read = vi.fn(() => null);
  const release = h.bind(read);
  expect(() => h.bind(read)).toThrow();
  expect(h.guide("left", rig, .01, 0, 0)).toBe(1);
  h.present(undefined, .01, 1);
  h.present(undefined, .01, 1);
  expect(read).toHaveBeenCalledTimes(1);
  expect(load).not.toHaveBeenCalled();
  release();
  h.enabled = true;
  expect(h.actions.enabled).toBe(true);
  h.present(undefined, .01, 2);
  expect(load).not.toHaveBeenCalled();
  h.dispose();
  createPlayerHands(options).dispose();
});
