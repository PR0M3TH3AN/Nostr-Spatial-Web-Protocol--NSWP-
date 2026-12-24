import { deflateRawSync } from "node:zlib";
import { expect, it, test } from "vitest";
import { copyBuilding, dropCopies, fasten, hangingWords, keepFastened, letGo, usualFit, wouldLose } from "../src/attach-edit.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { deletePiece, deleteWall } from "../src/delete-chosen.js";
import { attachPieces } from "../src/new-kinds.js";
import { compose, footprint, partition, readScene, type Row } from "../src/spatial-pages.js";
import type { Pin } from "../src/release-codec.js";
import { assetId, modelTriangles, putModel, type Asset } from "../src/studio-assets.js";
import { decodeDraft, type Model } from "../src/studio-model.js";
import { extendRoom, toggleConnection } from "../src/voxel/architecture.js";
import { Seating, snap, type Snap } from "../src/voxel/attach.js";
import { bay, clipCorner } from "../src/voxel/face-edit.js";
import type { Fix, Kind } from "../src/voxel/fastening.js";
import { rotate, toPlan, translate } from "../src/voxel/frame.js";
import { resize } from "../src/voxel/joints.js";
import { newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";
import { trace } from "../src/voxel/sketch.js";
import { layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (more: Partial<Block> = {}): Block => ({ type: "room", x: 0, y: 1000, z: 0, w: 6000, d: 5000, h: 3000, thickness: 200, finish: "gray", ...more });
/** A box 400 wide, 300 high and 100 deep, its front to +Z. */
const model = (on?: Kind, width = 400): Model => {
  const m: Model = { version: 1, next: 2, parts: [{ id: 1, name: "Shelf", shape: "Box", finish: "Iron", x: 0, y: 150, z: 0, width, height: 300, depth: 100, yaw: 0 }] };
  return on ? { ...m, fit: usualFit(m, on) } : m;
};
const asset = (m: Model, ...fixes: Fix[]): Asset => ({ hash: assetId(m), model: m, poses: fixes.map((fix) => ({ x: 0, y: 0, z: 0, yaw: 0, scale: 100, fix })) });
const world = (blocks: Block[], ...models: Asset[]): Studio => layout({ ...studio(), blocks: blocks.map((b, i) => ({ id: i + 1, ...b })), models });
const pose = (s: Studio, i = 0, a = 0) => { const p = s.models![a].poses[i]; return [p.x, p.y, p.z, p.yaw]; };
const row = (s: Studio, i = 0) => new Seating(s).seats(s.models![0].model, s.models![0].poses[i])!;
/** An edit as the Forge makes it: on a copy, then the pieces are kept, then checked. */
const edit = (s: Studio, apply: (s: Studio) => void) => { const next = structuredClone(s); apply(next); const kept = keepFastened(s, next); return { ...kept, studio: layout(kept.studio) }; };

test("what a usual fit touches", () => {
  expect(model("wall").fit).toEqual({ on: "wall", x: 0, y: 150, z: -50, front: 0 });
  expect(model("ceiling").fit).toEqual({ on: "ceiling", x: 0, y: 300, z: 0, front: 0 });
  expect(usualFit(model(), "edge", 90)).toEqual({ on: "edge", x: -200, y: 0, z: 0, front: 90 });
});

test("stands with its back on each inner and outer face", () => {
  const at = (side: number, out?: true) => pose(world([room()], asset(model("wall"), { to: 1, side, along: 1000, up: 1500, ...(out ? { out } : {}) })));
  // Inner faces at 200 and 5800, 200 and 4800; the middle of the piece is 50 off the wall. Its touching point is 150 up.
  expect(at(0)).toEqual([1200, 2350, 250, 0]);
  expect(at(1)).toEqual([5750, 2350, 1200, 270]);
  expect(at(2)).toEqual([4800, 2350, 4750, 180]);
  expect(at(3)).toEqual([250, 2350, 3800, 90]);
  expect(at(0, true)).toEqual([1000, 2350, -50, 180]);
  expect(at(1, true)).toEqual([6050, 2350, 1000, 90]);
});

test("floors, ceilings, corners, edges and openings", () => {
  const b = room({ roof: true, windows: true });
  const at = (on: Kind, fix: Partial<Fix>) => pose(world([b], asset(model(on), { to: 1, side: 0, ...fix })));
  expect(at("floor", { along: 2000, off: 1500 })).toEqual([2200, 1000, 1700, 0]);
  expect(at("ceiling", { along: 2000, off: 1500 })).toEqual([2200, 3700, 1700, 0]);
  // A piece whose back would be in the wall stands against it.
  expect(at("floor", { along: 2000 })[2]).toBe(250);
  const corner = at("corner", { side: 1, up: 1000 }), half = 50 * Math.SQRT1_2;
  expect(corner).toEqual([Math.round(5800 - half), 2000, Math.round(200 + half), 315]);
  expect(at("edge", { along: 1000 })).toEqual([1200, 1000, 250, 0]);
  expect(at("edge", { along: 1000, top: true })).toEqual([1200, 3700, 250, 0]);
  // The front door is on side 2: 1.5 m wide in the middle. The piece stands in the middle of the wall.
  expect(at("opening", { side: 2 })).toEqual([3000, 1000, 4900, 180]);
  expect(at("opening", { side: 2, out: true })[3]).toBe(0);
  // The window on side 0 begins at its sill.
  expect(at("opening", {})[1]).toBeGreaterThan(1300);
});

test("a wall drawn alone, turned and bent, has two faces", () => {
  const alone: Block = { type: "wall", x: 0, y: 0, z: 0, w: 4000, d: 200, h: 3000, thickness: 200, finish: "gray" };
  const at = (b: Block, fix: Partial<Fix> = {}) => pose(world([b], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1000, ...fix })));
  expect(at(alone)).toEqual([1000, 850, 250, 0]);
  expect(at(alone, { out: true })).toEqual([1000, 850, -50, 180]);
  expect(at({ ...alone, w: 200, d: 4000 }, { out: true })).toEqual([250, 850, 1000, 90]);
  const bent = trace("wall", [[0, 0], [4000, 0], [4000, 4000]], 0, 3000, 200, "gray", 0), s = world([bent], asset(model("wall"), { to: 1, side: 0, up: 1000, gap: 1000 }));
  const yaws = row(s).map((p) => p.yaw);
  expect([yaws[0], yaws.at(-1)]).toEqual([0, 27000]);
});

