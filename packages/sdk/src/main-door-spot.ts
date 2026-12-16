/**
 * Where a world's door to the visitor's main place stands when the world placed none (docs/backlog/the-cyberspace-door.md,
 * State 2026-12-15): the owner asked when the Cyberspace door would be seen "in the home area or other places that want
 * to link to Cyberspace". The kit has drawn it since 1581 for any door to the main place (`createPortalGate`), but no
 * world placed one. Now a world that knows a main place (`arrival.mainPlace()`: under a client that names one) gets it
 * by itself, unless it says `mainDoor: false` or already has a door there.
 *
 * Where: in sight as visitors arrive, ahead and to one side of where they face (the welcome sign is ahead and a little
 * to the left, so the right is tried first), on the first of a few spots (`MAIN_DOOR_SPOTS`) where the whole door
 * stands on floor a visitor can stand on, with room to walk up to it, and clear of the world's own doors. Facing them.
 * Never in the way of the world's own doors as seen from where they arrive (the orchestrator, 2026-12-15: in a headset
 * it mustn't block the arrival's view of them): a spot that would hide one is passed over for one further round.
 * Where no spot is clear, it isn't placed: the Travel tab's first row still goes there.
 *
 * Plain numbers in, plain numbers out: our worlds' page, the template's and the engine script ask the same thing.
 */
import { DOOR_SPACING, PORTAL_WIDTH } from "./gate-size.js";

/**
 * The spots tried, in order: degrees to the left of the way visitors face as they arrive (negative is to the right),
 * and metres away along the floor. All within 45° of the way they face, so it is in view as they arrive, at a desk and
 * in a headset (the orchestrator, 2026-12-15: "the door is meant to be seen on arriving"). To one side first; then
 * further out and nearer the middle, past the world's doors where they stand to either side; straight ahead last.
 */
export const MAIN_DOOR_SPOTS: readonly (readonly [degrees: number, metres: number])[] = [
  [-30, 5],
  [30, 5],
  [-38, 5],
  [38, 5],
  [-45, 5],
  [45, 5],
  [-30, 6.5],
  [30, 6.5],
  [-40, 6.5],
  [40, 6.5],
  [-30, 3.8],
  [30, 3.8],
  [-42, 3.8],
  [42, 3.8],
  [-22, 7.5],
  [22, 7.5],
  [-14, 8.5],
  [14, 8.5],
  [0, 7],
];

/**
 * How much floor the door needs, in metres: half its width with its wings and a little room (`halfWide`), and how far
 * in front of it a visitor stands to walk in (`before`). From any other door's middle, at least `fromDoors`. And how
 * much of the world's own doors it may hide from where visitors arrive (`hiddenMost`, a part of a door's width), as
 * the doors are drawn: the main door's frame with its wings is `mainHalf` either side of its middle, a door's `doorHalf`.
 * Its opening, the hyperspace a visitor sees and walks into, is `openingHalf` either side: what must be in plain view.
 */
export const MAIN_DOOR_ROOM = { halfWide: 1.4, before: 1.6, fromDoors: DOOR_SPACING + 1, mainHalf: 1.28, doorHalf: 1.01, openingHalf: PORTAL_WIDTH / 2, hiddenMost: 0.25 } as const;

export interface MainDoorSpotOptions {
  /** Where visitors arrive, on the floor: x and z. */
  at: readonly [number, number];
  /** The way they face as they arrive, in degrees: an entry point's `yaw` (0 faces -Z, turning to the left as it grows). */
  yaw: number;
  /** Whether a visitor may stand at (x, z): the world's own floor, solids and edges. */
  canStand(x: number, z: number): boolean;
  /** Where the world's own doors stand (x, z): the main door keeps `MAIN_DOOR_ROOM.fromDoors` from each. */
  doors?: readonly (readonly [number, number])[];
  /**
   * Whether the view across (x, z) is open: floor there, and nothing drawn standing on it (a solid itself, without the
   * room a visitor's body keeps from it; a sign). Asked of the way from the arrival to the door's opening, instead of
   * `canStand`: a line of sight may pass close by a plinth a visitor would walk round. `canStand`, where not given.
   */
  canSee?(x: number, z: number): boolean;
}

