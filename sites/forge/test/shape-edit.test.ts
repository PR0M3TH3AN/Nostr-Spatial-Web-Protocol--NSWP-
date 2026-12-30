import { Vector3 } from "three";
import { expect, it } from "vitest";
import { freeShape, shapeKinds, type FreeShape } from "../src/voxel/free-shapes.js";
import { asRound, changeCut, coatShape, copyPiece, cutShape, drawnShape, firstShape, layOn, middleOf, sizeShape, stand, standing, turnShape } from "../src/voxel/shape-edit.js";
import { toPlan } from "../src/voxel/frame.js";
import { footprint, layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const piece = (shape: FreeShape, more: Partial<Block> = {}): Block => ({ type: "shape", x: 0, y: 1000, z: 0, w: 4000, h: 3000, d: 2000, thickness: 200, finish: "gray", shape, ...more });
const state = (...blocks: Block[]): Studio => layout({ ...studio(), blocks });
/** Every corner of what is drawn, in the world. */
const corners = (b: Block) => freeShape(b, b.shape!).sides.flatMap(({ rim }) => rim.map(([x, y, z]) => { const p = toPlan(b.frame, x, z); return new Vector3(p.x, y, p.z); }));
const low = (b: Block, n = Y) => Math.min(...corners(b).map((p) => p.dot(n)));
const far = (a: Block, b: Block) => { const p = corners(a), q = corners(b); return Math.max(...p.map((v) => Math.min(...q.map((w) => v.distanceTo(w))))); };

it("turns about any line, and what is drawn turns the same way", () => {
  let b = piece({ v: 1, kind: "wedge" }, { frame: { angle: 3000, x: 500, z: 900 } });
  const c = middleOf(b);
  for (const [about, degrees] of [[X, 20], [Z, -35], [Y, 77], [X, 90], [new Vector3(1, 1, 0).normalize(), 40]] as const) {
    const want = corners(b).map((p) => p.sub(c).applyAxisAngle(about, degrees * Math.PI / 180).add(c));
    b = turnShape(b, about, degrees);
    const got = corners(b);
    for (const p of want) expect(Math.min(...got.map((q) => p.distanceTo(q)))).toBeLessThan(2);
  }
  expect(state(b).blocks[0]!.shape).toEqual(b.shape);
  for (let i = 0; i < 24; i++) b = turnShape(b, X, 15);
  expect(middleOf(b).distanceTo(c)).toBeLessThan(3);
});
it("upright again is upright: no lean and no angle stay behind", () => {
  const b = piece({ v: 1, kind: "block" }), there = turnShape(turnShape(b, X, 30), X, -30);
  expect(there).toEqual(b);
});
it("every new shape is one the world takes, also a small and a very wide one", () => {
  for (const kind of shapeKinds) for (const [w, h, d] of [[100, 150, 100], [250, 200, 4000], [4000, 3000, 500], [12000, 500, 3000]] as const)
    if (kind !== "arch" || w >= 200) expect(() => state(piece(firstShape(kind, { w, h, d }), { w, h, d })), kind + w).not.toThrow();
});
it("a wedge rises the way it was drawn, and an arch spans the long side", () => {
  for (const [x, z] of [[4, 1], [-4, 1], [1, 4], [1, -4]] as const) {
    const from = [0, 0, 0], to = [x, 0, z], flat = footprint("wall", from, to, 100, 2000, 200, "gray"), b = { ...flat, x: Math.min(0, x * 1000), z: Math.min(0, z * 1000), w: Math.abs(x * 1000), d: Math.abs(z * 1000) };
    const wedge = drawnShape(b, "wedge", from, to), top = corners(wedge).filter((p) => p.y > 1999);
    for (const p of top) expect(Math.abs(x) > Math.abs(z) ? p.x : p.z).toBeCloseTo((Math.abs(x) > Math.abs(z) ? x : z) * 1000, -1);
    const arch = drawnShape(b, "arch", from, to);
    expect([arch.w, arch.d]).toEqual([4000, 1000]);
    // It fills just the footprint that was drawn.
    const all = corners(arch), box = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x)), Math.min(...all.map((p) => p.z)), Math.max(...all.map((p) => p.z))];
    [b.x, b.x + b.w, b.z, b.z + b.d].forEach((v, i) => expect(box[i]).toBeCloseTo(v, -1));
  }
});
it("another size holds the far side, however it leans, and the walls of an arch stay as thick", () => {
  const b = turnShape(turnShape(piece({ ...firstShape("arch", { w: 4000, h: 3000, d: 2000 }) }), Z, 25), Y, 40), q = standing(b), side = X.clone().applyQuaternion(q);
  const wider = sizeShape(b, { w: 5000 }, [-1, 0, 0]);
  expect(low(wider, side)).toBeCloseTo(low(b, side), -1);
  expect(-low(wider, side.clone().negate())).toBeCloseTo(-low(b, side.clone().negate()) + 1000, -1);
  expect(wider.w - wider.shape!.open![0]).toBe(b.w - b.shape!.open![0]);
  expect(() => state(wider, sizeShape(b, { w: 300, h: 200 }))).not.toThrow();
  const column = piece({ v: 1, kind: "cylinder", sides: 16, base: 400, cap: 400 });
  expect(() => state(sizeShape(column, { h: 300 }))).not.toThrow();
});
it("a cut goes along with the size, and never leaves nothing", () => {
  const b = cutShape(piece({ v: 1, kind: "block" }), new Vector3(3000, 3000, 1000), new Vector3(1, 1, 0));
  for (const size of [{ w: 400 }, { h: 9000 }, { w: 9000, h: 200, d: 100 }]) expect(() => state(sizeShape(b, size))).not.toThrow();
});
it("lies on a slope, on a wall and under a ceiling", () => {
  for (const n of [new Vector3(0, 1, 0), new Vector3(1, 1, 0).normalize(), new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(0, -1, 0)]) {
    const at = new Vector3(2000, 5000, -1000), b = layOn(piece({ v: 1, kind: "wedge" }, { frame: { angle: 4500, x: 0, z: 0 } }), at, n);
    expect(low(b, n)).toBeCloseTo(at.dot(n), -1);
    expect(corners(b).filter((p) => Math.abs(p.dot(n) - at.dot(n)) < 3).length).toBeGreaterThan(3);
  }
});
it("cuts where it was drawn, keeps the other side on asking, and takes it back", () => {
  const b = turnShape(piece({ v: 1, kind: "block" }), Z, 30), at = middleOf(b).add(new Vector3(300, 0, 0)), cut = cutShape(b, at, X);
  expect(-low(cut, X.clone().negate())).toBeCloseTo(at.x, -1);
  const other = changeCut(cut, "other");
  expect(low(other, X)).toBeCloseTo(at.x, -1);
  expect(changeCut(cut, "remove")).toEqual(b);
  expect(() => state(cutShape(b, new Vector3(90000, 0, 0), X))).toThrow(/grazes/);
  let many = b;
  for (let i = 0; i < 8; i++) many = cutShape(many, at.clone().add(new Vector3(-40 * i, 0, 0)), X);
  expect(() => cutShape(many, at, X)).toThrow(/Up to 8/);
});
it("a material goes on one side and comes off again", () => {
  const b = piece({ v: 1, kind: "cylinder", sides: 12 }), red = coatShape(coatShape(b, "top", { finish: "gray", tint: 0xff0000 } as never), "side", { finish: "orange" } as never);
  expect(state(red).blocks[0]!.shape!.skins!.map((k) => k.on)).toEqual(["side", "top"]);
  expect(coatShape(coatShape(red, "side"), "top")).toEqual(b);
});
it("a copy stands beside it, turned and leaning alike", () => {
  const s = state(turnShape(turnShape(piece({ v: 1, kind: "wedge" }), Y, 30), X, 10)), i = copyPiece(s, 0, { x: 2000, z: -500, y: 100 }), n = layout(s);
  expect(i).toBe(1);
  const want = structuredClone(n.blocks[0]!);
  expect(corners(n.blocks[1]!).map((p) => p.sub(new Vector3(2000, 100, -500)).distanceTo(corners(want)[0]!)).sort((a, b) => a - b)[0]).toBeLessThan(1);
  expect(far(stand(n.blocks[1]!, standing(want), middleOf(want)), want)).toBeLessThan(2);
});
it("an arch begins as round as its size asks for, and stays so until somebody picks a number", () => {
  /** The longest flat piece under it in mm, and the most that one turns from the next in degrees. */
  const roughest = (b: Block) => {
    const under = freeShape(b, b.shape!).sides.filter((s) => s.name === "in" && s.lay), long = under.map((s) => Math.abs(s.lay![2]![1] - s.lay![0]![1]));
    const turn = under.slice(1).map((s, i) => Math.acos(Math.min(1, s.normal.reduce((n, v, k) => n + v * under[i]!.normal[k]!, 0))) * 180 / Math.PI);
    return [Math.max(...long), Math.max(...turn)] as const;
  };
  const drawn = (w: number, h: number, more: Partial<FreeShape> = {}) => { const s = { ...firstShape("arch", { w, h, d: 500 }), ...more }; return asRound(piece(firstShape("arch", { w, h, d: 500 }), { w, h, d: 500 }), piece(s, { w, h, d: 500 })); };
  for (const b of [drawn(1500, 2300), drawn(3000, 3000), drawn(7000, 4500, { open: [2400, 3300], rise: 1200 }), drawn(8000, 3600, { open: [6000, 3000], rise: 3000 }), drawn(3000, 3000, { rise: 400 })]) {
    const [long, turn] = roughest(b);
    expect(long).toBeLessThan(155); expect(turn).toBeLessThan(6.2);
  }
  const small = drawn(1500, 2300), large = sizeShape(small, { w: 6000, h: 5000 });
  expect(large.shape!.sides).toBeGreaterThan(small.shape!.sides!);
  expect(roughest(large)[0]).toBeLessThan(155);
  expect(sizeShape({ ...small, shape: { ...small.shape!, sides: 6 } }, { w: 6000, h: 5000 }).shape!.sides).toBe(6);
  for (const w of [400, 12000]) expect(drawn(w, 12000).shape!.sides).toBeLessThanOrEqual(64);
});
it("a cylinder begins with as few sides as leave its corners within 3 mm of a true circle", () => {
  const drawn = (w: number, d = w) => piece(firstShape("cylinder", { w, h: 3000, d }), { w, h: 3000, d });
  /** How far a corner stands off the circle, in mm. */
  const off = (b: Block) => b.w / 2 * (1 / Math.cos(Math.PI / b.shape!.sides!) - 1);
  for (const w of [100, 600, 690, 1400, 2500, 4000]) {
    const b = drawn(w), n = b.shape!.sides!;
    expect(off(b), w + " mm wide").toBeLessThanOrEqual(3);
    // Four fewer would be too few. By fours all four sides of its box look the same.
    expect(n % 4).toBe(0);
    if (n > 24) expect(off({ ...b, shape: { ...b.shape!, sides: n - 4 } })).toBeGreaterThan(3);
  }
  expect([100, 690, 4000, 12000].map((w) => drawn(w).shape!.sides)).toEqual([24, 24, 60, 64]);
  expect(drawn(600, 4000).shape!.sides).toBe(60);
  expect(sizeShape(drawn(600), { w: 4000, d: 4000 }).shape!.sides).toBe(60);
  expect(sizeShape({ ...drawn(600), shape: { ...drawn(600).shape!, sides: 6 } }, { w: 4000, d: 4000 }).shape!.sides).toBe(6);
});