test("lies on a turned room's wall to a hundredth of a degree, and keeps its distance", () => {
  const frame = { angle: 3333, x: 3000, z: 2500 }, s = world([room({ frame })], asset(model("wall", 600), { to: 1, side: 1, along: 1000, up: 1500 }));
  const plain = pose(world([room()], asset(model("wall", 600), { to: 1, side: 1, along: 1000, up: 1500 }))), [seat] = row(s), p = toPlan(frame, plain[0], plain[2]);
  expect([seat.x, seat.z]).toEqual([Math.round(p.x), Math.round(p.z)]);
  expect(seat.yaw).toBe(27000 - 3333);
  expect(pose(s)[3]).toBe(237);
  const turned = edit(world([room()], asset(model("wall", 600), { to: 1, side: 1, along: 1000, up: 1500 })), (d) => { rotate(d, 0, 9000); }).studio;
  expect(pose(turned)[3]).toBe(180);
});

test("a pulled wall keeps the place from the nearer corner", () => {
  const s = world([room()], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1500 }, { to: 1, side: 0, along: 1000, end: true, up: 1500 }, { to: 1, side: 1, along: 1000, up: 1500 }));
  const longer = edit(s, (d) => { resize(d, 0, { ...d.blocks[0], w: 9000 }); }).studio;
  expect([pose(longer, 0)[0], pose(longer, 1)[0], pose(longer, 2)[0]]).toEqual([1200, 7800, 8750]);
  expect(longer.models![0].poses.map((p) => p.fix)).toEqual(s.models![0].poses.map((p) => p.fix));
  const lower = edit(s, (d) => { d.blocks[0].h = 2500; d.models![0].poses[0].fix!.up = 2900; }).studio;
  // Never above the wall: its top edge is the highest.
  expect(pose(lower)[1]).toBe(1000 + 2500 - 300);
  const thicker = edit(s, (d) => { d.blocks[0].thickness = 400; }).studio;
  expect(pose(thicker)[2]).toBe(450);
});