/** Where the door stands (x, z) and the way it faces, degrees (as `yaw`: toward the arrival); null where nowhere is clear. */
export interface MainDoorSpot {
  x: number;
  z: number;
  /** The door turned to face where visitors arrive: an Object3D's `rotation.y`, in degrees, for a door whose front is +Z. */
  facing: number;
}

/** A spot tried, with the points of floor (x, z) it needs a visitor able to stand on. */
export interface MainDoorCandidate extends MainDoorSpot {
  /** Every point: the door's own floor and room in front (`floor`), then the way to it from the arrival (`between`). */
  points: [number, number][];
  /** The door's own floor, its width and the room in front to walk up to it. */
  floor: [number, number][];
  /**
   * The view of its opening from where they arrive: lines from there to its middle, to either side of the opening and
   * halfway there, a point every quarter metre, so nothing a visitor can't stand in (a plinth, a lamp, a table) and
   * nothing drawn in the way (`canSee`: a sign) stands between them and it (2026-12-16: in the Gallery the first spot
   * was behind an exhibit's plinth).
   */
  between: [number, number][];
}

/** Each spot as tried, and why it was passed over: too near a door, it would hide one, or no floor. null: taken. */
export interface MainDoorTry {
  x: number;
  z: number;
  /** Degrees to the left of the way they face, and metres away (`MAIN_DOOR_SPOTS`). */
  spot: readonly [number, number];
  why: "near a door" | "hides a door" | "no floor" | "in the way" | "not tried" | null;
}

const RAD = Math.PI / 180;

/** Every spot in order, where it is and the floor it needs, and why it can't be, before any floor is asked. */
function spotsFor(o: Omit<MainDoorSpotOptions, "canStand">): (MainDoorCandidate & { spot: readonly [number, number]; why: "near a door" | "hides a door" | null })[] {
  const [ax, az] = o.at;
  return MAIN_DOOR_SPOTS.map((spot) => {
    const [deg, far] = spot;
    const a = (o.yaw + deg) * RAD;
    // Facing -Z at yaw 0, turning left (toward -X) as it grows: as a camera's rotation.y does.
    const x = ax - Math.sin(a) * far;
    const z = az - Math.cos(a) * far;
    const doors = o.doors ?? [];
    const why = doors.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < MAIN_DOOR_ROOM.fromDoors) ? "near a door" : doors.some((d) => hides([ax, az], d, [x, z])) ? "hides a door" : null;
    // Its front (+Z) turned toward where they arrive.
    const facing = Math.atan2(ax - x, az - z) / RAD;
    const { floor, between } = floorFor(ax, az, x, z);
    return { x: round(x), z: round(z), facing: round(facing), points: [...floor, ...between], floor, between, spot, why };
  });
}

/**
 * The spots to try, in order, each clear of the world's doors and hiding none of them, with the floor it needs: the
 * whole door's width, room in front to walk up to it, and the way back to where they arrive. An engine with floors of
 * its own (Godot) tries these with its own rays; `mainDoorSpot` with a world's `canStand`.
 */
export function mainDoorCandidates(o: Omit<MainDoorSpotOptions, "canStand">): MainDoorCandidate[] {
  return spotsFor(o)
    .filter((c) => c.why === null)
    .map(({ x, z, facing, points, floor, between }) => ({ x, z, facing, points, floor, between }));
}

/** Every spot as tried, in order, and why each before the one taken was passed over: for a trial, or a world's maker. */
export function mainDoorTries(o: MainDoorSpotOptions): MainDoorTry[] {
  let taken = false;
  const clear = (points: [number, number][]) => points.every(([px, pz]) => o.canStand(px, pz));
  const seen = (points: [number, number][]) => points.every(([px, pz]) => (o.canSee ?? o.canStand)(px, pz));
  return spotsFor(o).map(({ x, z, spot, why, floor, between }) => {
    if (taken) return { x, z, spot, why: "not tried" };
    const reason = why ?? (!clear(floor) ? "no floor" : !seen(between) ? "in the way" : null);
    if (reason === null) taken = true;
    return { x, z, spot, why: reason };
  });
}

