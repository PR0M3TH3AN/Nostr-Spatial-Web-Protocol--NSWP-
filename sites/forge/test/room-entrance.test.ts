import { expect, it, test } from "vitest";
import { Group, Scene } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { entranceSizes } from "../src/new-kinds.js";
import { architecture, extendRoom, outside, toggleConnection, validateClearance } from "../src/voxel/architecture.js";
import { toPlan } from "../src/voxel/frame.js";
import { setLoft } from "../src/voxel/inn.js";
import { entrance, exactWords, placeOpening } from "../src/voxel/openings.js";
import { normalize, newRecipe, recipeText } from "../src/voxel/recipe.js";
import { pathDoor, solids, type Point } from "../src/voxel/sketch.js";
import { approach, faces, footprint, layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 0, y: 4000, z: 0, w: 9000, d: 7000, h: 4000, thickness: 200, finish: "gray", ...more });
const plan: Point[] = [[0, 0], [9000, 0], [9000, 5000], [6000, 7000], [0, 7000]];
/** A traced room with its entrance in the wall on -Z, 9 m long. */
const traced = (more: Partial<Block> = {}) => room({ sketch: { points: plan, entrance: 0 }, ...more });
const lofted = (more: Partial<Block> = {}) => { const b = room({ w: 9000, d: 9000, h: 3000 }); setLoft(b, true); return { ...b, ...more }; };
const build = (...blocks: Block[]) => layout({ ...studio(), blocks });
const world = (...blocks: Block[]) => normalize({ ...newRecipe(1), studio: { ...studio(), blocks } });
/** In the words an agent gets. What the person reads is in build-passages.test.ts. */
const no = (b: Block) => expect(() => { try { build(b); } catch (e) { throw Error(exactWords(e)); } });
function model(s: Studio) {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.apply(s);
  return b;
}
const middle: Record<string, Point> = { "+Z": [4500, 6900], "-Z": [4500, 100], "+X": [8900, 3500], "-X": [100, 3500] };
/** Does somebody 0.6 m wide and this tall stand free in the wall's line, so many mm beside the door's middle? A body is 0.46 m wide; the door's edge itself counts as touched. */
function through(b: Block, beside: number, tall = 1.7) {
  const m = model(build(b)), side = b.sketch ? "-Z" : b.door ?? "+Z", [x, z] = b.sketch ? [4500, 0] : b.loft ? [4500, 8900] : middle[side]!;
  return [-69, 69].every((edge) => {
    const u = beside + edge, p = toPlan(b.frame, side.endsWith("X") ? x : x + u, side.endsWith("X") ? z + u : z);
    return m.clear(p.x / 1000, b.y / 1000, p.z / 1000, tall);
  });
}

test("a room with the standard entrance is written as before; one with its own asks for format 22 and opens the same", () => {
  const plain = world(room()), same = world(room({ doorWidth: 1500, doorHeight: 2200 }));
  expect(plain.format).toBeUndefined();
  expect(recipeText(same)).toBe(recipeText(plain));
  expect(recipeText(plain)).not.toContain("door");
  for (const size of [{ doorWidth: 3000 }, { doorHeight: 3000 }, { doorWidth: 1000, doorHeight: 2100 }])
    for (const b of [room(size), traced(size)]) {
      const r = world(b);
      expect(r.format).toBe(22);
      expect(r.studio!.blocks[0]).toMatchObject(size);
      expect(recipeText(normalize(JSON.parse(recipeText(r))))).toBe(recipeText(r));
    }
  expect(world(room({ doorWidth: 1500, doorHeight: 3000 })).studio!.blocks[0]).not.toHaveProperty("doorWidth");
});

