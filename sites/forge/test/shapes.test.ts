import { readdirSync, readFileSync } from "node:fs";
import { crosses, panels } from "../src/solid-panels.js";
import { RippleWalls } from "../src/ripple-walls.js";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Group, Box3, MeshBasicMaterial, Scene, Vector3 } from "three";
import { Blockout } from "../src/blockout.js";
import { Contacts } from "../src/contact.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { boxesOf, wayOut } from "../src/landing-job.js";
import { clearance } from "../src/region-cover.js";
import { roomOpenings } from "../src/room-sight.js";
import { surfaces } from "../src/room-atmosphere.js";
import { architecture, chipsOf, forShade, hulls, isBox, type ShapePart } from "../src/voxel/architecture.js";
import { rimOf, type FaceCut, type OutlineCut, type RoundCut } from "../src/voxel/face-cuts.js";
import { toppedRim } from "../src/voxel/openings.js";
import { formatNeeded, normalize, READS, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { Rows, askRows, rowsAtMost } from "../src/voxel/skin-rows.js";
import { archIn, circleIn } from "../src/voxel/shape-dots.js";
import { chips, inWay, struck, topped, turning, type Shape } from "../src/voxel/shapes.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";

const arch = (more: Partial<RoundCut> = {}): RoundCut => ({ on: "-Z", kind: "arch", at: [2200, 0], size: [1600, 2300], sides: 24, depth: -200, v: 1, top: "round", rise: 800, ...more });
const circle = (more: Partial<RoundCut> = {}): RoundCut => ({ on: "-Z", kind: "circle", at: [2200, 800], size: [1200, 1200], sides: 32, depth: -200, v: 1, ...more });
const slanted = (more: Partial<OutlineCut> = {}): OutlineCut => ({ on: "-Z", points: [[2000, 500], [4000, 500], [3000, 2500]], depth: -200, v: 1, ...more });
const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 0, y: 1000, z: 0, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", roof: true, roofStyle: "flat", ...more });
const state = (more: Partial<Block> = {}) => layout({ ...studio(), blocks: [room(more)] });
function build(more: Partial<Block>) {
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  b.apply(state(more));
  return b;
}
const shapes = (more: Partial<Block>) => architecture(room(more)).filter((p): p is ShapePart => !isBox(p));
const north = new Vector3(0, 0, -1);

/** How much of an upright line in the wall is solid, in mm. */
const filled = (s: Shape, x: number, z: number, step = 5) => { let n = 0; for (let y = 1000 + step / 2; y < 4000; y += step) if (inWay(s, x, z, y - .01, y + .01, .01)) n += step; return n; };

it("a round arch is half a circle, and part of one where it is low", () => {
  const half = topped([0, 0], [1600, 2300], "round", 800, 24), low = topped([0, 0], [1600, 2300], "round", 300, 24);
  expect(half.points).toContainEqual([800, 2300]);
  for (const [x, y] of half.points.filter((_, i) => i > 1)) expect(Math.hypot(x - 800, y - 1500)).toBeCloseTo(800, -1);
  const r = (800 ** 2 + 300 ** 2) / 600;
  for (const [x, y] of low.points.filter((_, i) => i > 1)) expect(Math.abs(Math.hypot(x - 800, y - (2300 - r)) - r)).toBeLessThan(1.5);
});
it("a pointed arch comes to a point, however high it rises", () => {
  for (const rise of [300, 800, 1386, 2000]) {
    const { points } = topped([0, 0], [1600, 2300], "pointed", rise, 24), top = points.findIndex(([, y]) => y === 2300);
    expect(points[top]).toEqual([800, 2300]);
    const [a, b] = [points[top - 1]!, points[top + 1]!];
    expect((2300 - a[1]) / (a[0] - 800)).toBeGreaterThan(.1);
    expect(points.every(([, y]) => y <= 2300)).toBe(true);
    expect(a[0] - 800).toBe(800 - b[0]);
  }
});
it("the wall around an arch and the arch together fill its box", () => {
  const [{ shape }] = shapes({ cuts: [arch()] }) as [ShapePart];
  for (const u of [2230, 2400, 2700, 3000, 3500, 3790]) {
    const curve = 1500 + Math.sqrt(Math.max(0, 800 ** 2 - (u - 3000) ** 2));
    expect(Math.abs(filled(shape, u, 100) - (2300 - curve))).toBeLessThan(20);
  }
  expect(shape.box).toEqual({ x: 2200, y: 1000, z: 0, w: 1600, h: 2300, d: 200 });
});

it("one walks through an arch, and its shoulders stop who is too tall for them", () => {
  const b = build({ cuts: [arch()] });
  for (let z = -.6; z < .8; z += .1) expect(b.clear(3, 1, z, 1.75)).toBe(true);
  // 7 cm from the jamb it is 1.83 m high.
  expect(b.clear(2.5, 1, .1, 1.75)).toBe(false);
  expect(b.clear(2.5, 1, .1, 1.6)).toBe(true);
  expect(b.clear(2.3, 1, .1, 1.2)).toBe(false);
});
it("a shot flies under the curve and is stopped where the wall is", () => {
  const b = build({ cuts: [arch()] }), aim = (x: number, y: number) => b.aim(new Vector3(x, y, 2), north, null, false);
  expect(aim(3, 3.2)).toBeNull();
  expect(aim(2.35, 3.2)!.z).toBeCloseTo(.2);
  expect(aim(2.35, 2.2)).toBeNull();
  expect(b.obstructed(new Vector3(3, 3.1, 1), new Vector3(3, 3.1, -1))).toBe(false);
  expect(b.obstructed(new Vector3(2.35, 3.2, 1), new Vector3(2.35, 3.2, -1))).toBe(true);
  expect(b.holds(new Vector3(2.35, 3.2, .1), 0)).toBe(true);
  expect(b.holds(new Vector3(3, 3.1, .1), 0)).toBe(false);
});
it("a ball meets the slope of the curve, not a step", () => {
  const [{ shape }] = shapes({ cuts: [arch()] }) as [ShapePart];
  const hit = struck(shape, [2500, 2600, 100], [-1, 1, 0])!;
  expect(hit.normal[0]).toBeGreaterThan(.4);
  expect(hit.normal[1]).toBeLessThan(-.4);
});
it.each([0, 3000])("walls, shots and plants agree at a room turned by %i", (angle) => {
  const more = { cuts: [arch(), circle({ on: "+X", at: [1500, 900] })], ...(angle ? { frame: { angle, x: 3000, z: 2500 } } : {}) }, s = state(more), b = build(more), plants = clearance(s);
  const page: number[] = [], worker: number[] = [], row = (list: number[]) => (p: Vector3, q: Vector3) => { list.push(...p.toArray(), ...q.toArray()); };
  b.fixedShapes(row(page), forShade);
  clearance(s, { add: row(worker) } as never);
  expect(worker).toHaveLength(page.length);
  worker.forEach((n, i) => { expect(n).toBeCloseTo(page[i]!, 9); });
  let blocked = 0;
  for (let x = -1; x < 7; x += .13) for (const z of [-.3, -.1, .05, .1, .3, .5]) for (const h of [.4, 1.2, 1.75]) {
    const here = b.clear(x, 1, z, h);
    expect(plants(x, 1, z, h)).toBe(here);
    blocked += Number(!here);
  }
  expect(blocked).toBeGreaterThan(20);
});
it("one stands on what was pulled out of the wall, and slides off what is too steep", () => {
  const b = build({ cuts: [slanted({ points: [[1500, 0], [4500, 0], [4500, 200], [1500, 1400]], depth: 800 })] });
  expect(b.floor(4.4, .6, 2.6, 0)).toBeGreaterThan(1.19);
  expect(b.floor(3, .6, 2.6, 0)!).toBeGreaterThan(b.floor(4.4, .6, 2.6, 0)! + .4);
  expect(b.clear(3, b.floor(3, .6, 2.6, 0)!, .6, 1.2)).toBe(true);
  const steep = build({ cuts: [slanted({ points: [[2500, 0], [3500, 0], [3000, 2000]], depth: 800 })] });
  expect(steep.floor(3.2, .6, 3.5, 0)).toBe(1);
  expect(steep.clear(3.2, 1, .6, 1.75)).toBe(false);
});
it("a round hole in the floor lets one through, and its rim holds", () => {
  const b = build({ cuts: [circle({ on: "floor", at: [2000, 1500], size: [2000, 2000] })] });
  expect(b.floor(3, 2.5, 2, 0)).toBe(0);
  // The corner of its box is still floor.
  expect(b.floor(2.15, 1.65, 2, 0)).toBe(1);
});
it("a round hole in the roof shows the sky, and hides with the roof", () => {
  const b = build({ cuts: [circle({ on: "ceiling", at: [2000, 1500], size: [2000, 2000], depth: -180 })] }), up = new Vector3(0, 1, 0);
  expect(b.aim(new Vector3(3, 2, 2.5), up, null, false)).toBeNull();
  expect(b.aim(new Vector3(2.15, 2, 1.65), up, null, false)!.y).toBeCloseTo(4);
  b.cutaway(true);
  expect(b.aim(new Vector3(2.15, 2, 1.65), up, null, false)).toBeNull();
});

it("an edge that bends stays within the face and never crosses itself", () => {
  const bent = slanted({ points: [[2000, 500], [4000, 500], [4000, 1500], [2000, 1500]], bends: [[2, 600]] });
  const rim = rimOf(state({ cuts: [bent] }).blocks[0]!.cuts![0]!);
  expect(Math.max(...rim.points.map((p) => p[1]))).toBe(2100);
  expect(Math.min(...rimOf({ ...bent, bends: [[2, -600]] }).points.slice(3, 14).map((p) => p[1]))).toBe(900);
  // The same bend goes outward whichever way the outline was drawn.
  expect(Math.max(...rimOf({ ...bent, points: bent.points.slice().reverse(), bends: [[0, 600]] }).points.map((p) => p[1]))).toBe(2100);
  expect(turning(rim.points)).toBeGreaterThan(0);
  expect(() => state({ cuts: [{ ...bent, bends: [[2, 1100]] }] })).toThrow(/half a circle/);
  expect(() => state({ cuts: [{ ...bent, points: bent.points.map(([x, y]) => [x, y + 900]), bends: [[2, 900]] }] })).toThrow(/inside the face/);
  expect(() => state({ cuts: [{ ...bent, bends: [[2, -1000]] }] })).toThrow(/cross/);
});
it("doors and windows have round tops", () => {
  const b = build({ door: "-Z", doorTop: "round", openings: [{ wall: "+X", offset: 0, width: 1200, sill: 900, height: 1200, top: "circle" }] });
  expect(b.clear(3, 1, .1, 1.75)).toBe(true);
  expect(b.aim(new Vector3(2.3, 3.15, 2), north, null, false)!.z).toBeCloseTo(.2);
  expect(b.aim(new Vector3(3, 3.15, 2), north, null, false)).toBeNull();
  const east = new Vector3(1, 0, 0);
  expect(b.aim(new Vector3(3, 2.5, 2.5), east, null, false)).toBeNull();
  expect(b.aim(new Vector3(3, 1.95, 1.95), east, null, false)!.x).toBeCloseTo(5.8);
});
it("trim and inside frames follow the curve and stop nobody", () => {
  const more: Partial<Block> = { door: "-Z", doorTop: "pointed", trim: true, fittings: ["frames"], openings: [{ wall: "+X", offset: 0, width: 1200, sill: 900, height: 1200, top: "circle" }] };
  const all = shapes(more), trims = all.filter((p) => p.detail);
  expect(trims.filter((p) => p.fitting)).toHaveLength(4);
  expect(trims).toHaveLength(6);
  const [round] = trims.filter((p) => p.on === "+X" && p.fitting), middle = [2500, 2500];
  for (const { rim } of round!.shape.sides) for (const [, y, z] of rim) {
    const off = Math.hypot(z - middle[0]!, y - middle[1]!);
    expect(off).toBeGreaterThan(590); expect(off).toBeLessThan(720);
  }
  expect(build(more).clear(3, 1, .1, 1.75)).toBe(true);
});

it("52 is needed only for these, read back the same, and undone to the byte", async () => {
  const plain = normalize({ seed: 8, studio: state() });
  for (const more of [{ cuts: [arch()] }, { cuts: [circle()] }, { cuts: [slanted()] }, { cuts: [arch({ skins: [{ on: "sides", finish: "cobble", x: 40 }, { on: "front", finish: "orange", pattern: "brick" }], depth: 300 })] },
    { doorTop: "round" as const }, { openings: [{ wall: "+X" as const, offset: 0, width: 1200, sill: 900, height: 1200, top: "pointed" as const, rise: 500 }] }]) {
    const r = normalize({ seed: 8, studio: state(more) });
    expect(r.format).toBe(52);
    const again = normalize(JSON.parse(recipeText(r)));
    expect(await stateRoot(again)).toBe(await stateRoot(r));
    const d = difference(plain.studio!, r.studio!);
    expect(JSON.stringify(d).length).toBeLessThan(3200);
    const there = applyEdit(plain, d);
    expect(recipeText(applyEdit(there, difference(there.studio!, plain.studio!)))).toBe(recipeText(plain));
  }
  expect(formatNeeded(state({ cuts: [{ on: "-Z", depth: -200, points: [[2200, 0], [3800, 0], [3800, 2300], [2200, 2300]] }] }))).toBe(32);
  expect(READS).toContain(52);
  expect(READS).toContain(51);
  expect(() => normalize({ seed: 9, format: 54 })).toThrow(/newer/);
  expect(() => normalize({ seed: 9, format: 55 })).toThrow(/newer/);
});
it.each([
  ["a slant without its version", { ...slanted(), v: undefined }], ["another version", { ...arch(), v: 2 }], ["an unknown field", { ...arch(), tilt: 3 }], ["a rise above its height", arch({ rise: 2400 })],
  ["an arch without a top", arch({ top: undefined })], ["a circle with a rise", circle({ rise: 50 })], ["one side", arch({ sides: 1 })], ["broken numbers", arch({ size: [1600.5, 2300] })],
  ["an arch in the corner", arch({ at: [100, 0] })], ["a crossing outline", slanted({ points: [[2000, 500], [4000, 2500], [4000, 500], [2000, 2500]] })],
  ["a material twice", arch({ skins: [{ on: "sides", finish: "cobble" }, { on: "sides", finish: "gray" }] })], ["an unknown material", arch({ skins: [{ on: "sides", finish: "soup" as never }] })],
  ["a material for a wall", arch({ skins: [{ on: "sides", side: "in", finish: "gray" } as never] })],
])("refuses %s", (_, cut) => { expect(() => state({ cuts: [cut as FaceCut] })).toThrow(); });
it("refuses a round top where the wall isn't straight, and on what isn't a window", () => {
  expect(() => state({ doorTop: "circle" as never })).toThrow();
  expect(() => state({ doorRise: 400 })).toThrow();
  expect(() => state({ openings: [{ wall: "+X", offset: 0, width: 1500, sill: 0, height: 2200, top: "circle" }] })).toThrow();
  expect(() => state({ cuts: [arch(), circle({ at: [3000, 500] })] })).toThrow(/apart/);
  expect(() => state({ cuts: [arch()], openings: [{ wall: "-Z", offset: 0, width: 1500, sill: 800, height: 1200 }] })).toThrow(/window/);
});

it("the inner side of an arch, straight or round, shows its own material", () => {
  const skins = [{ on: "sides" as const, finish: "cobble" as const }], square: OutlineCut = { on: "-Z", depth: -200, points: [[2200, 0], [3800, 0], [3800, 2300], [2200, 2300]], v: 1, skins };
  for (const cut of [arch({ skins }), square, arch({ depth: -100, skins: [...skins, { on: "front", finish: "orange", pattern: "brick" }] }), slanted({ depth: 400, skins: [...skins, { on: "front", finish: "orange" }] })]) {
    const b = room({ cuts: [cut] }), parts = architecture(b), marked = parts.filter(isBox).flatMap((p) => p.shown ?? []), rows = new Rows();
    if (cut !== square) expect(parts.some((p) => !isBox(p))).toBe(true);
    // The wall's own boxes at the hole: beside it on both sides and above it.
    if (cut.depth === -200) expect(marked.filter((k) => k.skin === "sides")).toHaveLength(3);
    askRows(b, rows);
    expect(rows.count).toBeGreaterThan(1);
    expect(rows.count).toBeLessThanOrEqual(1 + rowsAtMost(b));
  }
});

it("the material inside an arch stays off the floor and the walls beside it", () => {
  for (const cut of [arch({ at: [200, 0], skins: [{ on: "sides", finish: "cobble" }] }), { on: "-Z", depth: -200, points: [[200, 0], [1800, 0], [1800, 2300], [200, 2300]], skins: [{ on: "sides", finish: "cobble" }], v: 1 } as OutlineCut])
    for (const p of architecture(room({ cuts: [cut] })).filter(isBox)) if (p.shown) expect(p.d).toBeLessThanOrEqual(200);
});

// Every place that reads what stands in a room. One that takes a shape for the box around it fails here.
const crown = [3000, 3200, 100] as const, shoulder = [2260, 3250, 100] as const;
const boxed = (boxes: { x: number; y: number; z: number; w: number; h: number; d: number }[], [x, y, z]: readonly [number, number, number]) => boxes.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h && z > b.z && z < b.z + b.d);
const readers: [string, (at: readonly [number, number, number]) => boolean][] = [
  ["small boxes for shade and cables", (at) => boxed(architecture(room({ cuts: [arch()] })).filter((p) => !p.detail).flatMap((p) => chipsOf(p)), at)],
  ["boxes for keeping doors and stairs clear", (at) => boxed(architecture(room({ cuts: [arch()] })).filter((p) => !p.detail).flatMap(hulls), at)],
  ["the worker's boxes", (at) => boxed(boxesOf(state({ cuts: [arch()] })).map((b) => b.part), at)],
  ["contact shade and room light", (at) => { let hit = false; build({ cuts: [arch()] }).fixedShapes((p, s) => { hit ||= new Box3().setFromCenterAndSize(p, s).containsPoint(new Vector3(...at).divideScalar(1000)); }); return hit; }],
  ["ripples in the water", (at) => { const walls = new RippleWalls(), [x, y] = at; walls.use(state({ cuts: [arch()] })); const dry = new Set<number>(); walls.each(0, -4000, 32, () => y, (i, j) => { if (j >= 14 && j <= 17) dry.add(i); }); return dry.has(Math.floor(x / 250)); }],
  ["thrown things", (at) => { let n = 0; const o = new Vector3(...at).divideScalar(1000), from = o.clone().setZ(2);
    const b = build({ cuts: [arch()] }); b.sketches.facets((a, c, d) => { const u = c.clone().sub(a), v = d.clone().sub(a), m = u.clone().cross(v); if (Math.abs(m.z) < 1e-9) return; const t = m.dot(a.clone().sub(from)) / m.dot(north), q = from.clone().addScaledVector(north, t); if ([[a, c], [c, d], [d, a]].every(([k, l]) => l!.clone().sub(k!).cross(q.clone().sub(k!)).dot(m) >= 0)) n++; }); let box = false; b.fixedShapes((c, s) => { box ||= new Box3().setFromCenterAndSize(c, s).containsPoint(o); }, 0); return n > 0 || box; }],
  ["the view from inside a room", (at) => !roomOpenings(new Box3(new Vector3(.2, 1, .2), new Vector3(5.8, 4, 4.8)), build({ cuts: [arch()] }).roomGeometry).some((h) => h.axis === "z" && at[0] / 1000 > h.min.x + .1 && at[0] / 1000 < h.max.x - .1 && at[1] / 1000 < h.max.y - .1)],
  ["light shafts", (at) => { let hit = false; surfaces(build({ cuts: [arch()] }), undefined, new Box3(new Vector3(0, 0, -1), new Vector3(6, 5, 5)))((a, b, c) => { const box = new Box3().setFromPoints([a, b, c]); hit ||= box.expandByScalar(1e-4).containsPoint(new Vector3(at[0], at[1], 200).divideScalar(1000)); }); return hit; }],
];
it.each(readers)("an arch is open under its crown and solid at its shoulder: %s", (name, solid) => {
  expect(solid(crown)).toBe(false);
  if (name !== "the view from inside a room") expect(solid(shoulder)).toBe(true);
});
it("a round window has as many corners as a drawn circle, and a round door as a drawn arch", () => {
  const rim = (o: Parameters<typeof toppedRim>[0]) => toppedRim(o, 0, 900, 1600, 1600).points;
  const drawn = circleIn("-Z", [0, 900], [1600, 2500], -200, [[0, 6000], [0, 4000]]);
  expect(rim({ top: "circle" })).toEqual(rimOf(drawn).points);
  expect(rim({ top: "round" })).toEqual(rimOf(archIn("-Z", [0, 900], [1600, 2500], "round", -200)).points);
});
it("keeps water visible through an arch or a cut, with solid wall beside it", () => {
  const hides = (more: Partial<Block>, x: number, y: number) => {
    const eye = new Vector3(x, y, 2), patch = new Box3().setFromCenterAndSize(new Vector3(x,y,-2), new Vector3(.1,.04,.1));
    return panels(build(more).roomGeometry).some(panel => crosses(panel, eye, patch, .12));
  };
  expect(hides({},3,3.2)).toBe(true);
  expect(hides({cuts:[arch()]},3,3.2)).toBe(false);
  expect(hides({cuts:[arch()]},1,3.2)).toBe(true);
  expect(hides({cuts:[slanted()]},3,2.1)).toBe(false);
});
it("every file that reads a room's parts or cuts has said what it does with a shape", () => {
  // Boxes alone are enough: the guard room's own fixed walls, hung things that keep clear of the whole box, or only the count of cuts. Water and its mirror
  // ask no more than how far a room reaches. place-job.ts takes the doors' leaves and the beams of a stairway, which are boxes; the rest it has from room-light.ts. The lamps over water ask only how far a room reaches.
  // Terrain cover's cuts exclude excavations from a ridge. They never refer to room geometry.
  // Outside water uses solid-panels, which takes only Blockout's actual boxes around openings.
  // Free shapes and curved infill live separately on the plan and cannot hide water by their bounds.
  const boxes = ["terrain-cover.ts", "outside-water.ts", "solid-panels.ts", "guard-ground.ts", "voxel/placed.ts", "roofs.ts", "voxel/storeys.ts", "room-view.ts", "surroundings.ts", "surface-mirrors.ts", "bed-light.ts", "place-job.ts", "water-lamps.ts"];
  // Tested above, or handing the parts on.
  const shapes = ["blockout.ts", "face-pen.ts", "agent-review.ts", "agent-shapes.ts", "landing-job.ts", "region-cover.ts", "room-atmosphere.ts", "room-light.ts", "room-sight.ts", "ripple-walls.ts", "close-room-stop.ts", "build-openings.ts", "vehicle-tools.ts", "floor-tools.ts", "shape-tools.ts",
    "workshop.ts", "voxel/architecture.ts", "voxel/face-cuts.ts", "voxel/free-shapes.ts", "voxel/fittings.ts", "voxel/openings.ts", "voxel/recipe.ts", "voxel/shape-edit.ts", "voxel/skin-rows.ts", "voxel/skins.ts", "voxel/studio.ts"];
  const src = join(import.meta.dirname, "../src"), found = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts") && f !== "agent-guide.ts" && f !== "cost-switches.ts" && f !== "workshop-scene.ts" && f !== "forge.ts")
    .filter((f) => /\broomGeometry\b|\barchitecture\(|\.cuts\b/.test(readFileSync(join(src, f), "utf8")));
  expect(found.sort()).toEqual([...boxes, ...shapes].sort());
});
it("a wall around an arch isn't darker than the same wall around a square hole", () => {
  const shade = (cut: FaceCut) => { const c = new Contacts(); build({ cuts: [cut] }).fixedShapes(c.add, forShade); c.bake(); const { data, origin, size } = c.snapshot(); return (x: number, y: number, z: number) => data[Math.floor((x - origin[0]!) / size[0]! * 128) + 128 * (Math.floor((y - origin[1]!) / size[1]! * 64) + 64 * Math.floor((z - origin[2]!) / size[2]! * 128))]!; };
  const round = shade(arch()), square = shade({ on: "-Z", depth: -200, points: [[2200, 0], [3800, 0], [3800, 2300], [2200, 2300]] });
  for (const [x, y] of [[2, 2], [2.1, 3], [3, 3.6], [4, 2.5], [4.5, 3]]) expect(round(x!, y!, .32)).toBeLessThanOrEqual(square(x!, y!, .32) + 45);
});
it("the way out of a room leads through its arch", () => {
  const closed = { gone: undefined, door: "+Z" as const };
  const s = state({ cuts: [arch()], ...closed });
  expect(wayOut(s, { x: 3, y: 1, z: 2.5 } as never)).toBe(true);
});
it("small boxes keep the shape's volume to a few percent", () => {
  for (const c of [arch(), circle(), slanted(), circle({ on: "floor", at: [2000, 1500], size: [2000, 2000] })]) {
    const [{ shape }] = shapes({ cuts: [c] }) as [ShapePart], boxes = chips(shape, 60), sum = boxes.reduce((n, b) => n + b.w * b.h * b.d, 0);
    const rim = rimOf(c), [w, h] = [Math.max(...rim.points.map((p) => p[0])) - Math.min(...rim.points.map((p) => p[0])), Math.max(...rim.points.map((p) => p[1])) - Math.min(...rim.points.map((p) => p[1]))];
    const true_ = (w * h - Math.abs(turning(rim.points)) / 2) * 200;
    expect(Math.abs(sum / true_ - 1)).toBeLessThan(.03);
    expect(boxes.length).toBeLessThan(110);
  }
});
