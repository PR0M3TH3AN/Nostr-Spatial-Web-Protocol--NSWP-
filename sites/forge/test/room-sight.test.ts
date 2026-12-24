import { ArrayCamera, BoxGeometry, BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, type InstancedMesh } from "three";
import { describe, expect, test } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { drawnFirst, RoomDraws } from "../src/room-draws.js";
import { ViewInstances, Visibility } from "../src/visibility.js";
import { architecture } from "../src/voxel/architecture.js";
import { toPlan } from "../src/voxel/frame.js";
import { seam, sockets, type Joint } from "../src/voxel/joints.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";
import { holes, RoomSight, type Leaf, type Rect } from "../src/room-sight.js";
import { Motion } from "../src/timeline.js";
import { site, type Site } from "../src/fx-data.js";
import { bunker, rooms as bunkerRooms, signals } from "../src/bunker.js";

const T = 200;
const room = (x: number, z: number, w: number, d: number, more: Partial<Block> = {}): Block =>
  ({ type: "room", x, y: 1000, z, w, d, h: 3000, thickness: T, finish: "gray", roof: true, ...more });
const same = new Matrix4();
const sight = (blocks: Block[], joints?: Joint[], doors?: Leaf[]) => {
  const s = new RoomSight(), checked = layout({ ...studio(), blocks, joints });
  s.build(checked.blocks, checked.joints, undefined, doors);
  s.shut.fill(1);
  return s;
};
/** One eye, 90° wide and high. In m, looking at a point. */
function eye(at: number[], to: number[], fov = 90) {
  const c = new PerspectiveCamera(fov, 1, 0.05, 1000);
  c.position.set(at[0]!, at[1]!, at[2]!);
  c.lookAt(to[0]!, to[1]!, to[2]!);
  c.updateMatrixWorld(true);
  return c;
}
/** Two eyes this far apart, with the lopsided pictures of a headset. */
function pair(at: number[], to: number[], apart = 0.064) {
  const middle = eye(at, to), right = new Vector3().setFromMatrixColumn(middle.matrixWorld, 0);
  return new ArrayCamera([-1, 1].map((side) => {
    const c = middle.clone();
    c.position.addScaledVector(right, (side * apart) / 2);
    c.projectionMatrix.makePerspective(side < 0 ? -0.07 : -0.045, side < 0 ? 0.045 : 0.07, 0.055, -0.06, 0.05, 1000);
    c.updateMatrixWorld(true);
    return c;
  }));
}
const seen = (s: RoomSight, c: PerspectiveCamera | ArrayCamera) => { s.look(c, same); return [...s.seen]; };
const EYE = 2.6;

test("what is left of a wall is one rectangle for each hole", () => {
  const wall: Rect = [0, 0, 6000, 3000];
  expect(holes(wall, [])).toEqual([wall]);
  expect(holes(wall, [wall])).toEqual([]);
  expect(holes(wall, [[0, 0, 2000, 3000], [3500, 0, 6000, 3000], [2000, 2200, 3500, 3000]])).toEqual([[2000, 0, 3500, 2200]]);
  const cross = holes(wall, [[2000, 1000, 3000, 2000]]);
  expect(cross.reduce((n, r) => n + (r[2] - r[0]) * (r[3] - r[1]), 0)).toBe(18e6 - 1e6);
});