test("sits on the new surface when the style changes", () => {
  const s = world([room()], asset(model("wall", 100), { to: 1, side: 0, along: 100, up: 1000, out: true }));
  expect(pose(s)).toEqual([100, 1850, -50, 180]);
  // The timber post at the corner is 155 wide and stands 85 out of the wall.
  const styled = edit(s, (d) => { Object.assign(d.blocks[0], { profile: "timber", trim: true }); }).studio;
  expect(pose(styled)).toEqual([100, 1850, -135, 180]);
  expect(pose(edit(styled, (d) => { delete d.blocks[0].profile; delete d.blocks[0].trim; }).studio)).toEqual(pose(s));
});

test("moves aside for a window, and back when it goes", () => {
  const s = world([room()], asset(model("wall"), { to: 1, side: 0, along: 2800, up: 1500 }));
  expect(pose(s)[0]).toBe(3000);
  const cut = { wall: "-Z", offset: 100, width: 1200, sill: 900, height: 1200 } as const;
  const windowed = edit(s, (d) => { d.blocks[0].openings = [cut]; });
  expect(windowed.lost).toBe(0);
  expect(pose(windowed.studio)[0]).toBe(3000 + 100 - 600 - 200);
  expect(pose(edit(windowed.studio, (d) => { delete d.blocks[0].openings; }).studio)[0]).toBe(3000);
});

test("a cut corner leaves pieces where they were seen, under the walls' new numbers", () => {
  const s = world([room()], asset(model("wall"), { to: 1, side: 0, along: 1000, end: true, up: 1500 }, { to: 1, side: 1, along: 2000, up: 1500 }, { to: 1, side: 3, along: 1000, up: 1500 }),
    { ...asset(model("ceiling")), poses: asset(model("ceiling"), { to: 1, side: 1, along: 500, off: 500 }).poses });
  s.blocks[0].roof = true;
  const roofed = layout(s), clipped = edit(roofed, (d) => { d.blocks[0] = clipCorner(d.blocks[0], 1, 600); });
  expect(clipped.lost).toBe(0);
  expect(clipped.studio.models![0].poses.map((p) => p.fix!.side)).toEqual([0, 2, 4]);
  for (const i of [0, 1, 2]) {
    const [x, y, z, yaw] = pose(roofed, i), now = pose(clipped.studio, i);
    expect(Math.abs(now[0] - x) + Math.abs(now[2] - z)).toBeLessThanOrEqual(2);
    expect([now[1], now[3]]).toEqual([y, yaw]);
  }
  const lamp = pose(clipped.studio, 0, 1), was = pose(roofed, 0, 1);
  expect(Math.hypot(lamp[0] - was[0], lamp[2] - was[2])).toBeLessThanOrEqual(2);
  expect(lamp[3]).toBe(was[3]);
  // One in the corner that was cut goes to a new corner beside it.
  const pipe = edit(world([room()], asset(model("corner"), { to: 1, side: 1, up: 1000 }, { to: 1, side: 3, up: 1000 })), (d) => { d.blocks[0] = clipCorner(d.blocks[0], 1, 600); });
  expect([pipe.lost, pipe.studio.models![0].poses.map((p) => p.fix!.side)]).toEqual([0, [1, 4]]);
});

