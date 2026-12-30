import { Box3, Group, MeshBasicMaterial, Scene, Vector3 } from "three";
import { expect, it } from "vitest";
import { Blockout } from "../src/blockout.js";
import { deletePiece } from "../src/delete-chosen.js";
import { clearance } from "../src/region-cover.js";
import { freeShape, readShape, type FreeShape } from "../src/voxel/free-shapes.js";
import { formatNeeded, normalize, READS, recipeText } from "../src/voxel/recipe.js";
import { askRows, Rows, rowsAtMost } from "../src/voxel/skin-rows.js";
import { chips, inWay, struck, touches, underfoot, type Shape, type Spot } from "../src/voxel/shapes.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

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

// ---- the same piece, asked by every reader
const piece = (shape: FreeShape, more: Partial<Block> = {}): Block => ({ type: "shape", x: 0, y: 1000, z: 0, w: 4000, h: 3000, d: 2000, thickness: 200, finish: "gray", shape, ...more });
const state = (...blocks: Block[]) => layout({ ...studio(), blocks });
function build(s: Studio) {
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  b.apply(s);
  return b;
}
const vault: FreeShape = shapes.vault!;

it("is saved as 59, comes back the same, and worlds without one keep their number", () => {
  const r = normalize({ seed: 1, studio: state(piece(vault), piece(shapes.leaning!, { z: 5000 })) });
  expect(r.format).toBe(59);
  expect(recipeText(normalize(JSON.parse(recipeText(r))))).toBe(recipeText(r));
  expect(formatNeeded(state({ ...piece(vault), type: "wall", shape: undefined }))).toBe(0);
  expect(READS).toContain(58);
  expect(READS).toContain(59);
  for (const n of [54, 55, 57]) { expect(READS).not.toContain(n); expect(() => normalize({ ...r, format: n })).toThrow(/newer Forge/); }
});
it("refuses a shape without its numbers, and numbers on what isn't a shape", () => {
  expect(() => state({ ...piece(vault), shape: undefined })).toThrow(/Unknown shape/);
  expect(() => state({ ...piece(vault), type: "wall" })).toThrow(/Unknown shape/);
  expect(() => state({ ...piece(vault), door: "+X" })).toThrow();
  expect(() => state({ ...piece({ v: 1, kind: "block", lean: [0, 4500] }), y: 30, h: 100, w: 30000, x: 0 })).toThrow(/inside the map/);
  expect(state({ ...piece(vault), h: 20000, shape: { v: 1, kind: "block" } }).blocks[0]!.h).toBe(20000);
});
it.each([0, 3000])("walking, shots and plants agree, turned by %i", (angle) => {
  for (const [name, shape] of Object.entries(shapes)) {
    const s = state(piece(shape, angle ? { frame: { angle, x: 2000, z: 1000 } } : {})), b = build(s), plants = clearance(s);
    let blocked = 0;
    for (let x = -1; x < 5; x += .23) for (let z = -1; z < 3; z += .23) for (const h of [.4, 1.75]) {
      const here = b.clear(x, 1, z, h);
      expect(plants(x, 1, z, h), name).toBe(here);
      blocked += Number(!here);
    }
    expect(blocked, name).toBeGreaterThan(20);
  }
});
it("one walks through the vault, stands on the wedge, and a shot goes through the opening only", () => {
  const b = build(state(piece(vault), piece(shapes.wedge!, { x: 10000, w: 6000 }))), south = new Vector3(0, 0, -1), aim = (x: number, y: number) => b.aim(new Vector3(x, y, 8), south, null, false);
  for (let z = -.6; z < 2.6; z += .1) expect(b.clear(2, 1, z, 1.75)).toBe(true);
  expect(aim(2, 2)).toBeNull();
  expect(aim(.2, 1.5)!.z).toBeCloseTo(2);
  expect(b.obstructed(new Vector3(2, 2, 8), new Vector3(2, 2, -8))).toBe(false);
  expect(b.obstructed(new Vector3(.2, 1.5, 8), new Vector3(.2, 1.5, -8))).toBe(true);
  expect(b.holds(new Vector3(2, 2, 1), 0)).toBe(false);
  expect(b.floor(13, 1, 2.6, 0)).toBeCloseTo(2.5, 1);
  // Nobody is lifted to the top of its box.
  expect(b.floor(10.5, 1, 9, 0)).toBeLessThan(1.6);
});
it("what is drawn of it lies on it, with its patterns", () => {
  const look = { pattern: "brick" as const }, coat = { on: "in" as const, finish: "cobble" as const };
  const b = build(state(piece({ ...vault, skins: [coat] }, { look, frame: { angle: 3000, x: 2000, z: 1000 } })));
  const g = b.sketches.mesh.geometry, at = g.getAttribute("position"), box = new Box3();
  for (let i = 0; i < g.drawRange.count; i++) box.expandByPoint(new Vector3().fromBufferAttribute(at as never, g.index!.getX(i)));
  expect(box.min.y).toBeCloseTo(1); expect(box.max.y).toBeCloseTo(4);
  const rows = new Set(Array.from({ length: g.drawRange.count }, (_, i) => g.getAttribute("skinRow").getX(g.index!.getX(i))));
  expect(rows.has(0)).toBe(false);
  expect(rows.size).toBeGreaterThan(4);
});
it("asks for no more rows than it is counted with", () => {
  for (const shape of Object.values(shapes)) {
    const b = piece({ ...shape, lean: [1000, 2000], skins: [{ on: "side", finish: "gray", pattern: "brick" }] }, { look: { pattern: "brick" } }), rows = new Rows();
    askRows(b, rows);
    expect(rows.count).toBeLessThanOrEqual(rowsAtMost(b) + 1);
  }
});
it("small boxes keep its volume, also where it leans", () => {
  for (const [name, shape] of Object.entries(shapes)) {
    const s = freeShape(box, shape), small = chips(s, 60), sum = small.reduce((n, b) => n + b.w * b.h * b.d, 0) / 1e9;
    const real = name === "column" ? undefined : volume(s);
    if (real) expect(Math.abs(sum / real - 1), name).toBeLessThan(.07);
    expect(small.length, name).toBeLessThan(420);
  }
});
it("a sign hangs on its leaning side, not on its box", () => {
  const b = piece({ v: 1, kind: "wedge" }), sign = (x: number, y: number) => ({ x, y, z: 1000 });
  const left = (p: object) => { const s = { ...state(b), signs: [p] } as unknown as Studio; deletePiece(s, 0); return s.signs?.length ?? 0; };
  expect(left(sign(2000, 2500 + 60))).toBe(0);
  expect(left(sign(300, 3800))).toBe(1);
});
