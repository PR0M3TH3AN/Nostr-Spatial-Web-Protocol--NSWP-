// Where the building tools meet: stairs between storeys, rooms left out of sight, wall materials and lasting numbers.
import { expect, it } from "vitest";
import { Group, Matrix4, PerspectiveCamera, Scene, Vector3 } from "three";
import { keepFastened } from "../src/attach-edit.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { RoomSight } from "../src/room-sight.js";
import { Landscape } from "../src/landscape.js";
import { Water } from "../src/water.js";
import { Wind } from "../src/wind.js";
import { digsFor } from "../src/voxel/cellars.js";
import { RoomSkins, SkinRows } from "../src/skin-draw.js";
import { architecture } from "../src/voxel/architecture.js";
import { sockets } from "../src/voxel/joints.js";
import { formatNeeded } from "../src/voxel/recipe.js";
import { pierced, stairHoles, stairPlans, type Stair } from "../src/voxel/stairs.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const same = new Matrix4();
/** Two storeys with stairs, with a third room beside the upper one. */
const house = (more: Partial<Stair> = {}, lower: Partial<Block> = {}, rise = 3200): Studio => {
  const room: Block = { type: "room", x: 0, y: 4050, z: 0, w: 12000, d: 9000, h: rise - 200, thickness: 200, finish: "gray" };
  return layout({ ...studio(), blocks: [{ ...room, id: 1, closed: true, ...lower }, { ...room, id: 2, y: 4050 + rise, h: 3000, closed: true, roof: true },
    { ...room, x: 12000, y: 4050 + rise, h: 3000, w: 5000, closed: true, roof: true }],
    stairs: [{ from: 1, to: 2, x: 2000, z: 6000, up: "+X", width: 1000, going: 270, ...more }] });
};
const kinds: [string, Partial<Stair>, Partial<Block>?, number?][] = [["straight", {}], ["back", { turn: "right", back: true, first: 9 }], ["quarter", { turn: "left", first: 9 }],
  ["steep", { steep: true, width: 800, going: 150 }], ["under a ceiling of its own", {}, { lid: 200, h: 2800 }, 3200]];
function eye(at: number[], to: number[]) {
  const c = new PerspectiveCamera(90, 1, 0.05, 1000);
  c.position.fromArray(at); c.lookAt(new Vector3().fromArray(to)); c.updateMatrixWorld(true);
  return c;
}
/** What stops a line, in metres, straight from what is built. */
function walls(s: Studio) {
  const plans = stairPlans(s.blocks, s.stairs), cut = stairHoles(s.blocks, s.stairs, plans), ports = sockets(s.blocks, s.joints);
  return [...s.blocks.flatMap((b, i) => pierced(architecture(b, ports[i]), b, cut[i])), ...plans.flatMap((p) => p.parts)]
    .filter((p) => !p.detail).map((p) => [p.x, p.y, p.z, p.x + p.w, p.y + p.h, p.z + p.d].map((v) => v / 1000));
}
const free = (boxes: number[][], a: number[], b: number[]) => !boxes.some((q) => {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k]! - a[k]!;
    if (Math.abs(d) < 1e-9) { if (a[k]! <= q[k]! || a[k]! >= q[k + 3]!) return false; continue; }
    const u = (q[k]! - a[k]!) / d, v = (q[k + 3]! - a[k]!) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
});

it.each(kinds)("shows the other storey through a stair opening: %s", (_, stair, lower, rise = 3200) => {
  const s = house(stair, lower, rise), boxes = walls(s), sight = new RoomSight(); let seed = 7, reached = 0, hidden = 0;
  const r = (a: number, b: number) => { seed = (seed * 48271) % 2147483647; return a + ((b - a) * seed) / 2147483647; };
  sight.build(s.blocks, s.joints, s.stairs);
  const foot = [4.05, (4050 + rise) / 1000], spot = (i: number) => [r(0.3, 11.7), foot[i]! + r(0.1, 2.6), r(0.3, 8.7)];
  for (let n = 0; n < 30000; n++) {
    const from = n % 2, a = spot(from), b = spot(1 - from);
    if (boxes.some((q) => a.every((v, k) => v > q[k]! - 0.02 && v < q[k + 3]! + 0.02))) continue;
    if (free(boxes, a, b)) { reached++; sight.look(eye(a, b), same); expect(sight.seen[1 - from], a + " to " + b).toBe(1); }
    else if (n % 20 < 2) { sight.look(eye(a, [a[0]!, a[1]!, -50]), same); if (!sight.stats.all && !sight.seen[2]) hidden++; }
  }
  expect(reached).toBeGreaterThan(20);
  // It isn't right only because everything is drawn: the closed room beside is left out.
  expect(hidden).toBeGreaterThan(20);
});