test("a bay carries what is in front of it, and leaves the rest on the wall", () => {
  const s = world([room()], asset(model("wall"), { to: 1, side: 0, along: 2800, up: 1500 }, { to: 1, side: 0, along: 300, up: 1500 }, { to: 1, side: 0, along: 300, end: true, up: 1500 }));
  const out = edit(s, (d) => { d.blocks[0] = bay(d.blocks[0], 0, 2000, 1000); });
  expect([out.lost, out.studio.models![0].poses.map((p) => p.fix!.side)]).toEqual([0, [2, 0, 4]]);
  expect(pose(out.studio)).toEqual([3000, 2350, -750, 0]);
  expect([pose(out.studio, 1)[0], pose(out.studio, 2)[0]]).toEqual([pose(s, 1)[0], pose(s, 2)[0]]);
});

test("a row fills the wall evenly and leaves out windows and doors", () => {
  const cut = { wall: "-Z", offset: 0, width: 1200, sill: 900, height: 1200 } as const, fix = { to: 1, side: 0, up: 1500, gap: 1000 };
  const plain = row(world([room()], asset(model("wall"), fix)));
  // 5.6 m inside: five equal shares of 1.12 m, one piece in the middle of each.
  expect(plain.map((p) => p.x)).toEqual([760, 1880, 3000, 4120, 5240]);
  expect(row(world([room({ openings: [cut] })], asset(model("wall"), fix))).map((p) => p.x)).toEqual([760, 1880, 4120, 5240]);
  // Under the window the wall is whole.
  expect(row(world([room({ openings: [cut] })], asset(model("wall"), { ...fix, up: 300 })))).toHaveLength(5);
  // The front door on side 2 reaches the floor.
  expect(row(world([room()], asset(model("edge"), { to: 1, side: 2, gap: 700 }))).every((p) => Math.abs(p.x - 3000) >= 750 + 200)).toBe(true);
  expect(row(world([room()], asset(model("edge"), { to: 1, side: 2, gap: 700, top: true })))).toHaveLength(8);
  const three = world([room()], asset(model("wall"), { to: 1, side: 0, up: 1500, count: 3 }));
  expect(row(three)).toHaveLength(3);
  // Pulled longer, a spacing makes more of them and a number spreads them.
  const longer = (s: Studio) => row(edit(s, (d) => { resize(d, 0, { ...d.blocks[0], w: 9000 }); }).studio);
  expect(longer(world([room()], asset(model("wall"), fix)))).toHaveLength(8);
  expect(longer(three).map((p) => p.x)).toEqual([1633, 4500, 7367]);
  // Never more than fit side by side.
  expect(row(world([room()], asset(model("wall"), { to: 1, side: 0, count: 64 })))).toHaveLength(14);
});

test("a row counts as every copy it draws", () => {
  const long = room({ x: -20000, w: 40000 });
  expect(() => world([long], asset(model("wall"), { to: 1, side: 0, gap: 500 }))).toThrow("This row would make 79 copies");
  expect(row(world([long], asset(model("wall"), { to: 1, side: 0, gap: 700 })))).toHaveLength(56);
  const heavy = model("wall");
  heavy.parts = Array.from({ length: 60 }, (_, i) => ({ ...heavy.parts[0], id: i + 1, shape: "Capsule" as const })); heavy.next = 61;
  expect(modelTriangles(heavy) * 6).toBeGreaterThan(160000);
  expect(() => world([room()], asset(heavy, { to: 1, side: 0, count: 6 }))).toThrow("geometry budget");
});

test("a frame follows its own opening, whatever is cut beside it", () => {
  const cut = (offset: number) => ({ wall: "-Z", offset, width: 800, sill: 900, height: 1200 } as const);
  const s = world([room({ openings: [cut(1500)] })], asset(model("opening"), { to: 1, side: 0 }));
  expect(pose(s)[0]).toBe(4500);
  const two = edit(s, (d) => { d.blocks[0].openings!.push(cut(-1500)); });
  expect([two.lost, two.studio.models![0].poses[0].fix!.cut, pose(two.studio)[0]]).toEqual([0, 1, 4500]);
  const slid = edit(two.studio, (d) => { d.blocks[0].openings![0].offset = 1200; });
  expect(pose(slid.studio)[0]).toBe(4200);
  const other = edit(slid.studio, (d) => { d.blocks[0].openings!.pop(); });
  expect([other.lost, pose(other.studio)[0]]).toEqual([0, 4200]);
  expect(wouldLose(two.studio, { index: 0, opening: 0 })).toBe(1);
  expect(wouldLose(two.studio, { index: 0, opening: 1 })).toBe(0);
  const gone = edit(two.studio, (d) => { d.blocks[0].openings!.shift(); });
  expect([gone.lost, gone.studio.models]).toEqual([1, undefined]);
});