describe("by hand", () => {
  // Doors all at +Z by default, so the last room of a row gets its door at a side nobody looks at.
  const row = [room(0, 0, 6000, 5000, { door: "-X" }), room(6000, 0, 6000, 5000), room(12000, 0, 6000, 5000)];

  test("two rooms with a door: the other is there only towards the door", () => {
    const s = sight(row.slice(0, 2), [[0, 1]]);
    expect(seen(s, eye([3, EYE, 2.5], [9, EYE, 2.5]))).toEqual([1, 1]);
    expect(seen(s, eye([3, EYE, 2.5], [3, EYE, 0]))).toEqual([1, 0]);
    expect(s.stats.all).toBe("");
    // Without a passage the rooms are shut off from each other.
    expect(seen(sight(row.slice(0, 2)), eye([3, EYE, 2.5], [9, EYE, 2.5]))).toEqual([1, 0]);
  });

  test("a room through two doors in a row, and not from the side", () => {
    const s = sight(row, [[0, 1], [1, 2]]);
    expect(seen(s, eye([1, EYE, 2.5], [9, EYE, 2.5]))).toEqual([1, 1, 1]);
    // From the corner the line through the first door meets the wall of the second room.
    expect(seen(s, eye([5, EYE, 0.5], [6, EYE, 2.5]))).toEqual([1, 1, 0]);
  });

  test("a corridor round a corner", () => {
    const s = sight([room(0, 0, 12000, 3000, { door: "-X", gone: ["+X"] }), room(12000, 0, 3000, 12000, { door: "+Z", gone: ["-X"] }), room(15000, 9000, 6000, 3000, { door: "+X", gone: ["-X"] })]);
    // From the far end of the first arm only the corner of the second is in sight.
    expect(seen(s, eye([1, EYE, 1.5], [12, EYE, 1.5]))).toEqual([1, 1, 0]);
  });

  test("a window shows the room behind it, and the open air shows what stands in it", () => {
    const s = sight([room(0, 0, 6000, 5000, { door: "-X", openings: [{ wall: "+Z", offset: 0, width: 1200, sill: 900, height: 1200 }] }),
      room(0, 12000, 6000, 5000, { door: "+Z" }), room(20000, 0, 6000, 5000)]);
    expect(seen(s, eye([3, EYE, 2], [3, EYE, 5]))).toEqual([1, 1, 0]);
    expect(seen(s, eye([3, EYE, 2], [3, EYE, 0]))).toEqual([1, 0, 0]);
  });

  test("a wall taken out opens the whole side", () => {
    const open = [room(0, 0, 6000, 5000, { door: "-X", gone: ["+X"] }), room(6000, 0, 6000, 5000, { door: "+X", gone: ["-X"] })];
    expect(seen(sight(open), eye([5, EYE, 0.5], [6, EYE, 4.5], 40))).toEqual([1, 1]);
    // One side taken out and the other still standing: that wall is the neighbour's, and it is drawn.
    expect(seen(sight([open[0]!, { ...open[1]!, gone: undefined }]), eye([3, EYE, 2.5], [6, EYE, 2.5]))).toEqual([1, 1]);
  });

  test("an open top shows what is higher, and not the rooms beside it", () => {
    const s = sight([room(0, 0, 6000, 5000, { door: "-X", roof: undefined }), room(6000, 0, 6000, 5000, { door: "+X" }), room(6000, 5000, 6000, 5000, { h: 9000 })]);
    expect(seen(s, eye([1, EYE, 1], [6, 6, 5]))).toEqual([1, 1, 1]); // the roof of the second is higher than the open edge
    const flat = sight([room(0, 0, 6000, 5000, { door: "-X", roof: undefined }), room(6000, 0, 6000, 5000, { door: "+X", roof: undefined })]);
    expect(seen(flat, eye([1, EYE, 1], [6, 6, 1]))).toEqual([1, 0]);
  });

  test("a room with stairs and an upper floor is one room, and its steps outside belong to it", () => {
    const inn = room(0, 0, 8000, 9000, { h: 6000, loft: { rise: 3000, side: "left", bay: 1200 }, windows: true, door: "+Z" });
    const s = sight([inn, room(20000, 0, 4000, 4000, { steps: 1200, y: 2200, door: "-X" })]);
    expect(seen(s, eye([4, 5.6, 1], [4, 5.6, 8]))[0]).toBe(1);
    expect(s.stats.all).toBe("");
    // Through the upper side window, towards the other house and its steps.
    expect(seen(s, eye([4, 5.6, 4.5], [20, 3, 2]))).toEqual([1, 1]);
  });

  test("a storey above is shut off by its floor, and an open room below it shows only that floor", () => {
    const up = room(0, 0, 6000, 5000, { y: 4380 }), s = sight([room(0, 0, 6000, 5000), up, room(6000, 0, 6000, 5000, { y: 4380, door: "+X" })], [[1, 2]]);
    expect(seen(s, eye([3, EYE, 2], [3, 4, 2.2]))).toEqual([1, 0, 0]);
    const low = sight([room(0, 0, 6000, 5000, { roof: undefined }), { ...up, y: 4200 }, room(6000, 0, 6000, 5000, { y: 4200, door: "+X" })], [[1, 2]]);
    expect(seen(low, eye([3, EYE, 2], [3, 4, 2.2]))).toEqual([1, 1, 0]);
  });

  test("eyes 64 mm apart at a door's edge give one answer that holds for both", () => {
    const s = sight(row, [[0, 1], [1, 2]]);
    // Both doors run from z 1.75 to 3.25. Slide along beside the first until the last room comes past its edge.
    let onlyOne = 0;
    for (let z = 0.3; z < 4.7; z += 0.01) for (const x of [3, 5.3, 5.6, 5.75]) {
      const both = pair([x, EYE, z], [x + 1, EYE, z]), one = both.cameras.map((c) => seen(s, c as PerspectiveCamera)[2]!);
      onlyOne += Number(one[0] !== one[1]);
      expect(seen(s, both)[2]).toBeGreaterThanOrEqual(Math.max(...one));
    }
    expect(onlyOne).toBeGreaterThan(0);
  });

  test("outside, above, in a wall and in a flat picture everything is drawn", () => {
    const s = sight(row, [[0, 1], [1, 2]]);
    for (const [at, why] of [[[3, EYE, 20], "outside"], [[3, 40, 2], "outside"], [[3, EYE, 0.1], "in a wall"]] as const) {
      expect(seen(s, eye([...at], [3, 1, 3]))).toEqual([1, 1, 1]);
      expect(s.stats.all).toBe(why);
    }
  });

  test("a ball is seen where its room is, and not behind the wall", () => {
    const s = sight(row, [[0, 1], [1, 2]]);
    s.look(eye([1, EYE, 2.5], [9, EYE, 2.5]), same);
    expect([s.sees(9, 2, 2.5, 0.3), s.sees(9, 2, 0.6, 0.3), s.sees(15, 2, 2.5, 0.3)]).toEqual([true, false, true]);
  });

  test("a room stays drawn for a moment after it went out of sight, and is back at once", () => {
    const s = sight(row.slice(0, 2), [[0, 1]]), to = eye([3, EYE, 2.5], [9, EYE, 2.5]), away = eye([3, EYE, 2.5], [3, EYE, 0]);
    s.look(to, same); s.settle();
    s.look(away, same);
    expect([s.settle(), ...s.drawn]).toEqual([false, 1, 1]);
    for (let i = 0; i < 60; i++) { s.look(away, same); s.settle(); }
    expect([...s.drawn]).toEqual([1, 0]);
    s.look(to, same);
    expect([s.settle(), ...s.drawn]).toEqual([true, 1, 1]);
  });
});

