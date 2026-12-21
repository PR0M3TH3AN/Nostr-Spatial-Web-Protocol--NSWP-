// Where the door to the visitor's main place stands in a world that placed none (main-door-spot.ts;
// docs/backlog/the-cyberspace-door.md, State 2026-12-15): in sight as they arrive, on clear floor, clear of the world's
// doors, facing them. The doors placed in our worlds, seen and pressed, are trials/main-door-placed.mjs's.
import { describe, expect, it } from "vitest";
import { mainDoorPlaces } from "../src/engine.js";
import { centrepieceSetting, MAIN_DOOR_ROOM, MAIN_DOOR_SPOTS, mainDoorCandidates, mainDoorSetting, mainDoorSpot, mainDoorTries } from "../src/main-door-spot.js";

const open = () => true;
const RAD = Math.PI / 180;

describe("the main door's spot", () => {
  it("on open floor: ahead and to the right of where they face, 5 m off, turned to face them", () => {
    const s = mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open })!;
    // Facing -Z: ahead is -z, the right is +x.
    expect(s.x).toBeGreaterThan(0);
    expect(s.z).toBeLessThan(0);
    expect(Math.hypot(s.x, s.z)).toBeCloseTo(5, 2);
    // Its front (+Z) turned toward the arrival: the way from the door to them.
    const front = [Math.sin(s.facing * RAD), Math.cos(s.facing * RAD)];
    const toThem = [-s.x / 5, -s.z / 5];
    expect(front[0]).toBeCloseTo(toThem[0], 3);
    expect(front[1]).toBeCloseTo(toThem[1], 3);
  });

  it("turns with the way they face as they arrive", () => {
    // Facing -X (yaw 90, turned left): ahead and to the right is toward -x and -z.
    const s = mainDoorSpot({ at: [10, 4], yaw: 90, canStand: open })!;
    expect(s.x).toBeLessThan(10);
    expect(s.z).toBeLessThan(4);
  });

  it("is on the other side, or further round, where the first is no floor", () => {
    // A wall on their right: nothing at x > 0.5.
    const s = mainDoorSpot({ at: [0, 0], yaw: 0, canStand: (x) => x < 0.5 })!;
    expect(s.x).toBeLessThan(0);
  });

  it("needs the whole door's width, room in front, and floor back to them", () => {
    for (const c of mainDoorCandidates({ at: [0, 0], yaw: 0 })) {
      const near = (px: number, pz: number) => c.points.some(([x, z]) => Math.hypot(x - px, z - pz) < 0.6);
      // Its middle, its sides and where they stand to walk in.
      expect(near(c.x, c.z)).toBe(true);
      expect(c.points.filter(([x, z]) => Math.abs(Math.hypot(x - c.x, z - c.z) - MAIN_DOOR_ROOM.halfWide) < 0.01).length).toBeGreaterThanOrEqual(2);
      // And the way back, every half metre.
      expect(near(0, 0)).toBe(true);
    }
    // A gap between them and the first spot: not there.
    const first = mainDoorCandidates({ at: [0, 0], yaw: 0 })[0];
    const s = mainDoorSpot({ at: [0, 0], yaw: 0, canStand: (x, z) => Math.hypot(x - first.x / 2, z - first.z / 2) > 0.4 })!;
    expect([s.x, s.z]).not.toEqual([first.x, first.z]);
  });

  it("keeps clear of the world's own doors", () => {
    const first = mainDoorCandidates({ at: [0, 0], yaw: 0 })[0];
    const s = mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open, doors: [[first.x + 0.5, first.z]] })!;
    expect(Math.hypot(s.x - first.x - 0.5, s.z - first.z)).toBeGreaterThanOrEqual(MAIN_DOOR_ROOM.fromDoors);
  });

  it("never hides the world's own doors from where they arrive: it goes further round", () => {
    // A door of the world's 15 m out, behind where the first spot would be.
    const first = mainDoorCandidates({ at: [0, 0], yaw: 0 })[0];
    const behind: [number, number] = [first.x * 3, first.z * 3];
    const s = mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open, doors: [behind] })!;
    expect([s.x, s.z]).not.toEqual([first.x, first.z]);
    // Off the line from them to that door by the main door's half and three quarters of that door's, as seen there.
    const len = Math.hypot(behind[0], behind[1]);
    const along = (s.x * behind[0] + s.z * behind[1]) / len;
    const off = Math.abs(s.x * behind[1] - s.z * behind[0]) / len;
    if (along > 0 && along < len) expect(off).toBeGreaterThanOrEqual(MAIN_DOOR_ROOM.mainHalf + ((MAIN_DOOR_ROOM.doorHalf * along) / len) * (1 - 2 * MAIN_DOOR_ROOM.hiddenMost));
    // A door of the world's off to the other side, well clear of the line: the first spot stands.
    const other = mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open, doors: [[-first.x * 3, first.z * 3]] })!;
    expect([other.x, other.z]).toEqual([first.x, first.z]);
  });

  it("always stands somewhere: where nothing is clear, on the least blocked spot, and says so", () => {
    // No floor anywhere: every point of every spot blocked, so the spot with the fewest points (the nearest), the
    // earliest of those.
    const none = mainDoorTries({ at: [0, 0], yaw: 0, canStand: () => false });
    const all = mainDoorCandidates({ at: [0, 0], yaw: 0 });
    const least = all.find((c) => c.points.length === Math.min(...all.map((k) => k.points.length)))!;
    expect(none.filter((t) => t.why === null)).toHaveLength(1);
    expect(none.find((t) => t.why === null)).toMatchObject({ x: least.x, z: least.z, leastBlocked: { was: "no floor", blocked: least.points.length, of: least.points.length } });
    expect(mainDoorSpot({ at: [0, 0], yaw: 0, canStand: () => false })).toMatchObject({ x: least.x, z: least.z });
    // A small room, 2 m across: no spot has room, and the one with the most of its floor inside it is taken.
    const small = (x: number, z: number) => Math.abs(x) < 1 && Math.abs(z) < 1;
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: small });
    const taken = tries.find((t) => t.why === null)!;
    const blocked = (c: (typeof candidates)[number]) => c.points.filter(([x, z]) => !small(x, z)).length;
    const candidates = mainDoorCandidates({ at: [0, 0], yaw: 0 });
    expect(taken.leastBlocked!.blocked).toBe(Math.min(...candidates.map(blocked)));
    // The earlier of those as few.
    expect(candidates.find((c) => blocked(c) === taken.leastBlocked!.blocked)).toMatchObject({ x: taken.x, z: taken.z });
    // A clear spot is never marked.
    expect(mainDoorTries({ at: [0, 0], yaw: 0, canStand: open }).find((t) => t.why === null)!.leastBlocked).toBeUndefined();
  });

  it("a builder's front room full of signs: no spot clear, and the door still stands on the least blocked", () => {
    // 2026-12-16 (the Workshop, before its exhibits moved back): every way to every spot crosses a sign. Here a low row of
    // them, the whole room's width, 2 m in front of the arrival, with one gap 1 m wide off to the right.
    const canSee = (x: number, z: number) => !(z < -1.5 && z > -2.5 && !(x > -3 && x < -2));
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, canSee });
    const taken = tries.filter((t) => t.why === null);
    expect(taken).toHaveLength(1);
    expect(taken[0]!.leastBlocked).toMatchObject({ was: "in the way" });
    expect(taken[0]!.leastBlocked!.blocked).toBeGreaterThan(0);
    // Every other spot was tried, and was worse or as bad and later.
    expect(tries.every((t) => t.why !== "not tried")).toBe(true);
    const counts = mainDoorCandidates({ at: [0, 0], yaw: 0 }).map((c) => c.between.filter(([x, z]) => !canSee(x, z)).length);
    expect(taken[0]!.leastBlocked!.blocked).toBe(Math.min(...counts));
    expect(mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open, canSee })).toMatchObject({ x: taken[0]!.x, z: taken[0]!.z });
  });

  it("never stands in front of the world's welcome sign as they arrive", () => {
    // The Workshop, 2026-12-16: the welcome ahead and to the left, 2.1 m wide, and the door taken in front of it. Here
    // the only floor is near the arrival on the left, where the two near spots stand in front of the sign.
    const keepSeen = [{ at: [-1.75, 1.6] as const, half: 1.05 }];
    const near = (x: number, z: number) => x < 0.3 && Math.hypot(x, z - 5) < 4.2;
    const tries = mainDoorTries({ at: [0, 5], yaw: 0, canStand: near, keepSeen });
    const passed = tries.filter((t) => t.why === "hides the welcome");
    expect(passed.map((t) => [t.x, t.z])).toEqual([[-1.9, 1.709], [-2.543, 2.176]]);
    // Neither is taken, even as the least blocked: a spot clear of the sign is, though it has no floor.
    const taken = tries.find((t) => t.why === null)!;
    expect(taken.leastBlocked?.was).toBe("no floor");
    expect(passed.some((t) => t.x === taken.x && t.z === taken.z)).toBe(false);
    // Without the sign, the first of them is taken (the least blocked: the floor ends just behind it).
    expect(mainDoorTries({ at: [0, 5], yaw: 0, canStand: near }).find((t) => t.why === null)).toMatchObject({ x: -1.9, z: 1.709 });
  });

  it("takes a spot near or hiding a world's door only when every spot is", () => {
    // A door on each spot: every one too near one.
    const all = mainDoorCandidates({ at: [0, 0], yaw: 0 }).map((c) => [c.x, c.z] as [number, number]);
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, doors: all });
    expect(tries.every((t) => t.why === "near a door" || t.leastBlocked?.was === "near a door")).toBe(true);
    expect(tries.filter((t) => t.why === null)).toHaveLength(1);
    // Doors only on the spots well away from the first: the spots clear of them, though blocked, are taken before any
    // spot beside a door, and the least blocked of them.
    const far = all.filter(([x, z]) => x < -0.5 && Math.hypot(x - all[0]![0], z - all[0]![1]) > MAIN_DOOR_ROOM.fromDoors + 0.1);
    const o = { at: [0, 0] as const, yaw: 0, doors: far };
    const fewer = mainDoorTries({ ...o, canStand: open, canSee: () => false });
    const taken = fewer.find((t) => t.why === null)!;
    expect(taken.leastBlocked?.was).toBe("in the way");
    const clearOfDoors = mainDoorCandidates(o).filter((c) => !c.middle);
    expect(clearOfDoors.length).toBeGreaterThan(0);
    expect(clearOfDoors.some((c) => c.x === taken.x && c.z === taken.z)).toBe(true);
    expect(taken.leastBlocked!.blocked).toBe(Math.min(...clearOfDoors.map((c) => c.points.length)));
  });

  it("tries spots in view as they arrive first (within 45° of the way they face), then wider ones, none further than 8.5 m", () => {
    const wide = MAIN_DOOR_SPOTS.findIndex(([deg]) => Math.abs(deg) > 45);
    MAIN_DOOR_SPOTS.forEach(([deg, far], i) => {
      expect(Math.abs(deg)).toBeLessThanOrEqual(i < wide || deg === 0 ? 45 : 60);
      expect(far).toBeLessThanOrEqual(8.5);
    });
    // Straight ahead only last.
    expect(MAIN_DOOR_SPOTS.findIndex(([deg]) => deg === 0)).toBe(MAIN_DOOR_SPOTS.length - 1);
  });

  it("in our worlds' layouts, with their doors ahead, a spot in view hides none of them", () => {
    // Where each of our worlds has visitors arrive and its own doors stand (sites/*/src/main.ts), floor everywhere.
    const worlds: [string, [number, number], [number, number][]][] = [
      ["gallery", [0, 5], [[-1.7, -8.4], [1.7, -8.4]]],
      ["grove", [0, 5], [[-3.2, -9], [3.2, -9]]],
      ["arcade", [0, 5], [[-6.5, -3], [6.5, -3]]],
      ["observatory", [0, 5], [[-6.2, -8.6], [6.2, -8.6]]],
      ["workshop", [0, 5], [[-3.8, -17], [0, -17], [3.8, -17]]],
    ];
    for (const [, at, doors] of worlds) expect(mainDoorSpot({ at, yaw: 0, canStand: open, doors })).not.toBeNull();
  });

  it("keeps off the line straight ahead, in the Observatory too: what a world is about stands there", () => {
    // 2026-12-21: arriving at (0, 5), its orrery in the middle at (0, -3) with no footprint, so nothing said the way
    // ahead was taken, and the door stood in front of it at (0, -2). Its benches, its low sign and its doors.
    const on = (pad: number) => (x: number, z: number) => Math.hypot(x, z + 3) <= 8.9 && ![-2.6, 2.6].some((bx) => Math.abs(x - bx) < 0.85 + pad && Math.abs(z - 1.6) < 0.45 + pad);
    const canSee = (x: number, z: number) => on(0)(x, z) && Math.hypot(x - 3.4, z + 0.2) > 1.15;
    const o = { at: [0, 5] as const, yaw: 0, canStand: on(0.3), canSee, doors: [[-6.2, -8.6], [6.2, -8.6]] as [number, number][] };
    const taken = mainDoorTries(o).find((t) => t.why === null)!;
    expect(taken.leastBlocked).toBeUndefined();
    expect(taken.but).toBeUndefined();
    expect(Math.abs(taken.x)).toBeGreaterThan(MAIN_DOOR_ROOM.mainHalf);
  });

  it("in a narrow hall, stands straight ahead rather than in a wall; blocked there too, never there", () => {
    const hall = (x: number) => Math.abs(x) < 1.8;
    expect(mainDoorTries({ at: [0, 0], yaw: 0, canStand: hall }).find((t) => t.why === null)).toMatchObject({ x: 0, z: -7, but: "covers the middle" });
    const shut = mainDoorTries({ at: [0, 0], yaw: 0, canStand: (x, z) => hall(x) && z > -5 }).find((t) => t.why === null)!;
    expect(shut.leastBlocked).toBeDefined();
    expect(shut.x).not.toBe(0);
  });

  it("stands exactly where a world says, and says what is wrong with the place", () => {
    const o = { at: [0, 5] as const, yaw: 0, canStand: open };
    expect(mainDoorTries({ ...o, exact: { at: [4, 1] } })).toEqual([{ x: 4, z: 1, spot: [-45, 5.657], why: null }]);
    expect(mainDoorSpot({ ...o, exact: { at: [4, 1] } })).toMatchObject({ x: 4, z: 1, facing: -45 });
    expect(mainDoorSpot({ ...o, exact: { at: [4, 1], facing: 90 } })).toEqual({ x: 4, z: 1, facing: 90 });
    expect(mainDoorTries({ ...o, exact: { at: [0, -2] } })[0]).toMatchObject({ x: 0, z: -2, why: null, but: "covers the middle" });
    expect(mainDoorTries({ ...o, exact: { at: [4, 1] }, doors: [[5, 1]] })[0]!.but).toBe("near a door");
    expect(mainDoorTries({ ...o, exact: { at: [4, 1] }, canStand: () => false })[0]!.but).toBe("no floor");
  });

  it("never stands in front of the centrepiece a world names, nor in it", () => {
    // Every spot tried from the arrival at (0, 5) facing -Z, against things of several widths in several places.
    for (const centrepiece of [{ at: [0, -3], half: 2.7 }, { at: [2.5, -4], half: 1.5 }, { at: [-2.5, 0.7], half: 0.5 }] as const) {
      const taken = mainDoorTries({ at: [0, 5], yaw: 0, canStand: open, centrepiece }).find((t) => t.why === null)!;
      expect(taken.leastBlocked).toBeUndefined();
      // As seen from the arrival: the door's edges and the centrepiece's, by the angle each is at.
      const seen = (x: number, z: number, half: number) => {
        const [mid, wide] = [Math.atan2(x, 5 - z), Math.atan(half / Math.hypot(x, 5 - z))];
        return [mid - wide, mid + wide];
      };
      const door = seen(taken.x, taken.z, MAIN_DOOR_ROOM.mainHalf);
      const thing = seen(centrepiece.at[0], centrepiece.at[1], centrepiece.half);
      expect(door[1]! < thing[0]! + 0.02 || door[0]! > thing[1]! - 0.02, JSON.stringify(centrepiece)).toBe(true);
    }
    // On the first spot itself, or the next: passed over by name.
    const first = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open })[0]!;
    expect(mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, centrepiece: { at: [first.x, first.z], half: 0.4 } })[0]!.why).toBe("hides the centrepiece");
  });

  it("covers the centrepiece only when every spot does, before which it would rather hide a door", () => {
    const all = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, centrepiece: { at: [0, -9], half: 60 } });
    expect(all.filter((t) => t.why === null)).toHaveLength(1);
    const doors = MAIN_DOOR_SPOTS.map(([deg, far]) => [-Math.sin(deg * RAD) * far, -Math.cos(deg * RAD) * far] as const);
    const taken = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, doors, centrepiece: { at: [0, -9], half: 2 } }).find((t) => t.why === null)!;
    expect(taken.leastBlocked!.was).toBe("near a door");
  });

  it("reads a world's centrepiece: where, and half its width, a metre where it isn't said", () => {
    expect(centrepieceSetting({ at: [0, -3], half: 2.7 })).toEqual({ at: [0, -3], half: 2.7 });
    expect(centrepieceSetting({ at: [0, -3] })).toEqual({ at: [0, -3], half: 1 });
    for (const said of [undefined, null, true, [0, -3], { at: [0] }, { at: [0, "3"] }, { at: [0, -3], half: 0 }, { at: [0, -3], half: "2" }]) expect(centrepieceSetting(said)).toBeNull();
  });

  it("reads a world's setting: none, exactly there, or the kit's choice", () => {
    expect(mainDoorSetting(false)).toBe(false);
    expect(mainDoorSetting({ at: [1, 2] })).toEqual({ at: [1, 2] });
    expect(mainDoorSetting({ at: [1, 2], facing: 30 })).toEqual({ at: [1, 2], facing: 30 });
    for (const odd of [undefined, true, null, "left", {}, { at: [1] }, { at: [1, "2"] }, { at: [1, NaN] }]) expect(mainDoorSetting(odd)).toBeNull();
  });

  it("says why each spot before the one taken was passed over", () => {
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: (x) => x < 0.5 });
    const taken = tries.findIndex((t) => t.why === null);
    expect(taken).toBeGreaterThan(0);
    expect(tries.slice(0, taken).every((t) => t.why === "no floor")).toBe(true);
    expect(tries.slice(taken + 1).every((t) => t.why === "not tried")).toBe(true);
  });
});

