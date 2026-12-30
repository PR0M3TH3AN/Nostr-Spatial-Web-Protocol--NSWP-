import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { drawsAll, regions, Rooms, RoomView, uncovered } from "../src/room-view.js";
import { TerrainMesh, ViewInstances } from "../src/visibility.js";
import { original, profiles } from "../src/catalog.js";
import { site } from "../src/fx-data.js";
import { wallRuns } from "../src/voxel/architecture.js";
import { footprint, layout, studio, type Block, type Studio } from "../src/voxel/studio.js";

const room = (x = 0, z = 0, more: Partial<Block> = {}): Block => ({ ...footprint("room", [x, 0, z], [x + 6, 0, z + 5], 500, 3000, 200, "gray"), roof: true, ...more });
function world(blocks: Block[], joints?: Studio["joints"]) {
  const scene = new T.Scene(), model = new T.Group(), b = new Blockout(scene, model, groundMaterial());
  scene.add(model);
  b.apply(layout({ ...studio(), blocks, joints }));
  return { scene, model, b };
}
const turned = (angle: number) => ({ angle, x: 3000, z: 2500 });
const window = { wall: "-X" as const, offset: 0, width: 1500, sill: 900, height: 1000 };
const houses: [string, Block[], Studio["joints"]?][] = [
  ["one room with a door", [room()]],
  ["a door and a window", [room(0, 0, { openings: [window] })]],
  ["a room turned by 30 degrees", [room(0, 0, { openings: [window], frame: turned(3000) })]],
  ["one wall gone", [room(0, 0, { gone: ["+X"] })]],
  ["two rooms, one door between them", [room(), room(6, 0, { openings: [{ ...window, wall: "+X" }] })], [[0, 1]] as unknown as Studio["joints"]],
];

// A busy machine may need longer for a first look than a picture allows. Here time stands still, but where it is what is tested.
beforeEach(() => void vi.spyOn(performance, "now").mockReturnValue(1000));
afterEach(() => void vi.restoreAllMocks());

it("finds what of a side stays open, to the millimetre", () => {
  expect(uncovered([0, 0, 4, 3], [[0, 0, 4, 3]])).toEqual([]);
  expect(uncovered([0, 0, 4, 3], [[-1, -1, 1.5, 4], [2.5, -1, 5, 4], [1, 2, 3, 4]])).toEqual([[1.5, 0, 2.5, 2]]);
  expect(uncovered([0, 0, 4, 3], [[0, 0, 2.0002, 3], [2.0004, 0, 4, 3]])).toEqual([]);
  expect(uncovered([0, 0, 4, 3], [[0, 0, 2, 3], [2.004, 0, 4, 3]])).toEqual([[2, 0, 2.004, 3]]);
  expect(uncovered([0, 0, 4, 3], [])).toEqual([[0, 0, 4, 3]]);
});