describe("closed doors", () => {
  // Two rooms with a passage of 1.5 m between them, from z 1.75 to 3.25. The shared wall runs from x 5.8 to 6.2.
  const two = [room(0, 0, 6000, 5000, { door: "-X" }), room(6000, 0, 6000, 5000)], joints: Joint[] = [[0, 1]];
  const leaf = (more: Partial<Leaf> = {}): Leaf => ({ x: 5900, y: 2150, z: 2500, w: 1700, h: 2300, d: 100, yaw: 90, ...more });
  const west = eye([3, EYE, 2.5], [9, EYE, 2.5]), east = eye([9, EYE, 2.5], [3, EYE, 2.5]);
  const both = (doors: Leaf[], blocks = two) => { const s = sight(blocks, joints, doors); return [seen(s, west), seen(s, east)]; };

  test("a closed door hides the room behind it, from both sides", () => {
    const s = sight(two, joints, [leaf()]);
    expect(seen(s, west)).toEqual([1, 0]);
    expect(s.stats).toMatchObject({ all: "", shut: 1 });
    // The door stands in the first room's half of the wall, so from the other side that half's edges show, and no more.
    expect(seen(s, east)).toEqual([1, 1]);
    expect([s.sees(5.9, 2.2, 2.5, 0.1), s.sees(5, 2, 2.5, 0.3), s.sees(3, 2, 2.5, 0.3)]).toEqual([true, false, false]);
    s.look(west, same);
    expect([s.sees(5.9, 2.2, 2.5, 0.1), s.sees(6.6, 2, 2.5, 0.3)]).toEqual([true, false]);
    s.shut.fill(0);
    expect([seen(s, west), seen(s, east), s.stats.shut]).toEqual([[1, 1], [1, 1], 0]);
  });

  test("a third room is out of sight behind the edges of a closed door", () => {
    const row = [room(-6000, 0, 6000, 5000, { door: "-X" }), ...two.map((b) => ({ ...b }))], s = sight(row, [[0, 1], [1, 2]], [leaf()]);
    expect(seen(s, eye([11, EYE, 2.5], [0, EYE, 2.5]))).toEqual([0, 1, 1]);
    s.shut.fill(0);
    expect(seen(s, eye([11, EYE, 2.5], [0, EYE, 2.5]))).toEqual([1, 1, 1]);
  });

  test("any gap leaves it open: too narrow, too low, too high up, beside, away from the wall, a little turned", () => {
    const open = [[1, 1], [1, 1]];
    for (const more of [{ w: 1490 }, { h: 2100, y: 2050 }, { y: 2350 }, { z: 2620 }, { x: 5700 }, { x: 5740, d: 100 }, { yaw: 0 }, { yaw: 60 }, { d: 10 }])
      expect(both([leaf(more)]), JSON.stringify(more)).toEqual(open);
    // Flat against the wall, with its edges over the wall's: shut. The same with its edges level with the hole's: a crack.
    expect(both([leaf({ x: 5750 })])[0]).toEqual([1, 0]);
    expect(both([leaf({ x: 5750, w: 1500 })])).toEqual(open);
    // Within the wall, level edges are fine, and so is a turn of a degree when it stays covered.
    expect(both([leaf({ w: 1500 })])[0]).toEqual([1, 0]);
    expect(both([leaf({ yaw: 91 })])[0]).toEqual([1, 0]);
    expect(both([leaf({ yaw: 270 })])[0]).toEqual([1, 0]);
  });

  test("a door with a window in it is no closed door", () => {
    // It can only be made of pieces: four leaves round a hole. No single one covers the passage. Neither do two halves.
    const round = [leaf({ y: 1500, h: 1000 }), leaf({ y: 2950, h: 700 }), leaf({ z: 1900, w: 500 }), leaf({ z: 3100, w: 500 })];
    expect(both(round)).toEqual([[1, 1], [1, 1]]);
    expect(both([leaf({ z: 2075, w: 850 }), leaf({ z: 2925, w: 850 })])).toEqual([[1, 1], [1, 1]]);
    // A window beside a closed door still shows the next room.
    const cut = (wall: "+X" | "-X", window: boolean) => [{ wall, offset: 0, width: 1200, sill: 0, height: 2200 }, ...(window ? [{ wall, offset: 1500, width: 500, sill: 900, height: 900 }] : [])];
    const beside = (window: boolean) => [{ ...two[0]!, openings: cut("+X", window) }, { ...two[1]!, openings: cut("-X", window) }];
    for (const window of [false, true]) expect(seen(sight(beside(window), undefined, [leaf()]), west)).toEqual([1, Number(window)]);
  });

  test("in the doorway, and close to the door, it counts as open", () => {
    const s = sight(two, joints, [leaf()]);
    // In the passage between the door and the other room, right against the door, and 25 cm off: near enough to look into it.
    for (const x of [6.1, 5.96, 5.84, 5.7]) expect(seen(s, eye([x, EYE, 2.5], [x < 5.9 ? 9 : 3, EYE, 2.5])), "x " + x).toEqual([1, 1]);
    expect(seen(s, eye([5.5, EYE, 2.5], [9, EYE, 2.5]))).toEqual([1, 0]);
    // Two eyes 64 mm apart, all along the door and at every distance: never less than either eye alone.
    let shut = 0;
    for (let z = 0.4; z < 4.6; z += 0.1) for (const x of [5.3, 5.5, 5.6, 5.65, 5.7]) {
      const two = pair([x, EYE, z], [9, EYE, 2.5]), one = two.cameras.map((c) => seen(s, c as PerspectiveCamera)[1]!), at = seen(s, two)[1]!;
      expect(at).toBeGreaterThanOrEqual(Math.max(...one));
      shut += 1 - at;
    }
    expect(shut).toBeGreaterThan(50);
  });

  test("it opens in the frame it starts to move, and shuts when it is back", () => {
    const g: Site = { ...site("Gate"), x: 5900, y: 2150, z: 2500, w: 1700, h: 2300, d: 100, yaw: 90, track: { ...site("Gate").track!, dx: 0, dy: 0, dz: 1700, duration: 1000, delay: 0 } };
    const m = new Motion(g, new Vector3(5.9, 2.15, 2.5)), away = new Vector3(0, 0, 0), s = sight(two, joints, [leaf()]);
    const frame = (dt: number, on: boolean) => { m.gate(dt, on, true, away); s.shut[0] = Number(m.resting); return seen(s, west)[1]; };
    expect(frame(0.014, false)).toBe(0);
    expect(frame(0.001, true)).toBe(1);
    expect(m.target.z).toBeLessThan(2.5001); // moved by less than a tenth of a millimetre
    for (let i = 0; i < 100; i++) expect(frame(0.014, true)).toBe(1);
    expect(m.state).toBe("");
    let back = 0;
    while (m.time > 0) { const now = frame(0.014, false); if (m.time > 0) { back++; expect(now).toBe(1); } }
    expect(back).toBeGreaterThan(60);
    expect(frame(0.014, false)).toBe(0);
  });

  test("the bunker: its closed doors hide what is behind them", () => {
    const st = bunker().studio!, at = (name: string) => bunkerRooms.indexOf(name as (typeof bunkerRooms)[number]);
    const gates = st.effects!.filter((e) => e.kind === "Gate"), s = new RoomSight();
    s.build(st.blocks, st.joints, st.stairs, gates);
    const look = (a: number[], b: number[], open: number) => { gates.forEach((g, i) => { s.shut[i] = Number(g.channel !== open); }); return seen(s, eye(a, b, 50)); };
    const corridor = [0, 1.6, -8.5], stairs = [0, -1.4, -22.5], flooded = [7, -1.4, -22.5], lobby = [15, 1.6, -13.5];
    // Straight at the lab's door, clear of the window beside it.
    expect([look(corridor, [6, 1.6, -8.5], 0)[at("lab")], look(corridor, [6, 1.6, -8.5], signals.labDoor)[at("lab")]]).toEqual([0, 1]);
    const down = look(stairs, flooded, 0), through = look(stairs, flooded, signals.lowerDoor);
    for (const name of ["flooded", "pumps", "vault", "escape stairs"]) expect([name, down[at(name)], through[at(name)]]).toEqual([name, 0, 1]);
    // The wall that holds back the hill outside.
    const yard = st.blocks.findIndex((b) => b.type === "wall" && b.x === 16500);
    expect([look(lobby, [23, 1.6, -13.5], 0)[yard], look(lobby, [23, 1.6, -13.5], signals.escapeDoor)[yard]]).toEqual([0, 1]);
  });
});

