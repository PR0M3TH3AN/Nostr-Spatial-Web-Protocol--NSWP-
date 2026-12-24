import { describe, expect, it } from "vitest";
import { Landscape } from "../src/landscape.js";
import { OwnBodies } from "../src/own-bodies.js";
import { ownWaters, type OwnWater } from "../src/own-waters.js";
import { changeWater, isDry, ownIndex, stillThere, waterHit, waterPaint, whichWater, type ChosenWater } from "../src/water-choice.js";
import { studio } from "../src/voxel/studio.js";
import { rollingSea } from "../src/environment.js";
import { waters } from "../src/catalog.js";

const pond = (x: number, z: number, y: number, radius: number) => ({ kind: "pond" as const, natural: true, after: 0, radius, depth: 1200, points: [[x, z, y] as [number, number, number]] });
const river = { kind: "river" as const, natural: true, after: 0, radius: 1500, depth: 500, points: [[-20000, 12000, 6000], [0, 12000, 5500], [20000, 12000, 5000]] as [number, number, number][] };
/** 64 m with land in the middle. Two pits in it reach under the sea's level, 2 m; the shore's map has a point every half metre. */
function map(marks: object[], sea?: number, pits: [number, number, number][] = []) {
  const plan = new Landscape(256);
  plan.compile({ ...studio(), marks, ...(sea === undefined ? {} : { sea }) } as never, [], () => true);
  const side = 128, step = 500, levels = new Int16Array(side * side), mm = (i: number) => (i + 0.5) * step - 32000;
  for (let k = 0; k < levels.length; k++) { const y = plan.level(mm(k % side), mm(Math.floor(k / side))); levels[k] = y; }
  const ground = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) > 28000 || pits.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) ? 0 : 4000;
  return { plan, now: { side, step, levels, depth: (k: number) => levels[k]! - ground(mm(k % side), mm(Math.floor(k / side))) } };
}
const name = (w?: ChosenWater) => w?.kind;

describe("which water is at a point", () => {
  it("tells a lake, a river and dry ground apart", () => {
    const { plan, now } = map([pond(-15000, -15000, 5000, 5000), river]);
    expect(whichWater(plan, -15000, -15000, now)).toEqual({ kind: "lake", x: -15000, z: -15000 });
    expect(name(whichWater(plan, 0, 12000, now))).toBe("river");
    expect(whichWater(plan, 15000, -15000, now)).toBeUndefined();
  });
  it("tells the open sea from closed-in water at its level, and keeps the sea's place at the map's edge", () => {
    const { plan, now } = map([], 2000, [[0, 0, 6000], [15000, 15000, 4000]]);
    const sea = whichWater(plan, 30000, 3000, now)!, pool = whichWater(plan, 1000, 0, now)!;
    expect([name(sea), name(pool)]).toEqual(["sea", "pool"]);
    expect(Math.max(Math.abs(sea.x), Math.abs(sea.z))).toBeGreaterThan(31500);
    expect(new OwnBodies(plan, [{ ...sea, kind: "sea" }]).sea).toBe(1);
    // Beyond the map there is only the sea.
    expect(name(whichWater(plan, 90000, 0, now))).toBe("sea");
  });
  it("finds the settings again from another point of the same water", () => {
    const { plan, now } = map([pond(-15000, -15000, 5000, 5000)], 2000, [[0, 0, 6000], [15000, 15000, 4000]]);
    const list: OwnWater[] = [{ x: -16000, z: -14000, look: "Marsh" }, { x: 2000, z: 1000, look: "Glacier" }, { x: -31900, z: 0, kind: "sea", look: "Plasma" }];
    const own = new OwnBodies(plan, list), at = (x: number, z: number) => ownIndex(list, whichWater(plan, x, z, now, list, own)!);
    expect([at(-13000, -16000), at(-3000, 0), at(0, 31000), at(15000, 15000)]).toEqual([0, 1, 2, -1]);
  });
});

describe("a chosen water that is gone", () => {
  const lake: ChosenWater = { kind: "lake", x: -15000, z: -15000 }, stream: ChosenWater = { kind: "river", x: 0, z: 12000 };
  it("is no longer there once it is drained, and is again after Undo", () => {
    const full = map([pond(-15000, -15000, 5000, 5000), river]), empty = map([]);
    for (const w of [lake, stream]) expect([full, empty, full].map(({ plan, now }) => stillThere(plan, w, now))).toEqual([true, false, true]);
  });
  it("is gone where a river runs in its place", () => {
    const { plan, now } = map([river]);
    expect(stillThere(plan, { ...stream, kind: "lake" }, now)).toBe(false);
  });
  it("counts closed-in water at the sea's level only while it is closed in", () => {
    const pool: ChosenWater = { kind: "pool", x: 0, z: 0 }, shut = map([], 2000, [[0, 0, 6000]]);
    const opened = map([], 2000, Array.from({ length: 10 }, (_, i): [number, number, number] => [i * 3500, 0, 6000])), filled = map([], 2000);
    expect([shut, opened, filled].map(({ plan, now }) => stillThere(plan, pool, now))).toEqual([true, false, false]);
    expect([shut, opened, filled].map(({ plan, now }) => isDry(plan, { x: 0, z: 0 }, now))).toEqual([false, false, true]);
  });
  it("makes room for another when the list is full, and only then", () => {
    const s = { ...studio(), waters: Array.from({ length: 31 }, (_, x): OwnWater => ({ x, z: 0, look: "Marsh" })) }, dry = (w: OwnWater) => w.x === 7 || w.x === 9;
    const add = (x: number) => changeWater(s as never, { kind: "lake", x, z: 0 }, (p) => { p.water = "Marsh"; }, undefined, dry);
    add(50);
    expect(s.waters.map((w) => w.x)).toContain(7);
    add(51);
    expect(s.waters).toHaveLength(32);
    expect(s.waters.map((w) => w.x)).not.toContain(7);
    expect(s.waters.map((w) => w.x)).toEqual(expect.arrayContaining([9, 50, 51]));
    add(52);
    expect(() => add(53)).toThrow("32 waters");
  });
});

