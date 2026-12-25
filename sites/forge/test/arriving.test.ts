import { expect, test } from "vitest";
import { facing, lastBuilt, places, standAt, walkWords, WALK_WORDS_MS, type Step } from "../src/arriving.js";
import type { Stroke } from "../src/voxel/recipe.js";
import { studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (x: number, z: number): Block => ({ type: "room", x, y: 0, z, w: 4000, d: 4000, h: 3000, thickness: 200, finish: "Stone" }) as Block;
const lamp = (x: number, z: number) => ({ x, y: 1000, z, power: 1, range: 4000, color: 1 });
const stroke = (id: number, x: number, z: number, radiusMm = 1000) => ({ id, op: "add", radiusMm, pointsMm: [[0, 0, 0], [x, 0, z]] }) as Stroke;
const layout = (o: Partial<Studio>): Studio => ({ ...studio(), ...o });
const near = (a: { x: number; z: number } | undefined, x: number, z: number) => {
  expect(a?.x).toBeCloseTo(x, 3); expect(a?.z).toBeCloseTo(z, 3);
};

test("what was built last: a room, then a stroke, then a lamp", () => {
  const one = layout({ blocks: [room(2000, 2000)] }), two = layout({ blocks: [room(2000, 2000)], lights: [lamp(-9000, 0)] });
  const steps: Step[] = [{ at: 5, after: one }];
  const edits = [1, 2, 3, 4, 5].map((id) => stroke(id, 0, 0));
  const first = lastBuilt({ edits, studio: one }, steps, 5)!;
  near(first, 4, 4);
  expect(first.high).toBe(3);
  const more = [...edits, stroke(6, 12000, -7000)];
  near(lastBuilt({ edits: more, studio: one }, steps, 5), 12, -7);
  steps.push({ at: 6, before: one, after: two });
  near(lastBuilt({ edits: more, studio: two }, steps, 5), -9, 0);
});

test("an opened world has nothing built in this visit, and what was taken away is nothing to look at", () => {
  const one = layout({ blocks: [room(2000, 2000)] }), none = layout({}), both = layout({ blocks: [room(2000, 2000), room(-20000, 0)] });
  expect(lastBuilt({ edits: [stroke(1, 0, 0)], studio: one }, [], 1)).toBeUndefined();
  expect(lastBuilt({ edits: [], studio: none }, [{ at: 0, after: one }, { at: 0, before: one, after: none }], 0)).toBeUndefined();
  near(lastBuilt({ edits: [], studio: one }, [{ at: 0, after: one }, { at: 0, before: one, after: both }, { at: 0, before: both, after: one }], 0), 4, 4);
});

test("a change without a place of its own is passed over, and each change has a mark of its own", () => {
  const one = layout({ blocks: [room(2000, 2000)] }), two = layout({ blocks: [room(2000, 2000)], sun: 3 });
  const steps = [{ at: 0, after: one }, { at: 0, before: one, after: two }, { at: 0, resize: true, before: 64, after: 320 }];
  near(lastBuilt({ edits: [], studio: two }, steps, 0), 4, 4);
  const moved = layout({ blocks: [room(2500, 2000)] });
  const again = lastBuilt({ edits: [], studio: moved }, [steps[0], { at: 0, before: one, after: moved }], 0)!;
  near(again, 4.5, 4);
  expect(again.mark).not.toBe(lastBuilt({ edits: [], studio: one }, [steps[0]], 0)!.mark);
});

test("something very wide is looked at where the hand was last", () => {
  const plants = [-200000, 0, 200000].map((x) => ({ kind: "Oak", x, z: 1000 })) as Studio["plants"];
  near(lastBuilt({ edits: [], studio: layout({ plants }) }, [{ at: 0, after: layout({ plants }) }], 0), 200, 1);
});

test("they stand a few steps back, on the side they come from, and look at it", () => {
  const built = { x: 4, z: 4, reach: 2.8, high: 3, mark: "" };
  const at = standAt({ x: 4, z: 30 }, built, 32, () => ({ y: 1, good: 2 }))!;
  near(at, 4, 9.8);
  expect(facing(at, built)).toBeCloseTo(0);
  expect(facing({ x: 0, z: 0 }, { x: 5, z: 0 })).toBeCloseTo(-90);
  expect(Math.abs(facing({ x: 0, z: 0 }, { x: 0, z: 5 }))).toBeCloseTo(180);
});

test("blocked ground is passed over, and it comes to nothing only where nobody can stand", () => {
  const free = (x: number) => (x > 20 ? 2 : 0) as 0 | 2;
  const at = standAt({ x: 0, z: 0 }, undefined, 32, (x) => ({ y: 0, good: free(x) }))!;
  expect(at.x).toBeGreaterThan(20);
  expect(standAt({ x: 1, z: 1 }, undefined, 32, (x) => ({ y: 7, good: x === 1 ? 1 : 0 }))).toEqual({ x: 1, y: 7, z: 1 });
  expect(standAt({ x: 0, z: 0 }, undefined, 32, () => ({ y: 0, good: 0 }))).toBeUndefined();
});

test("nothing new: where they stood, first; and every place lies on the map", () => {
  const all = [...places({ x: 3, z: -2 }, undefined, 32)];
  expect(all[0]).toEqual({ x: 3, z: -2 });
  expect(all.every((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < 32)).toBe(true);
  expect(all.length).toBeLessThan(260);
  expect([...places({ x: 0, z: 0 }, undefined, 320)].length).toBeLessThan(400);
});

test("the words fit the device and change after ten seconds", () => {
  expect(walkWords(false, 0)).toBe("W A S D to walk, drag to look");
  expect(walkWords(true, 9999)).toBe("Drag to look, tap the ground to walk");
  expect(walkWords(true, WALK_WORDS_MS)).not.toMatch(/Escape|F2/);
  expect(walkWords(false, WALK_WORDS_MS)).toMatch(/F2/);
});

test("stops looking for a better place when its time is up, but never before it has one", () => {
  let time = 0, looks = 0;
  const at = (good: (n: number) => 0 | 1 | 2) => { time = looks = 0; return standAt({ x: 0, z: 20 }, { x: 0, z: 0, reach: 3, high: 3, mark: "" }, 100, () => { looks++; time += looks === 1 ? 40 : 1; return { y: looks, good: good(looks) }; }, 6, () => time); };
  // The first look is dear and doesn't count; six more follow.
  expect([at(() => 1)?.y, looks]).toEqual([1, 7]);
  expect([at((n) => (n === 5 ? 2 : 1))?.y, looks]).toEqual([5, 5]);
  // Nothing to stand on for long after the time is up: the first place there is.
  expect([at((n) => (n < 60 ? 0 : 1))?.y, looks]).toEqual([60, 60]);
  expect(at(() => 0)).toBeUndefined();
});