// The test that matters: straight lines against the very boxes that are drawn. Whatever a line from an eye meets has to be
// drawn, and so has every room it went through on its way.
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <V,>(r: Rand, list: readonly V[]) => list[Math.floor(r() * list.length)]!;
const sides = ["+X", "-X", "+Z", "-Z"] as const;

/** Rooms on a grid, some levels, some gaps, and things that stand about or run into each other. */
function building(r: Rand) {
  const xs = [0], zs = [0], n = 2 + Math.floor(r() * 3), m = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) xs.push(xs.at(-1)! + pick(r, [3000, 4000, 6000, 7500]));
  for (let i = 0; i < m; i++) zs.push(zs.at(-1)! + pick(r, [3000, 4500, 6000]));
  const t = pick(r, [100, 200, 300]), levels = r() < 0.4 ? 2 : 1, blocks: Block[] = [];
  const frame = r() < 0.3 ? { angle: 1 + Math.floor(r() * 35998), x: 5000, z: 3000 } : undefined;
  const dressed = r() < 0.4;
  for (let l = 0; l < levels; l++) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    if (r() < 0.12) continue;
    const b: Block = { ...room(xs[i]!, zs[j]!, xs[i + 1]! - xs[i]!, zs[j + 1]! - zs[j]!), thickness: t, y: 1000 + l * (3000 + t), h: 3000, door: pick(r, sides) };
    // Two storeys either meet at a floor alone, or leave the roof between them.
    if (l < levels - 1 || r() < 0.35) delete b.roof;
    if (frame) b.frame = frame;
    if (r() < 0.25) b.gone = sides.filter(() => r() < 0.4).slice(0, 3);
    if (!b.gone?.length) delete b.gone;
    if (dressed) { b.trim = true; b.windows = true; b.profile = pick(r, ["timber", "civic", "hull", "tower"] as const); }
    const wall = sides.find((s) => s !== b.door && !b.gone?.includes(s));
    if (wall && r() < 0.5) b.openings = [{ wall, offset: 0, width: pick(r, [500, 1200, 1600]), sill: pick(r, [0, 600, 1200]), height: 0 }];
    if (b.openings) { const o = b.openings[0]!; o.height = o.sill ? 1000 : 2200; o.width = o.sill ? o.width : 1200; }
    blocks.push(b);
  }
  const wide = xs.at(-1)!, deep = zs.at(-1)!;
  // Set down anywhere: a room that runs into others, one at another angle, a wall and a slab.
  if (r() < 0.35) blocks.push({ ...room(Math.floor(r() * wide), Math.floor(r() * deep), 4000, 3500), thickness: t, y: 1000 + Math.floor(r() * 900), door: pick(r, sides) });
  if (r() < 0.35) blocks.push({ ...room(Math.floor(r() * wide), Math.floor(r() * deep), 5000, 4000), thickness: t, frame: { angle: 3000, x: 4000, z: 4000 }, gone: ["+X"] });
  if (r() < 0.5) blocks.push({ type: "wall", x: Math.floor(r() * wide), z: Math.floor(r() * deep), y: 1000, w: 3000, d: 200, h: 2500, thickness: 200, finish: "gray", ...(frame ? { frame } : {}) });
  if (r() < 0.3) blocks.push({ type: "floor", x: Math.floor(r() * wide), z: Math.floor(r() * deep), y: 2000, w: 2500, d: 2500, h: 200, thickness: 200, finish: "gray" });
  const joints: Joint[] = [];
  blocks.forEach((a, i) => blocks.forEach((b, j) => {
    if (j <= i || r() < 0.35) return;
    const s = seam(a, b);
    if (!s || a.gone?.includes(s.face) || b.gone?.some((f) => typeof f === "string" && f[1] === s.face[1] && f !== s.face)) return;
    try {
      const next: Joint[] = [...joints, [i, j]], ports = sockets(blocks, next);
      blocks.forEach((q, k) => architecture(q, ports[k]));
      joints.push([i, j]);
    } catch { /* That wall is taken already. */ }
  }));
  // Some openings may not fit their wall. Those rooms go without.
  const ports = sockets(blocks, joints);
  blocks.forEach((b, i) => { try { architecture(b, ports[i]); } catch { delete b.openings; } });
  return { blocks, joints };
}