it("keeps a stair's rails in sight in the upper room", () => {
  const s = house(), sight = new RoomSight();
  sight.build(s.blocks, s.joints, s.stairs);
  const rails = stairPlans(s.blocks, s.stairs)[0]!.parts.filter((p) => p.y + p.h > s.blocks[1]!.y + 500);
  expect(rails.length).toBeGreaterThan(0);
  for (const p of rails) {
    const mid = [p.x + p.w / 2, p.y + p.h - 50, p.z + p.d / 2].map((v) => v / 1000);
    // From across the room, level with the rail: the opening itself is only a line from here.
    sight.look(eye([mid[0]!, mid[1]!, 1], mid), same);
    expect(sight.seen[0]).toBe(1);
  }
});

it("gives the whole floor its material round a stair opening, and a room's own ceiling too", () => {
  const s = house({}, { lid: 200, h: 2800, skins: [{ on: "ceiling", finish: "orange" }] } as Partial<Block>); s.blocks[1] = { ...s.blocks[1]!, skins: [{ on: "floor", finish: "orange" }] };
  const cut = stairHoles(s.blocks, s.stairs), parts = [0, 1].map((i) => pierced(architecture(s.blocks[i]!, sockets(s.blocks)[i]), s.blocks[i]!, cut[i]));
  const rows = new SkinRows(s.paint), on = [0, 1].map((i) => new RoomSkins(s.blocks[i]!, rows)), six = [0, 0, 0, 0, 0, 0];
  const floor = parts[1]!.filter((p) => p.support && p.y + p.h === s.blocks[1]!.y), lid = parts[0]!.filter((p) => p.y === s.blocks[0]!.y + s.blocks[0]!.h);
  expect(floor.length).toBeGreaterThan(1); expect(lid.length).toBeGreaterThan(1);
  for (const p of floor) expect(on[1]!.box(p, six)[1]).toBeGreaterThan(0);
  for (const p of lid) expect(on[0]!.box(p, six)[4]).toBeGreaterThan(0);
});

it("keeps every box's data together when rooms are put out of sight and back", () => {
  const s = house(); s.blocks[1] = { ...s.blocks[1]!, skins: [{ on: "floor", finish: "orange" }, { on: "+X", side: "in", finish: "orange", turn: 45 }] };
  const b = new Blockout(new Scene(), new Group(), groundMaterial()); b.apply(s);
  const inner = b as unknown as { boxes: { count: number }; lanes: { array: ArrayLike<number>; itemSize: number }[]; colliders: { index: number }[]; splitBoxes(d: Uint8Array): number };
  expect(inner.boxes.count).toBe(inner.colliders.length);
  expect(inner.lanes.length).toBe(6);
  const all = () => Array.from({ length: inner.boxes.count }, (_, i) => inner.lanes.map((l) => Array.from({ length: l.itemSize }, (_, k) => l.array[i * l.itemSize + k])).join("|"));
  const before = all().sort();
  const last = inner.splitBoxes(Uint8Array.from([0, 1, 0]));
  expect(last).toBe(inner.colliders.filter((c) => c.index === 1).length);
  expect(all().sort()).toEqual(before);
  inner.splitBoxes(Uint8Array.from([1, 0, 1]));
  expect(all().sort()).toEqual(before);
});

it("keeps the numbers a stair needs when nothing is fastened, and names the newest form", () => {
  const s = house(), { studio: after } = keepFastened(s, { ...s, blocks: s.blocks.map((b) => ({ ...b })) });
  expect(after.blocks.map((b) => b.id)).toEqual([1, 2, undefined]);
  expect(formatNeeded(s)).toBe(24);
  expect(formatNeeded({ ...s, stairs: undefined, blocks: [{ ...s.blocks[2]!, closed: undefined, id: 3, skins: [{ on: "floor", finish: "orange" }] }] })).toBe(23);
  expect(formatNeeded({ ...s, stairs: undefined, blocks: [{ ...s.blocks[2]!, closed: undefined, skins: [{ on: "floor", finish: "orange" }] }] })).toBe(22);
});

it("cuts the water sheet open for a cellar when a world is opened, where the rooms come before the water", () => {
  const { blocks, stairs } = house({}, { dug: true }), plan = new Landscape(256), s = { ...studio(), sea: 5000 };
  plan.compile(s, [], () => true);
  const water = new Water(new Group(), new Wind()), sheet = (water as unknown as { base: { defines: { DUG?: number } } }).base;
  water.keepOut(digsFor(blocks, stairs));
  expect(sheet.defines.DUG).toBeUndefined();
  water.configure({ waterFX: {} }, 90, undefined);
  water.rebuild(plan, "Lagoon");
  expect(sheet.defines.DUG).toBeGreaterThan(0);
  water.keepOut([]);
  water.rebuild(plan, "Lagoon");
  expect(sheet.defines.DUG).toBeUndefined();
});
