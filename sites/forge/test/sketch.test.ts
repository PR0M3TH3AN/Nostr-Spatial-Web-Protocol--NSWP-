import { it, expect } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Alignment } from "../src/alignment.js";
import { freeWall, rotate, toPlan } from "../src/voxel/frame.js";
import { thumbnail } from "../src/library.js";
import { contains, pathDoor, fitTrail, knots, MAX_KNOTS, rail, reshape, solids, trace, type Point } from "../src/voxel/sketch.js";
import { approach, footprint, layout, studio, type Block } from "../src/voxel/studio.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { toggleConnection, validateClearance } from "../src/voxel/architecture.js";

const plan: Point[] = [
  [0, 0],
  [8000, 0],
  [8000, 3000],
  [4000, 3000],
  [4000, 6000],
  [0, 6000],
];
const arc: Point[] = [
  [-6000, 0],
  [-3000, 4000],
  [0, 5000],
  [3000, 4000],
  [6000, 0],
];
const make = (type: Parameters<typeof trace>[0], p: Point[] = plan) => trace(type, p, 4000, 3000, 200, "orange", 1600);
const data = (...blocks: Block[]) => layout({ ...studio(), blocks });
function model(...blocks: Block[]) {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.apply(data(...blocks));
  return b;
}
const down = new Vector3(0, -1, 0);
const aim = (b: Blockout, x: number, z: number, landing = false) => b.aim(new Vector3(x, 12, z), down, null, landing);

it("keeps the empty notch of a concave floor empty in rendering, picking and walking in either winding", () => {
  for (const pts of [plan, plan.slice().reverse()]) {
    const b = model(make("floor", pts));
    expect(aim(b, 6, 4)).toBeNull();
    expect(aim(b, 3, 4, true)?.y).toBeCloseTo(4.2);
    expect(b.floor(6, 4, 4.5, 4)).toBe(4);
    expect(b.floor(3, 4, 4.5, 4)).toBeCloseTo(4.2);
    expect(b.clear(6, 4, 4, 1.7)).toBe(true);
    expect(b.clear(3, 4, 4, 1.7)).toBe(false);
    expect(b.clear(3, 4.2, 4, 1.7)).toBe(true);
  }
});

it("preserves a two-way entrance and solid jambs after rotating a traced room", async () => {
  const s = data(make("room"));
  rotate(s, 0, 2317);
  const r = normalize({ seed: 1, studio: s });
  const reopened = normalize(JSON.parse(JSON.stringify(r)));
  expect(await stateRoot(reopened)).toBe(await stateRoot(r));
  const room = reopened.studio!.blocks[0];
  const b = model(room);
  for (let z = -900; z <= 900; z += 50) {
    const door = toPlan(room.frame, 4000, z);
    expect(b.clear(door.x / 1000, 4.05, door.z / 1000, 1.7)).toBe(true);
  }
  const jamb = toPlan(room.frame, 2500, 0);
  expect(b.clear(jamb.x / 1000, 4.05, jamb.z / 1000, 1.7)).toBe(false);
  expect(aim(b, jamb.x / 1000, jamb.z / 1000, true)).toBeNull();
  expect(aim(b, jamb.x / 1000, jamb.z / 1000)?.y).toBeCloseTo(7.05);
});

it("draws a curved solid away from its chord and leaves no gaps along its arc", () => {
  const w = make("wall", arc),
    b = model(w);
  expect(b.clear(0, 4, 0, 1.7)).toBe(true);
  expect(aim(b, 0, 0)).toBeNull();
  for (const [x, z] of rail(w)) expect(b.clear(x / 1000, 4, z / 1000, 1.7)).toBe(false);
  expect(b.sketches.mesh.geometry.drawRange.count).toBeGreaterThan(60);
  const s = data(w);
  expect(s.blocks).toHaveLength(1);
  expect(s.blocks[0].sketch!.points).toHaveLength(5);
});

it("snap keeps the centre of a freehand path smooth and combines a full stroke into one brush", () => {
  const b = model();
  b.tool = "path";
  b.begin(new Vector3(-6, 4, 0));
  for (let i = 1; i <= 600; i++) b.move(new Vector3(-6 + i / 50, 4, Math.sin((Math.PI * i) / 600) * 4));
  expect(b.state.blocks).toHaveLength(0);
  const s = b.finishDrag();
  expect(s.blocks).toHaveLength(1);
  const p = s.blocks[0];
  expect(knots(p)[0]).toEqual([-6000, 0]);
  expect(knots(p).at(-1)).toEqual([6000, 0]);
  expect(p.sketch!.points.length).toBeLessThanOrEqual(MAX_KNOTS);
  expect(rail(p).length).toBeLessThan(160);
  expect(p.sketch!.width).toBe(1600);
});

it("fits a trail to sloped terrain once, with shared heights for landing, collision and the visible top", async () => {
  const p = make("path", [
    [-5000, 0],
    [5000, 0],
  ]);
  fitTrail(p, (x) => 4000 + x * 0.2);
  const r = normalize({ seed: 1, studio: data(p) });
  const restored = normalize(JSON.parse(JSON.stringify(r)));
  expect(await stateRoot(restored)).toBe(await stateRoot(r));
  const b = model(restored.studio!.blocks[0]);
  for (let i = -48; i <= 48; i++) {
    const x = i / 10,
      y = 4.04 + 0.2 * x;
    expect(aim(b, x, 0, true)?.y).toBeCloseTo(y, 2);
    const feet = b.floor(x, 0, y + 0.5, y - 0.04)!;
    expect(Math.abs(feet - y)).toBeLessThan(0.05);
    expect(b.clear(x, feet, 0, 1.7)).toBe(true);
  }
  expect(aim(b, 0, 1)).toBeNull();
  expect(b.floor(0, 1.5, 5, 4)).toBe(4);
});