test("deleting a wall says what hangs on it, takes it along, and leaves the rest", () => {
  const s = world([room(), room({ x: 10000 })], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1500 }, { to: 1, side: 0, gap: 1000 }, { to: 1, side: 1, along: 1000, up: 1500 }, { to: 2, side: 0, along: 1000, up: 1500 }),
    asset(model("corner"), { to: 1, side: 1, up: 500 }));
  const before = JSON.stringify(s);
  expect(wouldLose(s, { index: 0, wall: "-Z" })).toBe(3);
  expect(hangingWords(3, "this wall")).toBe("3 pieces hang on this wall");
  expect(hangingWords(1, "it")).toBe("1 piece hangs on it");
  expect(wouldLose(s, { index: 0 })).toBe(4);
  expect(wouldLose(s, { index: 1 })).toBe(1);
  const out = edit(s, (d) => deleteWall(d, 0, "-Z"));
  expect([out.lost, out.studio.models!.map((a) => a.poses.length)]).toEqual([3, [2]]);
  // The layout before the edit is untouched, and that is what Undo puts back.
  expect(JSON.stringify(s)).toBe(before);
  expect(JSON.stringify(layout(JSON.parse(before)))).toBe(before);
  // The first piece goes: the second moves up in the list, and what hangs on it stays on it.
  const rest = edit(s, (d) => deletePiece(d, 0));
  expect([rest.lost, rest.studio.models![0].poses.length, rest.studio.blocks.map((b) => b.id)]).toEqual([4, 1, [2]]);
  expect(pose(rest.studio)).toEqual(pose(s, 3));
  // Its number goes with the last piece on it.
  expect(edit(rest.studio, (d) => dropCopies(d, new Set(d.models![0].poses))).studio.blocks[0]).not.toHaveProperty("id");
});

test("a lost roof takes its lamps", () => {
  const s = world([room({ roof: true })], asset(model("ceiling"), { to: 1, side: 0, along: 1000, off: 1000 }));
  expect(edit(s, (d) => { delete d.blocks[0].roof; }).lost).toBe(1);
});

test("paint on a copy keeps its copy when another goes", () => {
  const s = world([room(), room({ x: 10000 })], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1500 }, { to: 2, side: 0, along: 1000, up: 1500 }));
  const hash = s.models![0].hash, paint = (copy: number) => ({ kind: "Paint", studioFace: { hash, copy, part: 1 } }) as never;
  const next = { ...s, effects: [paint(0), paint(1)] };
  dropCopies(next, new Set([s.models![0].poses[0]]));
  expect(next.effects.map((e: { studioFace?: unknown }) => e.studioFace)).toEqual([{ hash, copy: 0, part: 1 }]);
});

test("connecting rooms makes room for the passage", () => {
  const s = world([room({ h: 3000 })], asset(model("edge"), { to: 1, side: 1, along: 2000 }));
  const wing = edit(s, (d) => { extendRoom(d, 0, "+X", 4000); });
  expect(wing.studio.blocks.map((b) => b.id)).toEqual([1, undefined]);
  // The passage is 1.5 m wide around 2500: the piece, 400 wide, stands beside it.
  expect(pose(wing.studio)[2]).toBe(2500 - 750 - 200);
  expect(pose(edit(wing.studio, (d) => { toggleConnection(d, 0, "+X"); }).studio)).toEqual(pose(s));
});