it.each(houses)("leaves out only what no ray from either eye can reach: %s", (_, blocks, joints) => {
  const { b } = world(blocks, joints), walls = b.roomGeometry, rooms = new Rooms(walls, b.state.blocks);
  let seed = 4711, left = 0, reached = 0;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296), v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const solid = walls.plans.flatMap((p) => walls.parts.slice(p.start, p.end).filter((w) => !w.sliding && !w.detail && !w.optional && !w.ramp && !w.stringer).map((w) => ({ box: w.box, into: p.inverse })));
  const stopped = (from: T.Vector3, to: T.Vector3) => solid.some(({ box, into }) => { const a = from.clone().applyMatrix4(into), e = to.clone().applyMatrix4(into), hit = new T.Ray(a, e.clone().sub(a).normalize()).intersectBox(box, new T.Vector3()); return hit && a.distanceTo(hit) < a.distanceTo(e); });
  for (let i = 0; i < 1500; i++) {
    // Every other time with the head close to a wall, the floor or the ceiling, or in a corner.
    const near = (a: number, z: number) => { const r = random(); return i % 2 ? a + (z - a) * r : r < .4 ? a : r > .6 ? z : (a + z) / 2; };
    const eye = v(near(.31, 5.69), near(.11, 2.79), near(.31, 4.69)).applyMatrix4(walls.plans[0]!.matrix), cell = rooms.at(eye);
    if (!cell) continue;
    const plan = walls.plans[cell.block]!, middle = v(-20 + 45 * random(), -4 + 12 * random(), -20 + 45 * random()), box = new T.Box3().setFromCenterAndSize(middle, v(.2 + 5 * random(), .2 + 3 * random(), .2 + 5 * random()));
    // In the frame of the room, as they are asked for there.
    if (box.intersectsBox(cell.box.clone().expandByScalar(.3))) continue;
    const seen = regions(rooms, cell, eye.clone().applyMatrix4(plan.inverse), () => true);
    const shown = seen.some((r) => (!r.room || box.intersectsBox(r.room.box)) && r.planes.every((p) => p.x * (p.x > 0 ? box.max.x : box.min.x) + p.y * (p.y > 0 ? box.max.y : box.min.y) + p.z * (p.z > 0 ? box.max.z : box.min.z) + p.w >= 0));
    const free = Array.from({ length: 24 }, (_, k) => {
      const to = v(box.min.x + (box.max.x - box.min.x) * random(), box.min.y + (box.max.y - box.min.y) * random(), box.min.z + (box.max.z - box.min.z) * random()).applyMatrix4(plan.matrix), a = k * 1.3;
      return !stopped(eye.clone().add(v(Math.cos(a) * .034, 0, Math.sin(a) * .034)), to);
    }).some(Boolean);
    if (free) reached++;
    if (!shown) { left++; expect(free, `eye ${eye.toArray()} box ${box.min.toArray()} ${box.max.toArray()}`).toBe(false); }
  }
  expect(left).toBeGreaterThan(300);
  expect(reached).toBeGreaterThan(5);
});

it("looks from one room through the next one, and shows of the land only what its window shows", () => {
  const { b } = world(houses[4]![1], houses[4]![2]), rooms = new Rooms(b.roomGeometry, b.state.blocks), cell = rooms.at(new T.Vector3(3, 1.6, 2.5))!;
  const seen = regions(rooms, cell, new T.Vector3(3, 1.6, 2.5), (h) => h.max.x > 5);
  expect(seen.map((r) => r.room?.block)).toContain(1);
  expect(seen.some((r) => !r.room)).toBe(true);
  // Without that window the second room is closed, but for its own entrance.
  const shut = world([room(), room(6, 0)], houses[4]![2]).b, two = new Rooms(shut.roomGeometry, shut.state.blocks), c = two.at(new T.Vector3(3, 1.6, 2.5))!;
  expect(regions(two, c, new T.Vector3(3, 1.6, 2.5), (h) => h.max.x > 11).filter((r) => !r.room)).toEqual([]);
});

function stage(blocks: Block[]) {
  const { scene, model, b } = world(blocks), view = new RoomView(), shadows: string[] = [];
  const add = <O extends T.Object3D>(name: string, o: O, home: T.Object3D = model) => { o.name = name; home.add(o); return o; };
  const patch = (x: number, y: number, z: number, w = 8) => { const g = new T.PlaneGeometry(w, w).rotateX(-Math.PI / 2).translate(x, y, z); g.computeBoundingBox(); return new TerrainMesh(g, new T.MeshBasicMaterial()); };
  const sky = add("forge-daylight", new T.Mesh(new T.SphereGeometry(500), new T.MeshBasicMaterial()), scene), sea = add("forge-ocean", new T.Mesh(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, -20, 0), new T.MeshBasicMaterial()));
  sky.frustumCulled = sea.frustumCulled = false;
  const behind = add("chunk behind", patch(3, -.6, -20)), below = add("chunk below", patch(3, -.1, 2.5, 30)), front = add("chunk front", patch(3, -.6, 14));
  const all = [sky, sea, behind, below, front];
  const renderer = { shadowMap: { render: () => { shadows.push(all.filter((o) => o.visible).map((o) => o.name).join()); } } } as unknown as T.WebGLRenderer;
  const camera = new T.PerspectiveCamera(100, 1, .05, 2000), look = (from: number[], to: number[]) => { camera.position.fromArray(from); camera.lookAt(new T.Vector3().fromArray(to)); camera.updateMatrixWorld(); };
  scene.updateMatrixWorld();
  const inView = (o: T.Mesh) => o.visible && (!o.frustumCulled || o.intersectsFrustum(new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))));
  /** One picture: what three sends of it, and all is back after it. */
  const draw = (walls: Parameters<RoomView["begin"]>[4] = b) => { view.begin(renderer, scene, model, camera, walls); const sent = all.filter(inView).map((o) => o.name); view.end(); expect(all.every((o) => o.visible)).toBe(true); return sent; };
  return { scene, model, b, view, renderer, camera, look, draw, inView, shadows, all, add, patch };
}
const inside = [3, 1.6, 2.5];

