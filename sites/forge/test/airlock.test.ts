import { it, expect } from "vitest";
import * as T from "three";
import { Overview } from "../src/overview.js";

it("keeps the full 64 m model beyond a rotated airlock, and lets a grab preempt arrival", () => {
  const origin = new T.Vector3(6, 1.6, 4), direction = new T.Vector3(-1, .25, 0);
  const model = new T.Group(), view = new Overview(model);
  view.atDoor(origin, direction, 1.55);
  expect(model.scale.toArray()).toEqual([.017, .017, .017]);
  expect(view.active).toBe(true);
  expect(view.landing).toBe(false);
  expect(model.position.z).toBeCloseTo(4);
  expect(model.localToWorld(new T.Vector3(0, 4, 0)).y).toBeCloseTo(.8);
  for (const x of [-32, 32]) for (const z of [-32, 32]) {
    const corner = model.localToWorld(new T.Vector3(x, 4, z));
    expect(origin.x - corner.x).toBeGreaterThan(1.86);
  }
  expect(direction.toArray()).toEqual([-1, .25, 0]);
  const placed = model.matrixWorld.clone();
  origin.addScalar(.3);
  view.grab(null, null);
  expect(model.matrixWorld.equals(placed)).toBe(true);
  const hand = new T.Vector3(6, 1, 4);
  view.grab(hand, null);
  view.grab(hand.add(new T.Vector3(1, 0, 0)), null);
  expect(model.position.x).toBeCloseTo(6 - 2.58 + 1);
  view.settle(origin, 1, false);
  expect(model.position.x).toBeCloseTo(6 - 2.58 + 1);
  view.exit(4);
  expect(model.scale.x).toBe(1);
});

it("brings the table within reach once, without changing scale or following the headset", () => {
  const head = new T.Vector3(6, 1.6, 4);
  const model = new T.Group(), view = new Overview(model);
  for (const motion of [true,false]) {
    view.atDoor(head, new T.Vector3(-1,0,0), head.y);
    const rotation = model.quaternion.clone();
    for (let i=0; i<72; i++) view.settle(head, 1/72, motion);
    expect(model.position.x).toBeCloseTo(6 - .86);
    expect(model.localToWorld(new T.Vector3(0,4,0)).y).toBeCloseTo(1.05);
    view.settle(new T.Vector3(1,1,1), .1, motion);
    expect(model.position.x).toBeCloseTo(6 - .86);
    view.reach(head, 1, .04);
    expect(model.position.x).toBeGreaterThan(6 - .86);
    for (let i=0;i<100;i++) view.reach(head, 1, .05);
    expect(model.position.x).toBeCloseTo(6 - .32);
    view.reach(head, -1, .04);
    expect(model.position.x).toBeLessThan(6 - .32);
    expect(model.scale.x).toBe(.017);
    expect(model.quaternion.equals(rotation)).toBe(true);
    expect(head.toArray()).toEqual([6,1.6,4]);
  }
});