type Solid = { block: number; box: number[]; c: number; s: number; fx: number; fz: number };
function solids(blocks: Block[], joints: Joint[]) {
  const ports = sockets(blocks, joints);
  return blocks.flatMap((b, block) => {
    const o = toPlan(b.frame, (b.frame?.x ?? 0) + 1000, b.frame?.z ?? 0), fx = (b.frame?.x ?? 0) / 1000, fz = (b.frame?.z ?? 0) / 1000;
    return architecture(b, ports[block]).map((p): Solid & { detail: boolean } =>
      ({ block, detail: !!p.detail, box: [p.x, p.y, p.z, p.x + p.w, p.y + p.h, p.z + p.d].map((v) => v / 1000), c: o.x / 1000 - fx, s: o.z / 1000 - fz, fx, fz }));
  });
}
/** Where a line enters a box, or Infinity. */
function meets(q: { box: number[]; c: number; s: number; fx: number; fz: number }, e: number[], d: number[]) {
  const x = e[0]! - q.fx, z = e[2]! - q.fz;
  const from = [q.fx + q.c * x + q.s * z, e[1]!, q.fz - q.s * x + q.c * z], dir = [q.c * d[0]! + q.s * d[2]!, d[1]!, -q.s * d[0]! + q.c * d[2]!];
  let lo = 0, hi = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dir[i]!) < 1e-12) { if (from[i]! < q.box[i]! || from[i]! > q.box[i + 3]!) return [Infinity, 0]; continue; }
    const a = (q.box[i]! - from[i]!) / dir[i]!, b = (q.box[i + 3]! - from[i]!) / dir[i]!;
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
  }
  return lo < hi ? [lo, hi] : [Infinity, 0];
}

/** Doors in the middles of walls, where the holes are: most of them fit, others are too small, beside, turned or off the wall. */
function doorsFor(r: Rand, blocks: Block[]): Leaf[] {
  const out: Leaf[] = [];
  for (const b of blocks) if (b.type === "room") for (const side of sides) {
    if (r() < 0.45) continue;
    const alongX = side[1] === "Z", plus = side[0] === "+", t = b.thickness, d = pick(r, [40, 60, 100, 200]);
    const into = r() < 0.75 ? t / 2 : r() < 0.6 ? t + d / 2 : Math.floor(r() * 600) - 100; // in the wall, flat against it, or anywhere near
    const far = alongX ? (plus ? b.z + b.d - into : b.z + into) : plus ? b.x + b.w - into : b.x + into;
    const middle = (alongX ? b.x + b.w / 2 : b.z + b.d / 2) + (r() < 0.8 ? 0 : Math.floor((r() - 0.5) * 900));
    const at = toPlan(b.frame, alongX ? middle : far, alongX ? far : middle), h = r() < 0.7 ? 2300 : pick(r, [1200, 2200, 3000]);
    const yaw = (alongX ? 0 : 90) - (b.frame?.angle ?? 0) / 100 + (r() < 0.75 ? 0 : (r() - 0.5) * 12) + 180 * Math.floor(r() * 2);
    out.push({ x: at.x, y: b.y + h / 2 + (r() < 0.9 ? 0 : 30), z: at.z, w: r() < 0.7 ? 1700 : pick(r, [1200, 1500, 900, 2600]), h, d, yaw });
  }
  return out;
}