it("sends neither land nor sky while no opening is in view, and all of it as soon as the door is", () => {
  const s = stage([room()]);
  s.look(inside, [3, 1.6, 0]);
  // The first time all that is in view goes to the chip as ever.
  expect(s.draw()).toEqual(["forge-daylight", "forge-ocean", "chunk behind", "chunk below"]);
  expect(s.draw()).toEqual([]);
  s.look(inside, [3, 1.6, 5]);
  s.draw();
  expect(s.draw()).toEqual(["forge-daylight", "forge-ocean", "chunk below", "chunk front"]);
  s.look(inside, [3, 1.6, 0]);
  expect(s.draw()).toEqual([]);
  expect(s.view.stats).toEqual({ left: 4, room: 0, openings: 0 });
  s.view.enabled = false;
  expect(s.draw()).toHaveLength(4);
});

it("gives everything back before the shadows are drawn, once per picture and for good", () => {
  const s = stage([room()]);
  s.look(inside, [3, 1.6, 0]);
  s.draw();
  for (let i = 0; i < 2; i++) {
    s.view.begin(s.renderer, s.scene, s.model, s.camera, s.b);
    expect(s.all.filter(s.inView).map((o) => o.name)).toEqual([]);
    s.renderer.shadowMap.render([], s.scene, s.camera);
  }
  expect(s.shadows).toEqual(Array(2).fill(s.all.map((o) => o.name).join()));
});

it("leaves nothing out for somebody outside, in a doorway, or while a room is cut open or being changed", () => {
  const s = stage([room()]);
  s.look(inside, [3, 1.6, 0]); s.draw(); s.look(inside, [3, 1.6, 5]); s.draw();
  for (const from of [[3, 1.6, 12], [3, 1.6, 4.9], [3, 9, 2.5]]) { s.look(from, [3, 1.6, 0]); expect(s.draw()).toEqual(s.all.filter(s.inView).map((o) => o.name)); expect(s.view.stats.left).toBe(0); }
  s.look(inside, [3, 1.6, 0]);
  expect(s.draw()).toEqual([]);
  for (const cut of [{ solidRoomWalls: false }, { groundCutaway: true }]) expect(s.draw({ roomGeometry: s.b.roomGeometry, state: s.b.state, solidRoomWalls: true, groundCutaway: false, ...cut })).toHaveLength(4);
  // A finish with holes in its picture, such as a grille.
  s.b.coatings.maps.cut = true;
  expect(s.draw()).toHaveLength(4);
  s.b.coatings.maps.cut = false;
  expect(s.draw()).toEqual([]);
  // A room without a roof has none of this.
  const open = stage([room(0, 0, { roof: undefined })]);
  open.look(inside, [3, 1.6, 0]); open.draw();
  expect(open.draw()).toContain("forge-daylight");
});

