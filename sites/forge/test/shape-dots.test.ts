import { expect, it } from "vitest";
import { archIn, circleIn, coated, cornersOf, dotsOf, dragDot, meantArch, simplified, squared, tidy, withTop } from "../src/voxel/shape-dots.js";
import { readCuts, type FaceCut, type OutlineCut } from "../src/voxel/face-cuts.js";
import type { Point } from "../src/voxel/sketch.js";
import type { Block } from "../src/voxel/studio.js";

const room: Block = { type: "room", x: 0, y: 0, z: 0, w: 9000, d: 6000, h: 4000, thickness: 200, finish: "gray" };
const read = (c: FaceCut) => readCuts({ ...room, cuts: [c] })![0]!;
const outline = (points: Point[], more: Partial<OutlineCut> = {}): FaceCut => tidy({ on: "-Z", points, depth: -200, ...more });
const dot = (c: FaceCut, does: string, i = 0) => dotsOf(c).find((d) => d.does === does && d.i === i)!;
/** Half an arch in steps, up to the crown, mirrored. */
function steps(w: number, h: number, spring: number, step: number, top: (x: number) => number = (x) => Math.sqrt(1 - x * x)): Point[] {
  const left: Point[] = [[1000, 0], [1000, spring]], half = w / 2;
  for (let x = step; x <= half; x += step) {
    const y = spring + Math.round((h - spring) * top(1 - x / half) / step) * step;
    if (y > left.at(-1)![1]) left.push([1000 + x - step, y]);
  }
  const path: Point[] = [];
  for (const p of left) { const q = path.at(-1); if (q && q[0] !== p[0] && q[1] !== p[1]) path.push([p[0], q[1]]); path.push(p); }
  const all = [...path, ...path.map(([x, y]): Point => [2000 + w - x, y]).reverse()];
  return cornersOf(all.filter((p, i) => String(p) !== String(all[i - 1])));
}