test("a size outside its limits is refused with the field and the limits", () => {
  no(room({ doorWidth: 900 })).toThrow("doorWidth can be 1000 to 6000 mm");
  no(room({ doorWidth: 6001 })).toThrow("doorWidth can be 1000 to 6000 mm");
  no(room({ doorWidth: 1500.5 })).toThrow("doorWidth");
  no(room({ doorWidth: "3000" as never })).toThrow("doorWidth");
  no(room({ doorHeight: 2000 })).toThrow("doorHeight can be 2100 to 3750 mm");
  no(room({ doorHeight: 3751 })).toThrow("doorHeight can be 2100 to 3750 mm");
  no(lofted({ doorHeight: 2751 })).toThrow("doorHeight can be 2100 to 2750 mm");
  no({ ...room({ doorWidth: 2000 }), type: "floor" }).toThrow("need a room");
  // Wider than its wall: straight, on the short side, traced, and traced with sharp corners.
  no(room({ w: 5000, doorWidth: 4101 })).toThrow("doorWidth can be 1000 to 4100 mm on this wall");
  expect(build(room({ w: 5000, doorWidth: 4100 })).blocks[0]!.doorWidth).toBe(4100);
  no(room({ d: 4000, door: "+X", doorWidth: 3101 })).toThrow("doorWidth can be 1000 to 3100 mm on this wall");
  const short = (doorWidth?: number) => traced({ sketch: { points: plan.map(([x, z]): Point => [Math.round(x * 5 / 9), z]), entrance: 0 }, w: 5000, doorWidth });
  no(short(4300)).toThrow("doorWidth can be 1000 to 4100 mm on this wall");
  expect(build(short(4100)).blocks[0]!.doorWidth).toBe(4100);
  // A wall that just holds the standard door holds a narrower one, too.
  const tight = (doorWidth?: number): Block => room({ w: 4000, doorWidth, sketch: { points: [[1000, 0], [2900, 0], [4000, 7000], [0, 7000]], entrance: 0 } });
  for (const size of [undefined, 1500, 1000]) no(tight(size)).not.toThrow();
  no(tight(1600)).toThrow("doorWidth can be 1000 to 1500 mm on this wall");
  // The walls of a sharp corner run into this one, so it holds less than its length says (5100).
  const sharp = (doorWidth: number) => room({ w: 6000, d: 5300, doorWidth, sketch: { points: [[0, 0], [6000, 0], [0, 5300]], entrance: 0 } });
  no(sharp(5000)).toThrow("doorWidth can be 1000 to 4934 mm on this wall");
  no(sharp(4934)).not.toThrow();
});

for (const [name, make] of [["plain", room], ["dressed", (m: Partial<Block>) => room({ roof: true, trim: true, windows: true, profile: "timber", ...m })], ["traced", traced],
  ["traced and dressed", (m: Partial<Block>) => traced({ roof: true, trim: true, windows: true, profile: "civic", ...m })], ["upper floor", lofted],
  ["upper floor with windows", (m: Partial<Block>) => lofted({ windows: true, trim: true, ...m })]] as [string, (more?: Partial<Block>) => Block][])
  it("lets somebody 0.6 m wide through at the edge of a 3 m door, and somebody tall under a high one: " + name, () => {
    const wide = make({ doorWidth: 3000 }), high = make({ doorHeight: 2700 });
    for (const beside of [-1200, 0, 1200]) expect(through(wide, beside), "wide " + beside).toBe(true);
    for (const beside of [-1600, 1600]) expect(through(wide, beside), "beside " + beside).toBe(false);
    expect(through(make(), 1200)).toBe(false);
    expect([through(high, 0, 2.5), through(wide, 0, 2.5), through(make(), 0, 2.5)]).toEqual([true, false, false]);
  });

it("turns with the door and the building", () => {
  for (const door of faces) for (const frame of [undefined, { angle: 3710, x: 1400, z: -1600 }])
    for (const beside of [-1200, 1200]) expect(through(room({ door, frame, doorWidth: 3000 }), beside), door).toBe(true);
});