it("finds where a ray meets the water before the ground", () => {
  const level = (x: number) => (x > 0 ? 2000 : -Infinity), down = { x: 0.6, y: -0.8, z: 0 };
  const hit = waterHit({ x: 0, y: 10, z: 0 }, down, 100, level, 32000)!;
  expect(hit.y).toBeCloseTo(2, 1);
  expect(waterHit({ x: 0, y: 10, z: 0 }, down, 5, level, 32000)).toBeUndefined();
  expect(waterHit({ x: 0, y: 10, z: 0 }, { x: 1, y: -0.1, z: 0 }, 1000, () => -Infinity, 32000, 1000)!.x).toBeGreaterThan(32);
});

describe("changing one water", () => {
  const lake: ChosenWater = { kind: "lake", x: 1, z: 2 };
  const world = () => ({ ...studio(), paint: { ...structuredClone(studio().paint), waterFX: { clarity: 40, heading: 90, still: { height: 100, size: 8, speed: 60, noise: 20, foam: 10 } } } }) as never as ReturnType<typeof studio>;
  it("writes down only what differs, and leaves the world alone", () => {
    const s = world(), before = structuredClone(s.paint);
    changeWater(s, lake, (p) => { p.waterFX = { ...p.waterFX, clarity: 80 }; });
    expect(s.waters).toEqual([{ x: 1, z: 2, fx: { clarity: 80 } }]);
    expect(s.paint).toEqual(before);
    expect(waterPaint(s.paint!, s.waters![0]).waterFX).toMatchObject({ clarity: 80, heading: 90 });
    expect(ownWaters(s.waters, 32000)).toEqual(s.waters);
  });
  it("gives a setting back to the world, and an entry without any is left out", () => {
    const s = world();
    changeWater(s, lake, (p) => { p.waterFX = { ...p.waterFX, heading: 45 }; });
    changeWater(s, lake, (p) => { const { heading: _, ...rest } = p.waterFX!; p.waterFX = rest; });
    expect(waterPaint(s.paint!, s.waters![0]).waterFX!.heading).toBe(90);
    expect(ownWaters(s.waters, 32000)).toBeUndefined();
  });
  it("a look brings its colours, and a colour stands over it", () => {
    const s = world();
    s.paint!.finishes = { water: { color: 0x111111, bump: 40 } };
    changeWater(s, lake, (p) => { p.finishes = { ...p.finishes, deep: { color: 0x222222 } }; });
    changeWater(s, lake, (p) => { p.water = "Marsh"; });
    expect(s.waters).toEqual([{ x: 1, z: 2, look: "Marsh", fx: {} }]);
    expect(waterPaint(s.paint!, s.waters![0]).finishes!.water!.color).toBeUndefined();
    changeWater(s, lake, (p) => { p.finishes = { ...p.finishes, water: { ...p.finishes?.water, color: waters.Marsh[1] } }; });
    expect(s.waters![0]!.shallow).toBe(waters.Marsh[1]);
    expect(s.paint!.finishes.water!.color).toBe(0x111111);
  });
  it("the sea can be made to roll by itself, and a pool starts from how the sea looks", () => {
    const s = world();
    changeWater(s, { kind: "sea", x: 31900, z: 0 }, (p) => { p.waterFX = rollingSea(p.waterFX); p.water = "Plasma"; });
    expect(s.waters![0]).toMatchObject({ kind: "sea", look: "Plasma", fx: { surf: 60 } });
    changeWater(s, { kind: "pool", x: 0, z: 0 }, (p) => { p.waterFX = { ...p.waterFX, clarity: 10 }; }, s.waters![0]);
    expect(s.waters![1]).toEqual({ x: 0, z: 0, look: "Plasma", fx: { clarity: 10 } });
  });
  it("stops at the most a world can hold", () => {
    const s = world();
    for (let i = 0; i < 32; i++) changeWater(s, { kind: "lake", x: i, z: 0 }, (p) => { p.water = "Marsh"; });
    expect(() => changeWater(s, { kind: "lake", x: 99, z: 0 }, (p) => { p.water = "Marsh"; })).toThrow("32 waters");
  });
});