describe("the main door's view from the arrival", () => {
  // The Gallery: arriving at (0, 5) facing -z, its walls at x = ±5.2, its doors at (±1.7, -8.4), six plinths at
  // x = ±3.2, solids (a visitor's body, 0.3 m, kept off their 0.7 m footprint as the page's solids do), and each
  // piece's sign, 1.15 m wide, hanging 0.5 m in front of it at x = ±2.11. Before 2026-12-16 the pieces stood at
  // z = 2, -1.5, -5; now at 0.5, -2.7, -5.9.
  const gallery = (zs: number[]) => {
    const plinths = [-3.2, 3.2].flatMap((x) => zs.map((z) => [x, z] as const));
    const signs = [-2.112, 2.112].flatMap((x) => zs.map((z) => [x, z + 0.5] as const));
    const on = (x: number, z: number, pad: number) =>
      Math.abs(x) < 4.75 && z > -9.6 && z < 9 && !plinths.some(([px, pz]) => Math.abs(x - px) < 0.35 + pad && Math.abs(z - pz) < 0.35 + pad);
    return {
      canStand: (x: number, z: number) => on(x, z, 0.3),
      // Seen across: the plinths themselves, without the room a body keeps, and the signs hanging there.
      canSee: (x: number, z: number) => on(x, z, 0) && !signs.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 0.575 + 0.15),
      plinths,
    };
  };
  const doors: [number, number][] = [[-1.7, -8.4], [1.7, -8.4]];

  it("in the Gallery's old layout, takes none of the spots it took beside its pieces: each is passed over", () => {
    const tries = mainDoorTries({ at: [0, 5], yaw: 0, ...gallery([2, -1.5, -5]), doors });
    // 2026-12-16, one after another: (3.08, 1.06) behind the plinth at (3.2, 2); (3.25, -0.63) behind the first
    // piece's sign; (2.54, 2.18) on that plinth's floor.
    for (const [x, z] of [[3.078, 1.06], [3.25, -0.629], [2.543, 2.176]]) {
      const t = tries.find((k) => k.x === x && k.z === z)!;
      expect(t.why === null && !t.leastBlocked, `${x}, ${z}`).toBe(false);
    }
    // A sign alone, the first piece's (1.15 m wide at (2.11, 2.5)), with every floor clear: the first spot, behind it,
    // is in the way, and the one across from it taken.
    const behindSign = mainDoorTries({ at: [0, 5], yaw: 0, canStand: () => true, canSee: (x, z) => Math.hypot(x - 2.112, z - 2.5) > 0.725, doors });
    expect(behindSign.slice(0, 2).map((t) => [t.x, t.z, t.why])).toEqual([[2.5, 0.67, "in the way"], [-2.5, 0.67, null]]);
  });

  it("never stands on a piece: its whole footprint is clear, not three points across it", () => {
    // 2026-12-16: (2.54, 2.18) was taken with the plinth at (3.2, 2) 0.66 m from its middle, behind its frame.
    const tries = mainDoorTries({ at: [0, 5], yaw: 0, ...gallery([2, -1.5, -5]), doors });
    expect(tries.find((t) => t.x === 2.543 && t.z === 2.176)?.why).toBe("no floor");
  });

  it("in the Gallery as it stands: a spot in sight, with nothing standing or hanging between", () => {
    const g = gallery([0.5, -2.7, -5.9]);
    const taken = mainDoorTries({ at: [0, 5], yaw: 0, ...g, doors }).find((t) => t.why === null)!;
    expect(taken).toBeDefined();
    const c = mainDoorCandidates({ at: [0, 5], yaw: 0, doors }).find((k) => k.x === taken.x && k.z === taken.z)!;
    expect(c.between.length).toBeGreaterThan(50);
    expect(c.between.every(([x, z]) => g.canSee(x, z))).toBe(true);
    expect(c.floor.every(([x, z]) => g.canStand(x, z))).toBe(true);
    // Its middle keeps a body's room and more from every plinth.
    expect(g.plinths.every(([px, pz]) => Math.hypot(px - taken.x, pz - taken.z) > 1)).toBe(true);
    expect(mainDoorSpot({ at: [0, 5], yaw: 0, ...g, doors })).toMatchObject({ x: taken.x, z: taken.z });
  });

  it("looks across with canSee, not canStand: what the view can't cross is in the way; over its own floor too", () => {
    // Something 1.2 m across standing on the line to the first spot, halfway there.
    const first = mainDoorCandidates({ at: [0, 0], yaw: 0 })[0]!;
    const [mx, mz] = [first.x / 2, first.z / 2];
    const canSee = (x: number, z: number) => Math.hypot(x - mx, z - mz) > 0.6;
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, canSee });
    expect(tries[0]!.why).toBe("in the way");
    const taken = tries.find((t) => t.why === null)!;
    expect(mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open, canSee })).toMatchObject({ x: taken.x, z: taken.z });
    // Nor does it stand in a sign: one hanging over its own floor alone moves it too (2026-12-21).
    expect(mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, canSee: (x, z) => Math.hypot(x - first.x, z - first.z) > 0.05 })[0]!.why).toBe("in the way");
  });

  it("looks at the whole face: a thing beside the middle line still stands between", () => {
    // A lamp's width, 0.8 m to the right of the line from the arrival to the first spot, a metre in front of it.
    const first = mainDoorCandidates({ at: [0, 0], yaw: 0 })[0]!;
    const len = Math.hypot(first.x, first.z);
    const [fx, fz] = [-first.x / len, -first.z / len];
    const [lx, lz] = [first.x + fx * 1 - fz * 0.8, first.z + fz * 1 + fx * 0.8];
    const lamp = (x: number, z: number) => Math.hypot(x - lx, z - lz) > 0.3;
    expect(lamp(first.x + fx, first.z + fz)).toBe(true); // the middle line passes it
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: lamp });
    expect(tries[0]!.why).toBe("in the way");
  });
});

describe("an engine's main door (NSWP.mainDoorPlaces)", () => {
  it("names no place and no spots where the visitor's client names no main place", () => {
    expect(JSON.parse(mainDoorPlaces(JSON.stringify({ at: [0, 0], yaw: 0 })))).toEqual({ place: null, spots: [] });
    expect(JSON.parse(mainDoorPlaces("not json"))).toEqual({ place: null, spots: [] });
  });
});