it("one drag gives an arch with a whole half circle, standing where the hand began", () => {
  const c = archIn("-Z", [3000, 0], [1000, 2600], "round", -200);
  expect(c).toMatchObject({ at: [1000, 0], size: [2000, 2600], rise: 1000, top: "round" });
  expect(read(c)).toEqual(c);
  expect(archIn("-Z", [0, 0], [3000, 900], "round", -200).rise).toBe(900);
  expect(withTop(c, "pointed").rise).toBe(1732);
});
it("a circle is a true one and stays inside its face", () => {
  const within: [Point, Point] = [[200, 8800], [0, 4000]];
  expect(circleIn("-Z", [1000, 1000], [2500, 1200], -200, within)).toMatchObject({ at: [1000, 1000], size: [1500, 1500] });
  expect(circleIn("-Z", [1000, 1000], [600, 900], -200, within)).toMatchObject({ at: [600, 600], size: [400, 400] });
  expect(circleIn("-Z", [1000, 3500], [4000, 3600], -200, within).size).toEqual([500, 500]);
});
it("the dots of an arch are its width, its height and where the curve begins", () => {
  const c = archIn("-Z", [1000, 0], [3000, 2600], "round", -200);
  expect(dotsOf(c).map((d) => d.does)).toEqual(["top", "left", "right", "curve"]);
  // A whole half circle stays one when the arch gets wider, and one that was made flatter keeps its curve.
  expect(dragDot(c, dot(c, "right"), [4000, 500])).toMatchObject({ size: [3000, 2600], rise: 1500 });
  const low = dragDot(c, dot(c, "curve"), [2000, 2200]);
  expect(low).toMatchObject({ size: [2000, 2600], rise: 400 });
  expect(dragDot(low, dot(low, "left"), [500, 500])).toMatchObject({ at: [500, 0], size: [2500, 2600], rise: 400 });
  expect(dragDot(c, dot(c, "top"), [2000, 3000])).toMatchObject({ size: [2000, 3000], rise: 1000 });
  expect(dragDot(c, dot(c, "left"), [9000, 0])).toMatchObject({ size: [100, 2600] });
});
it("a circle becomes an oval by its dots and stays round while straight is held", () => {
  const c = circleIn("-Z", [1000, 1000], [2000, 2000], -200, [[200, 8800], [0, 4000]]);
  expect(dragDot(c, dot(c, "right"), [2600, 0])).toMatchObject({ at: [1000, 1000], size: [1600, 1000] });
  expect(dragDot(c, dot(c, "right"), [2600, 0], true)).toMatchObject({ at: [1000, 700], size: [1600, 1600] });
  expect(dragDot(c, dot(c, "bottom"), [0, 500])).toMatchObject({ at: [1000, 500], size: [1000, 1500] });
});
it("an outline's corner may slant, and the middle of an edge is pulled into a curve", () => {
  const c = outline([[1000, 500], [3000, 500], [3000, 1500], [2000, 1500], [2000, 2500], [1000, 2500]]);
  expect("v" in c).toBe(false);
  const slanted = dragDot(c, { does: "corner", i: 3 }, [2300, 1800]);
  expect(slanted).toMatchObject({ v: 1 });
  expect(read(slanted)).toEqual(slanted);
  const bent = dragDot(c, { does: "bend", i: 0 }, [2000, 100]);
  expect(bent).toMatchObject({ v: 1, bends: [[0, 400]] });
  expect(dot(bent, "bend").at).toEqual([2000, 100]);
  expect(read(bent)).toEqual(bent);
  // Never more than half a circle, inward as well, and back on the line it is the plain outline again, to the byte.
  expect((dragDot(c, { does: "bend", i: 1 }, [9000, 1000]) as OutlineCut).bends).toEqual([[1, 500]]);
  expect((dragDot(c, { does: "bend", i: 0 }, [2000, 800]) as OutlineCut).bends).toEqual([[0, -300]]);
  expect(JSON.stringify(dragDot(bent, { does: "bend", i: 0 }, [2000, 510]))).toBe(JSON.stringify(c));
  // An edge that got shorter bends no further than it can.
  expect((dragDot(dragDot(c, { does: "bend", i: 1 }, [3500, 1000]), { does: "corner", i: 1 }, [3000, 1100]) as OutlineCut).bends).toEqual([[1, 200]]);
});
it("the same bend whichever way round the outline was drawn", () => {
  const points: Point[] = [[1000, 500], [3000, 500], [3000, 1500], [2000, 1500], [2000, 2500], [1000, 2500]], c = outline([...points].reverse());
  const bent = dragDot(c, { does: "bend", i: 4 }, [2000, 100]) as OutlineCut;
  expect(bent.bends).toEqual([[4, 400]]);
});
it("a rectangle is sized by its corners and stays one", () => {
  const c = outline([[1000, 500], [3000, 500], [3000, 1500], [1000, 1500]]);
  expect(dotsOf(c)).toHaveLength(4);
  expect(dragDot(c, { does: "corner", i: 2 }, [3500, 1900])).toEqual(outline([[1000, 500], [3500, 500], [3500, 1900], [1000, 1900]]));
});
it("a line drawn by hand keeps only its corners", () => {
  const line = Array.from({ length: 41 }, (_, i): Point => (i <= 20 ? [i * 100, Math.sin(i) * 20] : [2000 + (i - 20) * 50, (i - 20) * 60]));
  expect(simplified(line, 60)).toHaveLength(3);
  expect(cornersOf([[0, 0], [500, 0], [1000, 0], [1000, 1000], [0, 1000]])).toEqual([[0, 0], [1000, 0], [1000, 1000], [0, 1000]]);
  expect(cornersOf([[0, 0], [500, 0], [1000, 0]], false)).toEqual([[0, 0], [1000, 0]]);
});
it("holds a line straight or at 45 degrees", () => {
  expect(squared([1000, 1000], [2000, 1200])).toEqual([2000, 1000]);
  expect(squared([1000, 1000], [900, 2000])).toEqual([1000, 2000]);
  expect(squared([1000, 1000], [1900, 100])).toEqual([1900, 100]);
  expect(squared([1000, 1000], [1900, 300])).toEqual([1800, 200]);
});
it.each([[3000, 3000, 1500, 250], [2500, 2750, 1500, 250], [2000, 2500, 1500, 100], [6000, 3500, 500, 250]])("steps of a round arch %i wide and %i high are taken for one", (w, h, spring, step) => {
  const c = outline(steps(w, h, spring, step)), arch = meantArch(c)!;
  expect(arch).toMatchObject({ kind: "arch", top: "round", at: [1000, 0], size: [w, h], depth: -200 });
  expect(Math.abs(arch.rise! - (h - spring))).toBeLessThanOrEqual(300);
  expect(read(arch)).toEqual(arch);
});
it("a flat or a pointed one in steps stays flat or pointed", () => {
  expect(meantArch(outline(steps(4000, 2500, 1900, 100)))).toMatchObject({ top: "round" });
  expect(meantArch(outline(steps(4000, 2500, 1900, 100)))!.rise).toBeLessThan(1000);
  const sharp = (x: number) => Math.sqrt(Math.max(0, 4 - (1 + x) ** 2)) / Math.sqrt(3);
  expect(meantArch(outline(steps(2400, 3600, 1500, 100, sharp)))).toMatchObject({ top: "pointed" });
});
it("an arch drawn by hand in slanted lines is taken for one too", () => {
  const c = outline([[1000, 0], [1000, 1500], [1150, 1950], [1500, 2350], [2000, 2500], [2500, 2300], [2850, 1950], [3000, 1500], [3000, 0]]);
  expect(meantArch(c)).toMatchObject({ top: "round", rise: 1000 });
});
it.each([
  ["a rectangle", [[1000, 0], [3000, 0], [3000, 2500], [1000, 2500]]],
  ["a stair on one side", [[1000, 0], [4000, 0], [4000, 500], [3000, 500], [3000, 1000], [2000, 1000], [2000, 1500], [1000, 1500]]],
  ["a cross", [[2000, 0], [3000, 0], [3000, 1000], [4000, 1000], [4000, 2000], [3000, 2000], [3000, 3000], [2000, 3000], [2000, 2000], [1000, 2000], [1000, 1000], [2000, 1000]]],
  ["one step at each side", [[1000, 0], [4000, 0], [4000, 2000], [3500, 2000], [3500, 2500], [1500, 2500], [1500, 2000], [1000, 2000]]],
  ["battlements", [[1000, 0], [4000, 0], [4000, 2000], [3400, 2000], [3400, 1500], [2800, 1500], [2800, 2000], [2200, 2000], [2200, 1500], [1600, 1500], [1600, 2000], [1000, 2000]]],
] as [string, Point[]][])("%s is no arch", (_, points) => { expect(meantArch(outline(points))).toBeUndefined(); });
it("a floor has no arches, and one with a material keeps it", () => {
  const points = steps(3000, 3000, 1500, 250);
  expect(meantArch(outline(points, { on: "floor" }))).toBeUndefined();
  const painted = coated(outline(points), "sides", { finish: "orange" });
  expect(meantArch(painted)!.skins).toEqual([{ on: "sides", finish: "orange" }]);
});
it("a material on a shape is written only while there is one", () => {
  const c = outline([[1000, 500], [3000, 500], [3000, 1500], [1000, 1500]]), painted = coated(coated(c, "sides", { finish: "orange" }), "front", { finish: "rock" });
  expect(painted).toMatchObject({ v: 1, skins: [{ on: "front" }, { on: "sides" }] });
  expect(read(painted)).toEqual(painted);
  expect(JSON.stringify(coated(coated(painted, "front"), "sides"))).toBe(JSON.stringify(c));
});