test.each([["without doors", false], ["with closed doors", true]] as const)("whatever a straight line from either eye reaches is in the set, %s", (_, closed) => {
  let narrowed = 0, lines = 0, through = 0, left = 0, rooms = 0, shut = 0, onDoor = 0, more = 0;
  const missed: string[] = [];
  for (let seed = 1; seed <= 260; seed++) {
    const r = seeded(seed), made = building(r);
    let checked;
    try { checked = layout({ ...studio(), blocks: made.blocks, joints: made.joints }, 160000); } catch { continue; }
    const { blocks, joints = [] } = checked, s = new RoomSight();
    const doors = closed ? doorsFor(r, blocks) : [];
    s.build(blocks, joints, undefined, doors);
    // Some stand open, and an open one stops no line. Lines meet the closed ones as they are drawn, straight from the numbers.
    s.shut.forEach((_, i) => { s.shut[i] = Number(r() < 0.8); });
    const leaves = doors.flatMap((q, i) => (s.shut[i] ? [{ c: Math.cos(q.yaw * Math.PI / 180), s: -Math.sin(q.yaw * Math.PI / 180), fx: q.x / 1000, fz: q.z / 1000,
      box: [q.x - q.w / 2, q.y - q.h / 2, q.z - q.d / 2, q.x + q.w / 2, q.y + q.h / 2, q.z + q.d / 2].map((v) => v / 1000) }] : []));
    // Half of them with the short cuts for crowded buildings, which small ones would never need.
    if (seed % 2) Object.assign(s.limits, { times: 1, outside: seed % 4 === 1 ? 0 : 1 });
    const all = solids(blocks, joints);
    const cells = blocks.flatMap((b, block) => (b.type === "room" ? [{ ...all.find((q) => q.block === block)!, block, box: [b.x, b.y, b.z, b.x + b.w, b.y + b.h, b.z + b.d].map((v) => v / 1000) }] : []));
    for (let view = 0; view < 10; view++) {
      const home = pick(r, cells), h = home.box, u = [0.03, 0, 0.97][Math.floor(r() * 3)] || r(), v = r();
      const lx = h[0]! + 0.31 + u * (h[3]! - h[0]! - 0.62), lz = h[2]! + 0.31 + v * (h[5]! - h[2]! - 0.62), ey = h[1]! + 0.4 + r() * 2;
      const at = [home.fx + home.c * (lx - home.fx) - home.s * (lz - home.fz), ey, home.fz + home.s * (lx - home.fx) + home.c * (lz - home.fz)];
      const turn = r() * Math.PI * 2, tilt = (r() - 0.5) * 1.6;
      const camera = pair(at, [at[0]! + Math.cos(turn) * Math.cos(tilt), at[1]! + Math.sin(tilt), at[2]! + Math.sin(turn) * Math.cos(tilt)]);
      if (!s.look(camera, same)) continue;
      narrowed++;
      shut += Number(s.stats.shut > 0);
      if (s.stats.shut) {
        const now = [...s.seen], was = [...s.shut];
        s.shut.fill(0); s.look(camera, same); more += Number([...s.seen].some((v, i) => v > now[i]!));
        s.shut.set(was); s.look(camera, same);
      }
      left += s.stats.rooms - [...s.seen].filter((x, i) => x && blocks[i]!.type === "room").length; rooms += s.stats.rooms;
      for (const c of camera.cameras) {
        const e = new Vector3().setFromMatrixPosition(c.matrixWorld).toArray();
        for (let k = 0; k < 150; k++) {
          let d = new Vector3(r() * 2 - 1, r() * 2 - 1, 0.5).unproject(c).sub(new Vector3(...e)).normalize().toArray();
          // Every other line grazes an edge of something, within 2 mm: that is where a mistake would show.
          if (k % 2) {
            const q = leaves.length && k % 4 === 1 ? pick(r, leaves) : pick(r, all), b = [0, 1, 2].map((i) => q.box[r() < 0.5 ? i : i + 3]! + (r() - 0.5) * 0.004), i = Math.floor(r() * 3);
            b[i] = q.box[i]! + r() * (q.box[i + 3]! - q.box[i]!);
            const p = new Vector3(q.fx + q.c * (b[0]! - q.fx) - q.s * (b[2]! - q.fz), b[1], q.fz + q.s * (b[0]! - q.fx) + q.c * (b[2]! - q.fz));
            const on = p.clone().project(c);
            if (Math.abs(on.x) <= 1 && Math.abs(on.y) <= 1 && on.z < 1) d = p.sub(new Vector3(...e)).normalize().toArray();
          }
          let best = Infinity, block = -1;
          for (const q of all) { const [lo] = meets(q, e, d); if (lo! < best) { best = lo!; block = q.block; } }
          let door = false;
          for (const q of leaves) { const [lo] = meets(q, e, d); if (lo! < best) { best = lo!; block = -1; door = true; } }
          if (door) {
            onDoor++;
            if (!s.sees(e[0]! + d[0]! * best, e[1]! + d[1]! * best, e[2]! + d[2]! * best, 0)) missed.push(`seed ${seed} view ${view}: a door at ${best.toFixed(3)} m`);
          }
          lines++;
          if (block >= 0 && !s.seen[block]) missed.push(`seed ${seed} view ${view}: piece ${block} at ${best.toFixed(3)} m`);
          if (block >= 0 && !s.sees(e[0]! + d[0]! * best, e[1]! + d[1]! * best, e[2]! + d[2]! * best, 0)) missed.push(`seed ${seed} view ${view}: point on ${block} at ${best.toFixed(3)} m`);
          for (const q of cells) {
            const [lo, hi] = meets(q, e, d);
            if (lo! < best - 1e-6 && Math.min(hi!, best) - lo! > 1e-6) { through++; if (!s.seen[q.block]) missed.push(`seed ${seed} view ${view}: room ${q.block} from ${lo!.toFixed(3)} m`); }
          }
        }
      }
    }
  }
  process.stderr.write(JSON.stringify({ narrowed, lines, through, left, rooms, shut, more, onDoor, missed: missed.length }) + "\n");
  expect(missed.slice(0, 5)).toEqual([]);
  expect(narrowed).toBeGreaterThan(1000);
  // And it is worth something: a good part of the rooms is left out.
  expect(left / rooms).toBeGreaterThan(0.2);
  // Doors shut a way in many of these views, and in a good part of them that alone hides a room.
  if (closed) { expect(shut).toBeGreaterThan(300); expect(more).toBeGreaterThan(100); expect(onDoor).toBeGreaterThan(5000); }
}, 120_000);

