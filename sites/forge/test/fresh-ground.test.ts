import { BoxGeometry, Mesh } from "three";
import { expect, it } from "vitest";
import { bends, brightness, fadesMs, FreshGround, standsMs, thinned } from "../src/fresh-ground.js";

/** A patch of ground eight metres wide, with its middle at x. */
const patch = (x: number) => {
  const m = new Mesh(new BoxGeometry(8, 1, 8).translate(x, 0, 0));
  m.geometry.computeBoundingBox();
  return m;
};
const line = { pointsMm: [[-2000, 0, 0], [2000, 0, 0]], radiusMm: 1000 };
const lit = (f: FreshGround) => f.root.children.map((m) => (m as Mesh).geometry);

it("lights the ground under the line, and no other", () => {
  const f = new FreshGround(), under = patch(0), beside = patch(20), meshes = new Map([["a", under], ["b", beside]]);
  f.update(0, new Map(), meshes);
  expect(lit(f)).toEqual([]);
  f.landed(line);
  f.update(0, new Map(), meshes);
  expect(lit(f)).toEqual([under.geometry]);
});

it("lights the ground that stands there now: first the drawn one, then the finished one", () => {
  const f = new FreshGround(), before = patch(0), drawing = patch(0), after = patch(0);
  f.landed(line);
  f.update(0, new Map([["a", drawing]]), new Map([["a", before]]));
  expect(lit(f)).toEqual([drawing.geometry]);
  f.update(16, new Map(), new Map([["a", after]]));
  expect(lit(f)).toEqual([after.geometry]);
  // A patch dug away altogether.
  f.update(32, new Map([["a", null]]), new Map([["a", after]]));
  expect(lit(f)).toEqual([]);
});

it("stands while they draw, goes out three seconds after letting go, and a new line lights up again", () => {
  expect([brightness(undefined, 1e9), brightness(1000, 1000 + standsMs), brightness(1000, 1000 + standsMs + fadesMs / 2), brightness(1000, 1000 + standsMs + fadesMs)]).toEqual([1, 1, 0.5, 0]);
  const f = new FreshGround(), meshes = new Map([["a", patch(0)]]);
  f.landed(line);
  f.release(1000);
  f.update(3500, new Map(), meshes);
  expect(lit(f)).toHaveLength(1);
  f.update(4000, new Map(), meshes);
  expect(lit(f)).toEqual([]);
  f.landed(line);
  f.update(9000, new Map(), meshes);
  expect(lit(f)).toHaveLength(1);
});

it("follows a long line with a set number of bends, from end to end", () => {
  const many = Array.from({ length: 500 }, (_, i) => i), few = thinned(many);
  expect([few.length, few[0], few.at(-1)]).toEqual([bends, 0, 499]);
  expect(thinned([1, 2])).toEqual([1, 2]);
});