test("moving and copying a room takes its pieces along", () => {
  const s = world([room()], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1500 }, { to: 1, side: 1, gap: 1000, up: 1500 }));
  const moved = edit(s, (d) => translate(d, 0, 500, -700)).studio;
  expect(pose(moved)).toEqual([1700, 2350, -450, 0]);
  let places: number[] = [];
  const copied = edit(s, (d) => { places = copyBuilding(d, [0], 10000, 0); }).studio;
  expect([places, copied.blocks.map((b) => b.id), copied.models![0].poses.length]).toEqual([[1], [1, 2], 4]);
  expect(pose(copied, 2)).toEqual([11200, 2350, 250, 0]);
  expect(row(copied, 3)).toEqual(row(copied, 1).map((p) => ({ ...p, x: p.x + 10000 })));
});

test("letting go leaves it where it is, above the ground there", () => {
  const s = structuredClone(world([room()], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1500 }, { to: 1, side: 0, up: 1500, gap: 1000 })));
  const seats = row(s, 1), [one, line] = s.models![0].poses, floor = () => 1;
  letGo(s, one, floor);
  letGo(s, line, floor);
  const free = layout(s).models![0].poses;
  expect(free[0]).toEqual({ x: 1200, y: 2350, z: 250, yaw: 0, scale: 100, liftMm: 1350 });
  expect(free.slice(1).map((p) => [p.x, 1000 + p.liftMm!, p.z])).toEqual(seats.map((p) => [p.x, p.y, p.z]));
});

const seen = (s: Snap) => ("why" in s ? s.why : [s.seats[0].x, s.seats[0].y, s.seats[0].z, s.seats[0].yaw / 100]);
test("a pointer finds the nearest place that fits, or says why not", () => {
  const s = layout({ ...studio(), blocks: [room({ roof: true }), room({ x: 10000 }), { type: "floor", x: 0, y: 0, z: 20000, w: 4000, d: 4000, h: 200, thickness: 200, finish: "gray" }] }), seating = new Seating(s);
  const to = (on: Kind | undefined, hit: [number, number, number, number] | undefined, more = {}) =>
    snap(seating, hit && { index: hit[0], x: hit[1], y: hit[2], z: hit[3] }, model(on), 100, more);
  const wall = to("wall", [0, 1204, 2512, 200], { step: 50 });
  expect(wall).toMatchObject({ index: 0, fix: { to: 0, side: 0, along: 1000, up: 1500 } });
  expect(seen(wall)).toEqual([1200, 2350, 250, 0]);
  expect(to("wall", [0, 1204, 2512, 0])).toMatchObject({ fix: { side: 0, out: true } });
  expect(to("wall", [0, 5000, 2500, 200])).toMatchObject({ fix: { along: 800, end: true } });
  expect(seen(to("ceiling", [0, 3000, 1000, 2500]))).toEqual([3000, 3700, 2500, 0]);
  expect(to("corner", [0, 5700, 1500, 300])).toMatchObject({ fix: { side: 1, up: 500 } });
  expect(to("edge", [0, 1200, 3900, 200])).toMatchObject({ fix: { side: 0, top: true } });
  // A railing on the edge of a floor.
  expect(seen(to("edge", [2, 2000, 200, 20050]))).toEqual([2000, 200, 20050, 0]);
  // Through the front door, from outside, over nothing at all behind it.
  expect(to("opening", undefined, { ray: { from: [3000, 2000, 9000], to: [3000, 2000, 8000] } })).toMatchObject({ index: 0, fix: { side: 2, out: true } });
  expect([to(undefined, [0, 0, 0, 0]), to("wall", undefined), to("wall", [0, 3000, 1000, 2500]), to("ceiling", [1, 13000, 1000, 2500]), to("corner", [2, 0, 200, 20000]), to("opening", [0, 1000, 3900, 200])].map(seen)).toEqual([
    "This model doesn't fit a building. Say in Studio what it fits.", "Point at a building.", "This piece fits a wall. Point at one.",
    "This room has no ceiling. Cover it first.", "Only a room has corners to fit.", "This piece fits a window or a door. Point nearer to one."]);
  // Nowhere beside a door in a wall that is hardly wider.
  const tight = new Seating(layout({ ...studio(), blocks: [room({ w: 3000 })] }));
  expect(seen(snap(tight, { index: 0, x: 500, y: 1500, z: 4800 }, model("wall", 600), 200))).toContain("No free place of that size");
  const made = fasten(s, 0, (wall as { fix: Fix }).fix, (wall as { seats: never[] }).seats, 100);
  expect([made.studio.blocks[0].id, made.pose.fix!.to, s.blocks[0].id]).toEqual([1, 1, undefined]);
  expect(layout({ ...made.studio, models: putModel(undefined, model("wall"), made.pose) }).models![0].poses[0]).toMatchObject({ x: 1200, y: 2350, z: 250 });
});

