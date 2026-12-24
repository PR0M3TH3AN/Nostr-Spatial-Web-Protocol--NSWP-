import { expect, test } from "vitest";
import { architecture, extendRoom } from "../src/voxel/architecture.js";
import { bay, clipCorner } from "../src/voxel/face-edit.js";
import { normalize, newRecipe, recipeText } from "../src/voxel/recipe.js";
import { solids } from "../src/voxel/sketch.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";

const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 0, y: 1000, z: 0, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", ...more });
const world = (...blocks: Block[]) => ({ ...newRecipe(1), studio: { ...studio(), blocks } });
/** Is something solid at this height (mm above the floor) over this point of the room's plan? */
const stands = (b: Block, x: number, z: number, y = 2600) => b.sketch
  ? solids(b).some((p) => p.role !== "trim" && p.role !== "band" && p.bottom <= b.y + y && p.top > b.y + y && inside(p.rim, x, z))
  : architecture(b).some((p) => !p.detail && p.x <= x && p.x + p.w >= x && p.z <= z && p.z + p.d >= z && p.y <= b.y + y && p.y + p.h > b.y + y);
const inside = (rim: [number, number][], x: number, z: number) => {
  let hit = false;
  rim.forEach(([a, b], i) => { const [c, d] = rim[(i + 1) % rim.length]!; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) hit = !hit; });
  return hit;
};
const middles = { "-Z": [3000, 100], "+X": [5900, 2500], "+Z": [3000, 4900], "-X": [100, 2500] } as const;

test("a room without a missing wall is written as before; one with it asks for format 20", () => {
  const plain = normalize(world(room()));
  expect(plain.format).toBeUndefined();
  expect(recipeText(plain)).not.toContain("gone");
  const open = normalize(world(room({ gone: ["+X", "-Z"] })));
  expect(open.format).toBe(20);
  expect(open.studio!.blocks[0]!.gone).toEqual(["-Z", "+X"]);
  expect(recipeText(normalize(JSON.parse(recipeText(open))))).toBe(recipeText(open));
});

test("only a wall that can go may be gone", () => {
  const no = (b: Block) => expect(() => normalize(world(b)));
  no(room({ gone: [] })).toThrow("walls taken out");
  no(room({ gone: ["-Z", "-Z"] })).toThrow("Unknown wall");
  no(room({ gone: [0] })).toThrow("Unknown wall");
  no(room({ gone: ["-Z", "+X", "+Z", "-X"] })).toThrow("at least one wall");
  no(room({ gone: ["-Z"], openings: [{ wall: "-Z", offset: 0, width: 1200, sill: 900, height: 1200 }] })).toThrow("no openings");
  no({ ...room({ gone: ["-Z"] }), type: "wall" }).toThrow("Only a room");
});

for (const dress of [{}, { roof: true, trim: true, windows: true, profile: "timber" }] as Partial<Block>[])
  test("the missing wall is open, the others stand: " + (dress.roof ? "dressed" : "plain"), () => {
    for (const side of Object.keys(middles) as (keyof typeof middles)[]) {
      const b = layout({ ...studio(), blocks: [room({ ...dress, gone: [side] })] }).blocks[0]!;
      for (const other of Object.keys(middles) as (keyof typeof middles)[])
        expect(stands(b, ...middles[other]), side + " gone, " + other).toBe(other !== side);
      // Nor is any of its trim left hanging in the air: nothing at all on the middle metre of its line, inside or out.
      const [x, z] = middles[side], hung = architecture(b).filter((p) => p.y >= b.y && p.y < b.y + b.h &&
        p.x < x + 500 && p.x + p.w > x - 500 && p.z < z + 500 && p.z + p.d > z - 500);
      expect(hung, side).toEqual([]);
    }
  });

test("the walls beside a missing Z wall reach the edge of the floor", () => {
  const b = room({ gone: ["-Z"] });
  expect([stands(b, 100, 50), stands(b, 5900, 50), stands(b, 3000, 50)]).toEqual([true, true, false]);
});

test("a front wall that is gone leaves its stairs", () => {
  const parts = architecture(room({ steps: 900, gone: ["+Z"] }));
  expect(parts.filter((p) => p.support).length).toBeGreaterThan(1);
  expect(stands(room({ steps: 900, gone: ["+Z"] }), 3000, 4900)).toBe(false);
});

test("a cut corner and a bay carry the missing wall to its new number", () => {
  const cut = clipCorner(room({ gone: ["+Z"] }), 1, 1000);
  expect(cut.gone).toEqual([3]);
  const b = layout({ ...studio(), blocks: [cut] }).blocks[0]!;
  expect([stands(b, 3000, 4900), stands(b, 100, 2500), stands(b, 2500, 100)]).toEqual([false, true, true]);
  expect(bay(room({ gone: ["-Z"] }), 2, 2000, 1000).gone).toEqual([0]);
  expect(() => bay(room({ gone: ["-Z"] }), 0, 2000, 1000)).toThrow("still there");
});

test("a new wing has all its walls, and none is added where the wall is gone", () => {
  const s = layout({ ...studio(), blocks: [room({ gone: ["-Z"] })] });
  expect(() => extendRoom(s, 0, "-Z", 4000)).toThrow("still has its wall");
  extendRoom(s, 0, "+X", 4000);
  expect(s.blocks[1]!.gone).toBeUndefined();
  expect(s.blocks[0]!.gone).toEqual(["-Z"]);
});