describe("in the picture", () => {
  const away = eye([3, EYE, 2.5], [3, EYE, 0]), to = eye([1, EYE, 2.5], [9, EYE, 2.5]);
  const blocks = [room(0, 0, 6000, 5000, { door: "-X", trim: true }), room(6000, 0, 6000, 5000, { trim: true, windows: true }), room(12000, 0, 6000, 5000, { roofStyle: "hip" })];
  const made = () => {
    const model = new Group(), b = new Blockout(new Scene(), model, groundMaterial());
    b.apply(layout({ ...studio(), blocks, joints: [[0, 1], [1, 2]] }));
    b.sight.on = true;
    b.viewer(new Vector3(3, EYE, 2), false, false);
    model.updateMatrixWorld(true);
    ready(b);
    return { model, b };
  };
  /** A new building takes some frames to work out, and all of it is drawn meanwhile. */
  const ready = (b: Blockout) => { for (let i = 0; i < 500 && !b.look(away, true); i++) b.looked(); b.looked(); };
  const passed = (m: InstancedMesh) => {
    const out: string[] = [], at = new Matrix4(), before = m.count;
    m.onBeforeRender(undefined!, undefined!, undefined!, undefined!, undefined!, undefined!);
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, at); out.push(at.elements.map((v) => v.toFixed(4)).join()); }
    m.onAfterRender(undefined!, undefined!, undefined!, undefined!, undefined!, undefined!);
    expect(m.count).toBe(before);
    return out.sort();
  };
  test("the boxes and roofs of a hidden room are left out, its shadow is not, and all is back afterwards", () => {
    const { b } = made(), meshes = b.captureObjects() as InstancedMesh[];
    const all = meshes.map(passed), one = new Blockout(new Scene(), new Group(), groundMaterial());
    one.apply(layout({ ...studio(), blocks: [blocks[0]!] }));
    for (let i = 0; i < 60; i++) { b.look(away, true); b.looked(); }
    expect(b.look(away, true)).toBe(b.sight);
    expect([...b.sight.drawn]).toEqual([1, 0, 0]);
    const some = meshes.map(passed);
    expect(b.sight.stats).toMatchObject({ all: "", seen: 1, rooms: 3, drawn: 1, pieces: some[0]!.length, piecesAll: all[0]!.length });
    expect(some[0]!.length).toBeLessThan(all[0]!.length / 2);
    // Exactly the first room's own: the wall it shares has a passage, so only what lies left of the shared wall counts.
    expect(some[0]!.every((k) => Number(k.split(",")[12]) < 6.2)).toBe(true);
    expect(meshes.map((m) => m.count)).toEqual(all.map((l) => l.length)); // what the shadow pass draws
    b.looked();
    expect(meshes.map(passed)).toEqual(all);
    // Towards the doors everything is there at once, without a wait.
    b.look(to, true);
    expect(meshes.map(passed)).toEqual(all);
    b.looked();
    expect(b.look(away, false)).toBeUndefined();
    b.sight.on = false;
    expect(b.look(away, true)).toBeUndefined();
  });

  test("a changed distance or building is sorted again", () => {
    const { b } = made(), boxes = b.captureObjects()[0] as InstancedMesh;
    for (let i = 0; i < 60; i++) { b.look(away, true); b.looked(); }
    const kept = (b.look(away, true), passed(boxes));
    b.looked();
    b.viewer(new Vector3(3, EYE, 60), false, false); // the trim goes
    b.viewer(new Vector3(3, EYE, 2), false, false); // and comes back
    b.look(away, true);
    expect(passed(boxes)).toEqual(kept);
    b.looked();
    b.apply(layout({ ...studio(), blocks: blocks.slice(0, 1) }));
    b.look(eye([3, EYE, 20], [3, EYE, 0]), true);
    expect(b.sight.stats.all).toBe("outside");
    ready(b);
    b.look(away, true);
    expect(passed(boxes).length).toBe(boxes.count);
    b.looked();
  });

  test("copies and doors in a hidden room are left out, and a caster stays while a shadow is drawn", () => {
    const { model, b } = made(), copies = new ViewInstances(new BoxGeometry(0.4, 0.4, 0.4), new MeshBasicMaterial(), 4);
    copies.roomed = true;
    // Straight ahead behind the wall, in the first room, and out of doors behind the first room's back wall.
    [[9, 2.5], [3, 1], [3, -4]].forEach(([x, z], i) => copies.setMatrixAt(i, new Matrix4().makeTranslation(x!, 2, z!)));
    copies.count = 3;
    const root = new Group(), door = new Mesh(new BoxGeometry(1, 2, 0.1), new MeshBasicMaterial()), wheel = door.clone();
    root.userData.roomed = "each";
    door.position.set(3, 2, -3); wheel.position.set(3, 2, -3); wheel.castShadow = true;
    root.add(door, wheel); model.add(copies, root); model.updateMatrixWorld(true);
    const views = new Visibility(), draws = new RoomDraws(), sight = b.look(away, true);
    expect(sight).toBe(b.sight);
    views.begin(model, away, Infinity, sight);
    expect(views.stats).toEqual({ total: 3, selected: 1 });
    draws.begin(model, sight, true);
    expect([door.visible, wheel.visible]).toEqual([false, true]);
    draws.end();
    draws.begin(model, sight, false);
    expect([door.visible, wheel.visible]).toEqual([false, false]);
    draws.end(); views.end(model); b.looked();
    expect([door.visible, wheel.visible, copies.count]).toEqual([true, true, 3]);
    // Switched off, only the edge of the picture counts.
    views.begin(model, away, Infinity, undefined);
    expect(views.stats.selected).toBe(2);
    views.end(model);
  });
});