test("saved and opened again the same; an old world keeps its bytes and needs no new format", () => {
  const r = normalize({ ...newRecipe(1), studio: world([room({ roof: true })], asset(model("wall"), { to: 1, side: 0, along: 1000, up: 1500 }, { to: 1, side: 1, gap: 900, out: true, turn: 90 }), asset(model("ceiling"), { to: 1, side: 0, along: 900, off: 700 })) });
  expect(r.format).toBe(23);
  expect(recipeText(JSON.parse(recipeText(r)))).toBe(recipeText(r));
  const old = normalize({ ...newRecipe(1), studio: { ...studio(), blocks: [room({ gone: ["-Z"] })], models: [{ hash: assetId(model()), model: model(), poses: [{ x: 1, y: 2, z: 3, yaw: 4, scale: 100 }] }] } });
  expect(old.format).toBe(20);
  expect(recipeText(old)).not.toMatch(/"(fix|fit|id":1,"(?!name))"/);
  expect(Object.keys(old.studio!.models![0].poses[0]).sort()).toEqual(["scale", "x", "y", "yaw", "z"]);
  // The menus stay closed for a round.
  expect(attachPieces.open).toBe(false);
});

test("strict about the saved form", () => {
  const no = (fix: object, on: Kind = "wall") => expect(() => world([room()], asset(model(on), { to: 1, side: 0, along: 1, ...fix } as Fix)));
  no({ along: 1.5 }).toThrow(); no({ along: -1 }).toThrow(); no({ side: 24 }).toThrow(); no({ off: 3 }).toThrow(); no({ what: 1 }).toThrow();
  no({ gap: 500 }).toThrow(); no({ along: undefined }).toThrow(); no({ end: false }).toThrow(); no({}, "corner").toThrow(); no({ to: 0 }).toThrow();
  expect(() => world([room()], asset(model(), { to: 1, side: 0, along: 1 }))).toThrow("doesn't fit a building");
  expect(() => world([room({ id: 1 }), room({ id: 1, x: 9000 })])).toThrow("same number");
  const moving = asset(model("wall"), { to: 1, side: 0, along: 1 }); moving.poses[0].liftMm = 5;
  expect(() => world([room()], moving)).toThrow("Let it go first");
  expect(() => decodeDraft(JSON.stringify({ ...model(), fit: { on: "wall", x: 0, y: 0, z: 0, front: 360 } }))).toThrow();
  expect(() => decodeDraft(JSON.stringify({ ...model(), fit: { on: "gun", x: 0, y: 0, z: 0, front: 0 } }))).toThrow("Unknown fit");
});