it("reaches the stairs along the whole door, and nothing may stand on them", () => {
  for (const b of [room({ steps: 1200, doorWidth: 3000 }), traced({ steps: 1200, doorWidth: 3000 }), lofted({ steps: 1200, doorWidth: 3000 })]) {
    const s = build(b), m = model(s), across = (b.sketch ? -1 : 1);
    for (const beside of [-1.6, -1.2, 1.2, 1.6]) {
      let y = 4;
      for (let i = 0; i <= 60; i++) {
        const p = outside(b, -300 + i * 50), next = m.floor(p.x + beside * (i < 6 ? .75 : 1), p.z, y + .501, 2.8)!;
        expect(Math.abs(next - y)).toBeLessThan(.21);
        y = next;
      }
      expect(y).toBeCloseTo(2.8);
    }
    // A post beside the standard stairs is in the way of the wide ones.
    const at = outside(b, 200), post: Block = { type: "wall", x: at.x * 1000 + 1200, y: 3000, z: at.z * 1000 + across * 100 - 100, w: 200, d: 200, h: 2500, thickness: 200, finish: "gray" };
    expect(() => validateClearance({ ...s, blocks: [s.blocks[0]!, post] })).toThrow("Keep entrances and stairs clear");
    expect(() => validateClearance({ ...s, blocks: [{ ...s.blocks[0]!, doorWidth: undefined }, post] })).not.toThrow();
  }
  no(room({ x: 23000, z: 25000, d: 5000, door: "+X", steps: 100 })).toThrow("Keep the stairs inside the map");
});

it("keeps 45 cm between the entrance and an opening beside it", () => {
  const beside = (offset: number, make = room) => make({ doorWidth: 3000, openings: [{ wall: make === room ? "+Z" : 0, offset, width: 1000, sill: 900, height: 1200 }] });
  for (const make of [room, traced]) {
    no(beside(2450, make)).not.toThrow();
    no(beside(2449, make)).toThrow(`Opening 1 on wall ${make === room ? "+Z" : 1} is too close to the entrance, which keeps the middle 3 m of its wall and 45 cm beside it.`);
    const b = make({ doorWidth: 3000 });
    placeOpening(b, make === room ? "+Z" : 0, false);
    expect(Math.abs(b.openings![0]!.offset) - b.openings![0]!.width / 2).toBeGreaterThanOrEqual(1950);
    no(b).not.toThrow();
  }
});

it("names the entrance where a short traced wall holds only that", () => {
  // 2.2 m: enough for the door, but not for the frame at both ends that an opening on the same wall asks for.
  const short = (offset: number) => room({ w: 4000, sketch: { points: [[1000, 0], [3200, 0], [4000, 7000], [0, 7000]], entrance: 0 }, openings: [{ wall: 0, offset, width: 500, sill: 900, height: 1200 }] });
  no({ ...short(0), openings: undefined }).not.toThrow();
  for (const offset of [-400, 0, 400]) no(short(offset)).toThrow("The entrance on wall 1 keeps the middle 1.5 m of its wall, and that leaves no room for an opening beside it.");
});

it("leaves the trim around the opening, not in it", () => {
  for (const profile of ["timber", "tower", "hull", "civic"] as const) {
    const b = room({ trim: true, windows: true, roof: true, profile, doorWidth: 4000, doorHeight: 3000 });
    const inside = (x: number, w: number, y: number, h: number) => x < 6500 && x + w > 2500 && y < 7000 && y + h > 4000;
    expect(architecture(b).filter((p) => p.z + p.d > 6800 && p.z > 6000 && inside(p.x, p.w, p.y, p.h)), profile).toEqual([]);
    expect(solids(traced({ ...b, sketch: traced().sketch })).filter((p) => { const xs = p.rim.map((q) => q[0]), zs = p.rim.map((q) => q[1]);
      return Math.min(...zs) < 100 && Math.max(...zs) <= 100 && inside(Math.min(...xs), Math.max(...xs) - Math.min(...xs), p.bottom, p.top - p.bottom); }), profile).toEqual([]);
  }
});

