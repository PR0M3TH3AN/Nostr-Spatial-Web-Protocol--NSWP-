// Where the door to the visitor's main place stands in a world that placed none (main-door-spot.ts;
// docs/backlog/the-cyberspace-door.md, State 2026-12-15): in sight as they arrive, on clear floor, clear of the world's
// doors, facing them. The doors placed in our worlds, seen and pressed, are trials/main-door-placed.mjs's.
import { describe, expect, it } from "vitest";
import { mainDoorPlaces } from "../src/engine.js";
import { MAIN_DOOR_ROOM, MAIN_DOOR_SPOTS, mainDoorCandidates, mainDoorSpot, mainDoorTries } from "../src/main-door-spot.js";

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

  it("is nowhere where nothing is clear: then only the Travel tab's row goes there", () => {
    expect(mainDoorSpot({ at: [0, 0], yaw: 0, canStand: () => false })).toBeNull();
    // A small room, 2 m across: no spot has room.
    expect(mainDoorSpot({ at: [0, 0], yaw: 0, canStand: (x, z) => Math.abs(x) < 1 && Math.abs(z) < 1 })).toBeNull();
  });

  it("tries only spots in view as they arrive: within 45° of the way they face, none further than 8.5 m", () => {
    for (const [deg, far] of MAIN_DOOR_SPOTS) {
      expect(Math.abs(deg)).toBeLessThanOrEqual(45);
      expect(far).toBeLessThanOrEqual(8.5);
    }
    // Straight ahead only last.
    expect(MAIN_DOOR_SPOTS.findIndex(([deg]) => deg === 0)).toBe(MAIN_DOOR_SPOTS.length - 1);
  });

  it("in our worlds' layouts, with their doors ahead, a spot in view hides none of them", () => {
    // Where each of our worlds has visitors arrive and its own doors stand (sites/*/src/main.ts), floor everywhere.
    const worlds: [string, [number, number], [number, number][]][] = [
      ["gallery", [0, 5], [[-1.7, -8.4], [1.7, -8.4]]],
      ["grove", [0, 5], [[-3.2, -9], [3.2, -9]]],
      ["arcade", [0, 5], [[-4.2, -2.2], [4.2, -2.2]]],
      ["observatory", [0, 5], [[-6.2, -8.6], [6.2, -8.6]]],
      ["workshop", [0, 5], [[-3.8, -17], [0, -17], [3.8, -17]]],
    ];
    for (const [, at, doors] of worlds) expect(mainDoorSpot({ at, yaw: 0, canStand: open, doors })).not.toBeNull();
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
  // The Gallery as built: arriving at (0, 5) facing -z, its walls at x = ±5.2, its doors at (±1.7, -8.4), and six
  // plinths at x = ±3.2, now solids (a visitor's body, 0.3 m, kept off their 0.7 m footprint as the page's solids do).
  const plinths = [-3.2, 3.2].flatMap((x) => [2, -1.5, -5].map((z) => [x, z] as const));
  const on = (x: number, z: number, pad: number) =>
    Math.abs(x) < 4.75 && z > -9.6 && z < 9 && !plinths.some(([px, pz]) => Math.abs(x - px) < 0.35 + pad && Math.abs(z - pz) < 0.35 + pad);
  const gallery = (x: number, z: number) => on(x, z, 0.3);
  // Seen across: the plinths themselves, without the room a body keeps.
  const canSee = (x: number, z: number) => on(x, z, 0);
  const doors: [number, number][] = [[-1.7, -8.4], [1.7, -8.4]];

  it("passes over a spot behind a plinth, saying something is in the way, and takes one with nothing between", () => {
    const tries = mainDoorTries({ at: [0, 5], yaw: 0, canStand: gallery, canSee, doors });
    // 2026-12-16: the first spot taken in the Gallery, (3.08, 1.06), stood behind the plinth at (3.2, 2).
    const behind = tries.find((t) => t.x === 3.078 && t.z === 1.06);
    expect(behind?.why).toBe("in the way");
    const taken = tries.find((t) => t.why === null)!;
    expect(taken).toBeDefined();
    const c = mainDoorCandidates({ at: [0, 5], yaw: 0, doors }).find((k) => k.x === taken.x && k.z === taken.z)!;
    expect(c.between.length).toBeGreaterThan(50);
    expect(c.between.every(([x, z]) => canSee(x, z))).toBe(true);
    expect(mainDoorSpot({ at: [0, 5], yaw: 0, canStand: gallery, canSee, doors })).toMatchObject({ x: taken.x, z: taken.z });
  });

  it("looks across with canSee, not canStand: what the view can't cross is in the way; its own floor is only stood on", () => {
    // Something 1.2 m across standing on the line to the first spot, halfway there.
    const first = mainDoorCandidates({ at: [0, 0], yaw: 0 })[0]!;
    const [mx, mz] = [first.x / 2, first.z / 2];
    const canSee = (x: number, z: number) => Math.hypot(x - mx, z - mz) > 0.6;
    const tries = mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, canSee });
    expect(tries[0]!.why).toBe("in the way");
    const taken = tries.find((t) => t.why === null)!;
    expect(mainDoorSpot({ at: [0, 0], yaw: 0, canStand: open, canSee })).toMatchObject({ x: taken.x, z: taken.z });
    // Its own floor is only stood on, never looked across: a sign over it alone doesn't move it.
    expect(mainDoorTries({ at: [0, 0], yaw: 0, canStand: open, canSee: (x, z) => Math.hypot(x - first.x, z - first.z) > 0.05 })[0]!.why).toBe(null);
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