it("reshapes point zero, restores the original after cancel and releases as one edit", () => {
  const p = make("floor");
  const b = model(p);
  b.tool = "select";
  b.free = true;
  b.pick = { index: 0, light: false };
  b.highlight();
  for (const cancel of [true, false]) {
    expect(b.begin(aim(b, 0, 0)!)).toBe(true);
    b.move(aim(b, -1.25, -0.125)!);
    expect(b.state.blocks[0]).toEqual(p);
    if (cancel) {
      b.cancel();
      expect(aim(b, -1, -0.1)).toBeNull();
    } else {
      const q = b.finishDrag().blocks[0];
      expect(knots(q)[0]).toEqual([-1250, -125]);
      expect(knots(q).slice(1)).toEqual(plan.slice(1));
    }
  }
});

it("uses exact off-grid ends only when the author chooses Magnet and ignores remote guides", () => {
  const w = freeWall([-4, 4, 0], [0.127, 4, 0], 3000, 200, "orange");
  const a = new Alignment();
  a.rebuild([w]);
  expect(a.find(131, 10, 4000, 1)?.name).toBe("End");
  expect(a.find(131, 10, 4000, 1, 0)).toBeUndefined();
  expect(a.find(-2000, 35, 4000, 1)?.name).toBe("Edge");
  expect(a.find(1000, 1400, 4000, 0.006)).toBeUndefined();
  a.mode = "Off";
  expect(a.find(131, 10, 4000, 1)).toBeUndefined();
  for (const mode of ["Hints", "Magnet"] as const) {
    const b = model(w);
    b.tool = "wall";
    b.free = true;
    b.tracing = true;
    b.alignment.mode = mode;
    b.begin(new Vector3(0.14, 4, 0.01));
    b.move(new Vector3(3, 4, 1));
    const s = b.finishDrag();
    expect(knots(s.blocks[1])[0]).toEqual(mode === "Magnet" ? [127, 0] : [140, 10]);
    expect(b.alignment.mesh.visible).toBe(false);
  }
});

it("rejects degenerate outlines, invalid imports, over-budget traces and obstructions without filling the envelope", () => {
  for (const bad of [
    make("floor", [
      [0, 0],
      [5000, 5000],
      [0, 5000],
      [5000, 0],
    ]),
    make("floor", [
      [0, 0],
      [5000, 0],
      [1000, 0],
      [0, 5000],
    ]),
    make("wall", [
      [0, 0],
      [0, 0],
    ]),
    make("path", [
      [0, 0],
      [32000, 32000],
    ]),
    make(
      "floor",
      Array.from({ length: 25 }, (_, i) => [i * 100, 300 * i]),
    ),
    {
      ...make("floor"),
      sketch: {
        points: [
          [0, 0],
          [123, 0.5],
          [0, 20],
        ],
      },
    },
    { ...make("floor"), w: 333 },
    { ...make("path", arc), sketch: { points: arc, width: 99000 } },
    { ...make("room"), roof: true },
    { ...make("room"), sketch: { points: plan, entrance: 47 } },
  ])
    expect(() => data(bad as Block)).toThrow();
  const rect = (x: number) => footprint("room", [x, 4, 0], [x + 6, 4, 5], 500, 3000, 200, "gray");
  const s = data(rect(0), rect(6));
  toggleConnection(s, 0, "+X");
  s.blocks.push(
    make("wall", [
      [5000, 0],
      [6000, 2500],
      [7000, 5000],
    ]),
  );
  expect(() => validateClearance(s)).toThrow();
  const p = make("path", arc);
  expect(reshape(p, knots(p), 2000).sketch!.width).toBe(2000);
  expect(solids(p).every((s) => contains(s.rim, ...s.rim[0], 1))).toBe(true);
});

it("suggests a matching path entrance, skips ambiguity and marks a door in Magnet", () => {
  const a = make("path", [
    [8000, 1500],
    [12500, 1500],
  ]);
  const b = make("path", [
    [-4500, 3000],
    [0, 3000],
  ]);
  const room = make("room");
  expect(pathDoor(room, [a])).toBe(1);
  expect(pathDoor(room, [b, a])).toBeUndefined();
  const rect = footprint("room", [0, 4, 0], [8, 4, 3], 500, 3000, 200, "orange");
  expect(approach(rect, [a])).toBe("+X");
  rect.door = "+X";
  const g = new Alignment();
  g.mode = "Magnet";
  g.rebuild([rect]);
  expect(g.find(8000, 1503, 4000, 1)).toMatchObject({ name: "Door", x: 8000, z: 1500 });
});

it("keeps empty space inside the thumbnail envelope and leaves old saves unchanged", () => {
  const b = make(
    "floor",
    plan.map(([x, z]) => [x * 3, z * 3]),
  );
  const r = normalize({ seed: 7, studio: data(b) });
  const pixels = atob(thumbnail([], r));
  expect(pixels.charCodeAt(8 * 12 + 6)).toBe(255);
  expect(pixels.charCodeAt(8 * 12 + 9)).toBe(0);
  const orig = footprint("wall", [0, 4, 0], [4, 4, 0], 500, 3000, 200, "gray");
  expect(data(orig).blocks[0]).toEqual(orig);
});