it("keeps the passage between two joined rooms, and a new wing starts with a standard entrance", () => {
  const joined = (more: Partial<Block>) => {
    const s = build(room({ door: "+X", ...more }), room({ x: 9000 }));
    toggleConnection(s, 0, "+X");
    return layout(s);
  };
  const wide = joined({ doorWidth: 3000, doorHeight: 3000 }), m = model(wide);
  expect(architecture(wide.blocks[0]!, { "+X": 3500 })).toEqual(architecture(joined({}).blocks[0]!, { "+X": 3500 }));
  expect([m.clear(8.9, 4, 3.5, 1.7), m.clear(8.9, 4, 4.7, 1.7)]).toEqual([true, false]);
  const s = build(room({ doorWidth: 3000, doorHeight: 3000 }));
  extendRoom(s, 0, "+X", 4000);
  expect(entrance(s.blocks[1]!)).toEqual({ width: 1500, height: 2200 });
  expect(entrance(s.blocks[0]!)).toEqual({ width: 3000, height: 3000 });
});

it("asks for room between the windows of an upper floor, only where it has windows", () => {
  no(lofted({ windows: true, doorWidth: 6000 })).toThrow("doorWidth can be 1000 to 5200 mm between these windows");
  expect(() => build(lofted({ windows: true, doorWidth: 6000 }))).toThrow("The entrance is too wide to stand between these windows. Make the windows narrower or the wall longer.");
  no(lofted({ windows: true, doorWidth: 5200 })).not.toThrow();
  no(lofted({ doorWidth: 6000 })).not.toThrow();
  // The windows upstairs stay above those beside the door.
  const above = architecture(lofted({ windows: true, doorWidth: 3000 })).filter((p) => p.z === 8800 && p.w === 1200);
  expect(new Set(above.map((p) => p.x)).size).toBe(2);
});

it("finds the wall for a path by the size of its door", () => {
  const path = footprint("floor", [4.5, 4, 7], [4.5, 4, 12], 500, 200, 200, "gray"), wall = { ...path, type: "wall" as const, x: 5500, z: 7300, w: 500, d: 500, y: 4000, h: 2000 };
  const floor = { ...path, x: 3500, w: 2000, y: 3900, h: 100 };
  expect(approach(room(), [floor, wall])).toBe("+Z");
  expect(approach(room({ doorWidth: 3000 }), [floor, wall])).toBeUndefined();
  const trail: Block = { ...floor, x: 9000, z: 2400, w: 3000, d: 200, y: 3840, h: 200, sketch: { points: [[0, 100], [3000, 100]], width: 400 } };
  const narrow = traced({ sketch: { points: plan, entrance: 0 } });
  expect(pathDoor(narrow, [{ ...trail, y: 3800 }])).toBe(1);
  expect(pathDoor({ ...narrow, doorWidth: 4500 }, [{ ...trail, y: 3800 }])).toBeUndefined();
});

it("draws the mark on the floor as wide as the door", () => {
  const b = model(build()) as unknown as { showOpening(b: Block): void; threshold: { scale: { x: number; z: number } }; opening: { scale: { x: number; y: number; z: number }; position: { y: number } } };
  b.showOpening(room({ doorWidth: 3000, doorHeight: 2600 }));
  expect([b.threshold.scale.x, b.opening.scale.x, b.opening.scale.y, b.opening.position.y]).toEqual([3, 3, 2.6, 5.3]);
  b.showOpening(room({ door: "+X" }));
  expect([b.threshold.scale.x, b.threshold.scale.z, b.opening.scale.z, b.opening.scale.y]).toEqual([1.2, 1.5, 1.5, 2.2]);
});

it("opens the entrance controls after the reader release", () => expect(entranceSizes.open).toBe(true));