/** The first clear spot for the main door, or null. */
export function mainDoorSpot(o: MainDoorSpotOptions): MainDoorSpot | null {
  const taken = mainDoorTries(o).find((t) => t.why === null);
  if (!taken) return null;
  const c = mainDoorCandidates(o).find((k) => k.x === taken.x && k.z === taken.z)!;
  return { x: c.x, z: c.z, facing: c.facing };
}

function floorFor(ax: number, az: number, x: number, z: number): { floor: [number, number][]; between: [number, number][] } {
  const { halfWide, before } = MAIN_DOOR_ROOM;
  // The way to the arrival, flat: across the door and toward the one walking up to it.
  const tx = ax - x;
  const tz = az - z;
  const len = Math.hypot(tx, tz) || 1;
  const fx = tx / len;
  const fz = tz / len;
  // Across: the door's face is square to the way to the arrival.
  const sx = -fz;
  const sz = fx;
  const points: [number, number][] = [
    [x, z],
    [x + sx * halfWide, z + sz * halfWide],
    [x - sx * halfWide, z - sz * halfWide],
    [x + fx * before, z + fz * before],
    [x + fx * before + sx * halfWide * 0.5, z + fz * before + sz * halfWide * 0.5],
    [x + fx * before - sx * halfWide * 0.5, z + fz * before - sz * halfWide * 0.5],
  ];
  // And clear floor all the way from where they arrive to its opening, as they see it: not behind a wall, across a
  // gap, or behind anything standing there. Lines to its middle, the opening's sides and halfway, every quarter metre.
  // Its wings beside the opening may be partly behind a lamp's post: the way in may not.
  const between: [number, number][] = [];
  const { openingHalf } = MAIN_DOOR_ROOM;
  for (const k of [0, -0.5, 0.5, -1, 1]) {
    const ex = x + sx * openingHalf * k;
    const ez = z + sz * openingHalf * k;
    const lx = ax - ex;
    const lz = az - ez;
    const steps = Math.max(2, Math.ceil(Math.hypot(lx, lz) / 0.25));
    // From a step out from its face (its own floor is `floor`'s) back to a step short of where they stand.
    for (let i = 1; i < steps; i++) between.push([ex + (lx * i) / steps, ez + (lz * i) / steps]);
  }
  const r = (ps: [number, number][]) => ps.map(([px, pz]) => [round(px), round(pz)] as [number, number]);
  return { floor: r(points), between: r(between) };
}

/**
 * Whether a door standing at `spot` would hide the world's door at `door` from someone standing at `at`: it is nearer
 * than that door, and covers more than `MAIN_DOOR_ROOM.hiddenMost` of its width as seen from there. At the spot's
 * distance along the line, the far door looks `doorHalf * along / len` wide either side of the line; the main door
 * covers `mainHalf` either side of its own middle, `off` from the line.
 */
function hides(at: readonly [number, number], door: readonly [number, number], spot: readonly [number, number]): boolean {
  const lx = door[0] - at[0];
  const lz = door[1] - at[1];
  const len = Math.hypot(lx, lz);
  if (len < 1e-6) return false;
  // How far along the line the spot is, and how far off it.
  const along = ((spot[0] - at[0]) * lx + (spot[1] - at[1]) * lz) / len;
  if (along <= 0 || along >= len) return false;
  const off = Math.abs((spot[0] - at[0]) * lz - (spot[1] - at[1]) * lx) / len;
  const { mainHalf, doorHalf, hiddenMost } = MAIN_DOOR_ROOM;
  const seen = (doorHalf * along) / len;
  return off < mainHalf + seen * (1 - 2 * hiddenMost);
}

const round = (v: number) => Math.round(v * 1000) / 1000;