test("the largest building is worked out quickly, and a look has a fixed upper bound", () => {
  // 16 × 16 rooms with a passage in every shared wall: the worst there is for going from hole to hole.
  const blocks: Block[] = [], joints: Joint[] = [];
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    blocks.push(room(i * 4000 - 32000, j * 4000 - 32000, 4000, 4000, { door: i ? "-X" : "+X" }));
    if (i) joints.push([(i - 1) * 16 + j, i * 16 + j]);
    if (j) joints.push([i * 16 + j - 1, i * 16 + j]);
  }
  const checked = layout({ ...studio(), blocks, joints }), s = new RoomSight();
  let t = performance.now();
  s.build(checked.blocks, checked.joints);
  const built = performance.now() - t;
  let most = 0, looks = 0, gaveUp = 0, views = 0;
  const r = seeded(5), cameras = Array.from({ length: 400 }, () => {
    const at = [r() * 62 - 31, EYE, r() * 62 - 31], a = r() * 7;
    return pair(at, [at[0]! + Math.cos(a), EYE, at[2]! + Math.sin(a)]);
  });
  t = performance.now();
  for (const c of cameras) {
    if (s.look(c, same)) looks++; else gaveUp += Number(s.stats.all.startsWith("too many"));
    s.settle();
    most = Math.max(most, s.stats.ways); views = Math.max(views, s.stats.views);
  }
  process.stderr.write(JSON.stringify({ built, perLook: (performance.now() - t) / 400, looks, gaveUp, most, views }) + "\n");
  expect(most).toBeLessThanOrEqual(601);
  expect(looks).toBeGreaterThan(200);
});

test("everything that belongs to a piece moves with it", () => {
  const owners = [0, 1, 0, 2, 1, 2, 0], lanes = [1, 3, 16].map((n) => new BufferAttribute(Float32Array.from({ length: 7 * n }, (_, i) => Math.floor(i / n)), n));
  const names = [0, 1, 2, 3, 4, 5, 6], was = [...owners];
  const end = drawnFirst(lanes, 7, Uint8Array.from([0, 1, 1]), (i) => owners[i]!, (a, b) => {
    [owners[a], owners[b]] = [owners[b]!, owners[a]!]; [names[a], names[b]] = [names[b]!, names[a]!];
  });
  expect(end).toBe(4);
  expect(owners.slice(0, end).every((o) => o > 0) && owners.slice(end).every((o) => o === 0)).toBe(true);
  names.forEach((n, slot) => {
    expect(owners[slot]).toBe(was[n]);
    for (const l of lanes) for (let k = 0; k < l.itemSize; k++) expect(l.array[slot * l.itemSize + k]).toBe(n);
  });
  const [range] = lanes[1]!.updateRanges;
  expect([range!.start % 3, range!.count % 3]).toEqual([0, 0]);
});