test("two people: pulling a wall sends the wall alone, and both get the same world", () => {
  const fixes = Array.from({ length: 30 }, (_, i): Fix => ({ to: 1, side: i % 4, along: 100 + i * 40, up: 400 + i * 60 }));
  const base = normalize({ ...newRecipe(1), studio: world([room()], asset(model("wall"), ...fixes)) });
  const pulled = edit(base.studio!, (d) => { resize(d, 0, { ...d.blocks[0], w: 9000, x: -1000 }); }).studio, sent = difference(base.studio!, pulled);
  expect((sent as { patch: unknown[][] }).patch.map((p) => p[0])).toEqual(["blocks"]);
  expect(recipeText(applyEdit(base, sent))).toBe(recipeText({ ...base, studio: pulled }));
  // A first piece, with its model.
  const bare = normalize({ ...newRecipe(1), studio: { ...studio(), blocks: [room()] } }), first = world([room()], asset(model("wall"), { to: 1, side: 2, along: 500, up: 900 }));
  expect(recipeText(applyEdit(bare, difference(bare.studio!, first)))).toBe(recipeText({ ...bare, studio: first }));
});

it("a large map in parts: a piece stands where it was saved without its wall, a row waits for it", () => {
  const far = { ...room({ x: 200000 }), id: 7 }, near = { ...room({ x: -200000 }), id: 9 };
  const r = normalize({ ...newRecipe(9, 640), studio: { ...studio(), blocks: [near, far], models: [asset(model("wall"), { to: 7, side: 0, along: 1000, up: 1500 }, { to: 7, side: 0, gap: 1000 }, { to: 9, side: 0, along: 1000, up: 1500 })] } });
  const { scene, pages } = partition(r), local = readScene(JSON.parse(JSON.stringify(scene)), r.seed), regions = new Map<Pin, Row[]>();
  for (const { cell, part, rows } of pages) regions.set({ slot: "tile", hash: "", url: "", bytes: 0, decoded: 0, region: { cell, part, bounds: footprint(rows), count: 0 } } as Pin, structuredClone(rows));
  expect(recipeText(compose(local, regions, true))).toBe(recipeText(r));
  const only = (kinds: string[]) => compose(local, new Map([...regions].filter(([, rows]) => rows.every((x) => kinds.includes(x[0]) && (x[0] === "blocks" ? (x[2] as Block).id === 7 : (x[2] as { x: number }).x > 0))))).studio!;
  // The far room alone is first in its list here, and second in the whole world.
  const whole = r.studio!.models![0].poses, both = only(["blocks", "poses"]), alone = only(["poses"]), seats = (s: Studio, i: number) => new Seating(s).drawn(s.models![0].model, s.models![0].poses[i]);
  expect(both.blocks).toHaveLength(1);
  expect(both.models![0].poses).toEqual(whole.slice(0, 2));
  expect(seats(both, 1)).toHaveLength(5);
  expect(alone.blocks).toHaveLength(0);
  expect(seats(alone, 0)).toEqual([{ x: whole[0].x, y: whole[0].y, z: whole[0].z, yaw: 0 }]);
  expect(seats(alone, 1)).toEqual([]);
});

test("what it costs in the file", () => {
  const free = (n: number) => Array.from({ length: n }, (_, i) => ({ x: 1200 + i * 137, y: 2350, z: 250 + i * 91, yaw: (i * 90) % 360, scale: 100 }));
  const fixes = Array.from({ length: 60 }, (_, i): Fix => ({ to: 1 + (i % 8), side: i % 4, along: 100 + ((i * 397) % 2400), up: 400 + ((i * 251) % 2000), ...(i % 3 ? {} : { end: true as const }) }));
  const rooms = Array.from({ length: 8 }, (_, i) => room({ x: i * 7000 - 28000 }));
  const size = (s: Studio) => deflateRawSync(recipeText({ ...newRecipe(1), studio: s })).length;
  const none = size(layout({ ...studio(), blocks: rooms })), m = model("wall");
  const loose = size(layout({ ...studio(), blocks: rooms, models: [{ hash: assetId(m), model: m, poses: free(60) }] })), held = size(world(rooms, asset(m, ...fixes)));
  const line = size(world(rooms, asset(m, { to: 1, side: 0, gap: 1000, up: 1500 })));
  console.log("bytes, compressed: 60 free " + (loose - none) + ", 60 fastened " + (held - none) + ", one row " + (line - none));
  expect((held - loose) / 60).toBeLessThan(25);
});