it("draws all of it for a head against the wall, whose one eye may look out through it", () => {
  const s = stage([room()]);
  s.look(inside, [3, 1.6, 0]); s.draw();
  expect(s.draw()).toEqual([]);
  // The walls start at .2 and the ceiling at 3.05, and an eye stands 3.4 cm beside the middle of the head.
  for (const n of [.02, .034, .06, .09]) for (const [from, to] of [[[3, 1.6, .2 + n], [0, 1.6, .2 + n]], [[.2 + n, 1.6, 2.5], [.2 + n, 1.6, 0]], [[3, 3.05 - n, 2.5], [3, 3.05 - n, 0]]] as const) {
    s.look([...from], [...to]);
    s.draw();
    expect(s.view.stats, from.join()).toEqual({ left: 0, room: -1, openings: 0 });
  }
  s.look([3, 1.6, .32], [0, 1.6, .32]);
  s.draw();
  expect(s.draw()).toEqual([]);
});

it("shows what comes in from outside with the same picture, however it was moved", () => {
  // Two copies and two patches, one on either side of the house: together they span it, and only a closer look tells that neither stands in it.
  const s = stage([room()]), m = new T.Matrix4(), one = new ViewInstances(new T.BoxGeometry(.3, .3, .3), new T.MeshBasicMaterial(), 2), g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute([3, .5, -6, 3.5, .5, -6, 3, .8, -6, 3, .5, 14, 3.5, .5, 14, 3, .8, 14], 3));
  g.computeBoundingBox();
  const whole = s.add("chunk whole", new TerrainMesh(g, new T.MeshBasicMaterial()));
  one.setMatrixAt(1, m.makeTranslation(3, .5, 14));
  const place = (z: number) => { one.setMatrixAt(0, m.makeTranslation(3, .5, z)); one.instanceMatrix.needsUpdate = true; whole.position.set(0, 0, z + 6); whole.updateMatrixWorld(); };
  s.add("forge-object", one); one.updateMatrixWorld();
  s.look(inside, [3, 1.2, 0]);
  const seen = () => { s.view.begin(s.renderer, s.scene, s.model, s.camera, s.b); const on = [one.visible, whole.visible]; s.view.end(); return on; };
  place(-6); seen();
  for (const [z, on] of [[-6, false], [1.2, true], [-6, false], [.9, true], [-3, false]] as const) { place(z); expect(seen(), String(z)).toEqual([on, on]); }
});

it("draws everything again where the address asks for it", () => {
  expect(["", "?tour=guard", "?outside=1", "?outside=all", "?tour=guard&costs=1&outside=all"].map((s) => drawsAll(s))).toEqual([false, false, false, true, true]);
});

it("counts a new window, a wall taken away and a wall put back with the very next picture", () => {
  const s = stage([room()]);
  s.look(inside, [0, 1.6, 2.5]); s.draw(); s.look(inside, [3, 1.6, 5]); s.draw(); s.look(inside, [0, 1.6, 2.5]);
  expect(s.draw()).not.toContain("forge-daylight");
  const build = (more: Partial<Block>) => s.b.apply(layout({ ...studio(), blocks: [room(0, 0, more)] }));
  build({ openings: [window] });
  expect(s.draw()).toContain("forge-daylight");
  build({});
  expect(s.draw()).not.toContain("forge-daylight");
  build({ gone: ["-X"] });
  expect(s.draw()).toContain("forge-daylight");
});

it("goes on showing land that breaks into the room, a batch with one such patch in it, and a plant in a pot", () => {
  const s = stage([room()]);
  const heap = s.add("chunk heap", s.patch(3, .4, 1, 2)), batch = s.add("forge-terrain-batch", s.patch(3, -.6, -20)), far = s.add("forge-terrain-batch", s.patch(3, -.6, -20));
  batch.userData.members = [s.all[2], heap]; far.userData.members = [s.all[2]];
  const pots = (z: number) => { const p = new ViewInstances(new T.BoxGeometry(.3, .3, .3), new T.MeshBasicMaterial(), 2); p.setMatrixAt(0, new T.Matrix4().makeTranslation(3, .5, z)); p.setMatrixAt(1, new T.Matrix4().makeTranslation(3, .5, -30)); return s.add("forge-pine", p); };
  const pot = pots(1), woods = pots(-12);
  s.model.updateMatrixWorld(true);
  s.look(inside, [3, 1.6, 0]);
  s.draw(); s.draw();
  s.view.begin(s.renderer, s.scene, s.model, s.camera, s.b);
  expect([heap, batch, far, pot, woods].map((o) => o.visible)).toEqual([true, true, false, true, false]);
  // Dug away a moment later: the same patch with other corners.
  s.view.end();
  heap.geometry.translate(0, -2, -4); heap.geometry.computeBoundingBox();
  s.draw();
  s.view.begin(s.renderer, s.scene, s.model, s.camera, s.b);
  expect(heap.visible).toBe(false);
  s.view.end();
});

