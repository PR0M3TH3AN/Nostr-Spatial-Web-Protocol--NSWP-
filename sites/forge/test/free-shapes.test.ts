import { expect, it } from "vitest";
import { freeShape, readShape, type FreeShape } from "../src/voxel/free-shapes.js";
import { inWay, struck, touches, underfoot, type Shape, type Spot } from "../src/voxel/shapes.js";

const box = { x: 0, y: 0, z: 0, w: 4000, h: 3000, d: 2000 };
const shapes: Record<string, FreeShape> = {
  block: { v: 1, kind: "block" },
  leaning: { v: 1, kind: "block", lean: [1500, 34000] },
  wedge: { v: 1, kind: "wedge" },
  cylinder: { v: 1, kind: "cylinder", sides: 24 },
  cone: { v: 1, kind: "cylinder", sides: 12, taper: 0 },
  column: { v: 1, kind: "cylinder", sides: 16, taper: 85, base: 300, cap: 250 },
  vault: { v: 1, kind: "arch", sides: 24, open: [3000, 2500], crown: "round", rise: 1500 },
  filled: { v: 1, kind: "arch", sides: 24, open: [3000, 2500], crown: "pointed", rise: 1500, fill: true },
  gate: { v: 1, kind: "arch", sides: 2, open: [3000, 2500], crown: "flat", fill: true },
  cut: { v: 1, kind: "cylinder", sides: 24, cuts: [{ at: [0, 500, 0], way: [500, 800, 0] }] },
};
const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Spot, b: Spot): Spot => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Its volume from what is drawn of it: only right where the drawn sides close it all round and look outward. */
const volume = (s: Shape) => s.sides.reduce((sum, { rim, normal }) => {
  let area: Spot = [0, 0, 0];
  for (let i = 2; i < rim.length; i++) { const c = cross(minus(rim[i - 1]!, rim[0]!), minus(rim[i]!, rim[0]!)); area = [area[0] + c[0] / 2, area[1] + c[1] / 2, area[2] + c[2] / 2]; }
  return sum + Math.hypot(...area) * dot(normal, rim[0]!) / 3;
}, 0) / 1e9;

it.each(Object.entries(shapes))("%s: what is drawn is flat, closed, and where the solid ends", (_, form) => {
  const s = freeShape(box, readShape(box, form));
  for (const { rim, normal, soft, lay } of s.sides) {
    expect(Math.hypot(...normal)).toBeCloseTo(1, 9);
    for (const p of rim) expect(Math.abs(dot(normal, minus(p, rim[0]!)))).toBeLessThan(1e-6);
    for (const list of [soft, lay]) if (list) expect(list).toHaveLength(rim.length);
    const middle = rim.reduce<Spot>((a, p) => [a[0] + p[0] / rim.length, a[1] + p[1] / rim.length, a[2] + p[2] / rim.length], [0, 0, 0]);
    // Close to its first edge: under a column's shaft its foot goes on.
    const at = rim[0]!.map((v, k) => .02 * middle[k]! + .49 * (v + rim[1]![k]!)) as Spot, off = (d: number): Spot => [at[0] + d * normal[0], at[1] + d * normal[1], at[2] + d * normal[2]];
    expect(touches(s, off(-1), 0)).toBe(true);
    expect(touches(s, off(1), 0)).toBe(false);
  }
  // Every solid is closed by its own planes.
  for (const { box: b, planes, plan } of s.solids) { expect(planes.length).toBeGreaterThan(3); expect(plan.length).toBeGreaterThan(2); expect(Math.min(b.w, b.h, b.d)).toBeGreaterThan(0); }
});
it("holds as much as it should", () => {
  const much = (name: string) => volume(freeShape(box, shapes[name]!));
  expect(much("block")).toBeCloseTo(24, 6);
  expect(much("leaning")).toBeCloseTo(24, 6);
  expect(much("wedge")).toBeCloseTo(12, 6);
  expect(much("gate")).toBeCloseTo(24 - 15, 6);
  // An ellipse of 24 sides that touches the box.
  expect(Math.abs(much("cylinder") - Math.PI * 6)).toBeLessThan(.25);
  expect(much("cone")).toBeLessThan(much("cylinder") / 2.9);
  // The opening is 1 m of rectangle and half a circle.
  expect(Math.abs(volume(freeShape(box, { ...shapes.vault!, fill: true })) - (24 - 2 * (3 + Math.PI * 1.5 ** 2 / 2)))).toBeLessThan(.05);
});
it("a cut and what it took make the whole again", () => {
  const cut = { at: [300, 200, 0] as Spot, way: [600, 300, 742] as Spot }, back = { at: cut.at, way: cut.way.map((v) => -v) as Spot };
  for (const name of ["block", "wedge", "column", "vault", "filled"]) {
    const form = shapes[name]!, part = (c: typeof cut) => volume(freeShape(box, readShape(box, { ...form, cuts: [c] })));
    expect(part(cut) + part(back)).toBeCloseTo(volume(freeShape(box, form)), 5);
  }
});
it("one walks under a vault, up a wedge, and not through a leaning wall", () => {
  const vault = freeShape(box, shapes.vault!), wedge = freeShape({ ...box, h: 1500 }, shapes.wedge!), wall = freeShape({ ...box, d: 400 }, { v: 1, kind: "block", lean: [2000, 0] });
  expect(inWay(vault, 2000, 1000, 0, 1750, 230)).toBe(false);
  expect(inWay(vault, 700, 1000, 0, 1750, 230)).toBe(true);
  expect(underfoot(wedge, 2000, 1000, 1400, 0, 1)).toBeCloseTo(750, 0);
  expect(inWay(wedge, 2000, 1000, 775, 2500, 230)).toBe(false);
  // At 20 degrees its head is half a metre in front of its foot.
  expect(inWay(wall, 2000, 200 + 1400 * Math.tan(Math.PI / 9), 2800, 2900, 10)).toBe(true);
  expect(inWay(wall, 2000, 200 - 900, 2800, 2900, 10)).toBe(false);
});
it("a shot meets the round side where it is", () => {
  const hit = struck(freeShape({ ...box, w: 2000 }, { v: 1, kind: "cylinder", sides: 64 }), [1000, 1000, 5000], [0, 0, -1])!;
  expect(hit.t).toBeCloseTo(3000, -1);
  expect(hit.normal[2]).toBeGreaterThan(.99);
});
it("leaves out what is as usual, and refuses what it doesn't know", () => {
  expect(readShape(box, { v: 1, kind: "cylinder", sides: 24, taper: 100, base: 0, cap: 0, lean: [0, 0] })).toEqual({ v: 1, kind: "cylinder", sides: 24 });
  const no = (s: object, why: RegExp) => expect(() => readShape(box, s as FreeShape)).toThrow(why);
  no({ v: 2, kind: "block" }, /Unknown shape/);
  no({ v: 1, kind: "dome" }, /Unknown shape/);
  no({ v: 1, kind: "block", sides: 8 }, /Invalid shape/);
  no({ v: 1, kind: "cylinder", sides: 65 }, /outside/);
  no({ v: 1, kind: "arch", sides: 24, open: [3950, 2500], crown: "round", rise: 900 }, /wall around/);
  no({ v: 1, kind: "block", cuts: [{ at: [0, 1495, 0], way: [0, 1000, 0] }] }, /grazes/);
  no({ v: 1, kind: "block", cuts: [{ at: [0, -1600, 0], way: [0, 1000, 0] }] }, /leave nothing/);
  no({ v: 1, kind: "block", skins: [{ on: "front", finish: "gray" }] }, /Unknown side/);
});