it("works out one room a picture, and draws everything behind an opening until its turn has come", () => {
  const { b } = world(houses[4]![1].map(({ openings, ...r }) => r as Block), houses[4]![2]), rooms = new Rooms(b.roomGeometry, b.state.blocks), eye = new T.Vector3(3, 1.6, 2.5), east = (h: T.Box3) => h.max.x > 5 && h.max.z < 4.5;
  const picture = () => { rooms.may = 1; const cell = rooms.at(eye); return cell && regions(rooms, cell, eye, east).map((r) => r.room?.block ?? "open"); };
  expect([picture(), picture(), picture()]).toEqual([["open"], [1], [1]]);
  const late = new Rooms(b.roomGeometry, b.state.blocks);
  late.may = 0;
  expect(late.at(eye)).toBeUndefined();
});

it("counts a sliding door as open, and a room only where the opening leads into it", () => {
  const { b } = world([room(-6, 0), room(0, 0, { openings: [{ ...window, wall: "+X" }] })]), { parts, plans } = b.roomGeometry, eye = new T.Vector3(3, 1.6, 2.5);
  const at = (walls: typeof b.roomGeometry) => { const rooms = new Rooms(walls, b.state.blocks), cell = rooms.at(eye)!; return regions(rooms, cell, eye, () => true); };
  // The room to the left isn't what the window on the right shows.
  expect(at({ parts, plans }).filter((r) => !r.room)).toHaveLength(2);
  const door = { box: new T.Box3(new T.Vector3(0, 0, 4.8), new T.Vector3(6, 3, 5)), index: 1, floor: false, radius: 0 }, last = plans[1]!, more = [plans[0]!, { ...last, end: last.end + 1 }];
  expect(at({ parts: [...parts.slice(0, last.end), { ...door, sliding: true }], plans: more })).toHaveLength(2);
  expect(at({ parts: [...parts.slice(0, last.end), door], plans: more })).toHaveLength(1);
});

it("draws what it had no time to look at, and leaves it out a picture later", () => {
  const s = stage([room()]), g = new T.BufferGeometry();
  // On both sides of the house, so that only its corners tell that it doesn't stand in it.
  g.setAttribute("position", new T.Float32BufferAttribute([-9, 0, -9, -8, 3, -9, -9, 3, -8, 15, 0, -9, 14, 3, -9, 15, 3, -8], 3));
  g.computeBoundingBox(); g.boundingBox!.max.z = 9;
  const both = s.add("chunk both", new TerrainMesh(g, new T.MeshBasicMaterial()));
  both.updateMatrixWorld();
  s.look(inside, [3, 1.6, 0]);
  s.draw();
  let now = 0;
  const clock = vi.spyOn(performance, "now").mockImplementation(() => (now += 5)), out = () => { s.view.begin(s.renderer, s.scene, s.model, s.camera, s.b); const { visible } = both; s.view.end(); return visible; };
  const again = () => { g.getAttribute("position").needsUpdate = true; };
  again();
  expect(out()).toBe(true);
  clock.mockImplementation(() => now);
  expect(out()).toBe(false);
});

const wide = { wall: "-X" as const, offset: 0, width: 1500, sill: 900, height: 1000 }, narrow = { wall: "+X" as const, offset: -900, width: 500, sill: 1200, height: 400 };
const outline = [{ on: "-Z" as const, depth: -200, points: [[1500, 900], [3500, 900], [3500, 1900], [1500, 1900]] as [number, number][] }];
const dressed: [string, Partial<Block>][] = [
  ["the windows of its style", { windows: true, trim: true }],
  ["openings of its own", { openings: [wide, narrow], trim: true }],
  ["all that can be fitted", { openings: [wide, narrow], fittings: ["skirting", "cornice", "frames", "door"] }],
  ["an outline cut through a wall", { cuts: outline, trim: true, fittings: ["frames"] }],
  ["a floor above", { w: 9000, d: 8000, windows: true, trim: true, floors: { above: "+X" } }],
  ["a loft", { d: 9000, h: 6000, windows: true, trim: true, openings: [{ ...wide, wall: "+X" }], loft: { rise: 3000, side: "left", bay: 1200 } }],
];
it.each(profiles.flatMap((profile) => dressed.map(([name, more]) => [profile, name, more] as const)))("keeps every window and entrance open, whatever hangs in it: %s, %s", (profile, _, more) => {
  const { b } = world([room(0, 0, { profile, ...more })]), block = b.state.blocks[0]!, rooms = new Rooms(b.roomGeometry, b.state.blocks);
  const cell = rooms.at(new T.Vector3(1.2, 1.6, 1.2))!;
  const open = wallRuns({ ...block, fittings: ["frames"] }, {}).flatMap(({ side, bays }) => bays.map((o) => ({ side, from: o.center - o.width / 2, to: o.center + o.width / 2, low: o.sill, high: o.head })));
  if (more.loft) open.push({ side: "+X", from: 3750, to: 5250, low: 900, high: 1900 }, { side: "+Z", from: 2500, to: 3500, low: 0, high: 2100 });
  if (more.cuts) open.push({ side: "-Z", from: 1500, to: 3500, low: 900, high: 1900 });
  expect(open.length).toBeGreaterThan(1);
  // The whole of it, not only its middle: a bar or a pane that counted as wall would cut it in two.
  for (const o of open) {
    const u = o.side.endsWith("X") ? "z" : "x", start = block[u];
    expect(cell.holes.some((h) => h.axis === (u === "z" ? "x" : "z") && h.far === o.side.startsWith("+") && h.min[u] * 1000 <= start + o.from + 1 && h.max[u] * 1000 >= start + o.to - 1 &&
      h.min.y * 1000 <= block.y + o.low + 1 && h.max.y * 1000 >= block.y + o.high - 1), JSON.stringify(o)).toBe(true);
  }
});

it("knows nothing of a pane: glass is no part of a building", () => {
  const plain = world([room(0, 0, { openings: [wide] })]).b, scene = new T.Scene(), glazed = new Blockout(scene, new T.Group(), groundMaterial());
  const pane = { ...site("Glass"), x: 100, y: 1400, z: 2500, w: 1500, h: 1000, yaw: 90 };
  glazed.apply(layout({ ...studio(), blocks: [room(0, 0, { openings: [wide] })], effects: [pane] }));
  expect(glazed.state.effects).toHaveLength(1);
  expect(glazed.roomGeometry.parts.map((p) => p.box)).toEqual(plain.roomGeometry.parts.map((p) => p.box));
});

it.each(["gray", "orange"] as const)("draws everything where a picture with holes lies on one face alone: %s", (slot) => {
  const s = stage([room()]), other = slot === "gray" ? "orange" : "gray";
  s.look(inside, [3, 1.6, 0]); s.draw(); s.look(inside, [3, 1.6, 5]); s.draw(); s.look(inside, [3, 1.6, 0]);
  const build = (holes: boolean) => {
    const before = studio();
    s.b.apply(layout({ ...before, blocks: [room(0, 0, { finish: other, skins: [{ on: "-Z", side: "in", finish: slot }] })],
      paint: { ...original, effects: { pack: { slot, repeat: 1000, mix: 100, maps: holes ? { Opacity: btoa("\0".repeat(1024)) } : { Roughness: btoa("\x80".repeat(1024)) } } } } as Studio["paint"] }));
  };
  build(false);
  expect(s.draw()).toEqual([]);
  build(true);
  expect(s.b.solidRoomWalls).toBe(false);
  expect(s.draw()).toHaveLength(4);
  build(false);
  expect(s.draw()).toEqual([]);
});
