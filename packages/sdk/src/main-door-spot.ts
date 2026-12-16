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
import { DOOR_SPACING } from "./gate-size.js";

/**
 * The spots tried, in order: degrees to the left of the way visitors face as they arrive (negative is to the right),
 * and metres away along the floor. Near enough to read its sign at once, far enough not to stand in their way.
 */
export const MAIN_DOOR_SPOTS: readonly (readonly [degrees: number, metres: number])[] = [
  [-30, 5],
  [30, 5],
  [-45, 6],
  [45, 6],
  [-20, 7],
  [20, 7],
  [-60, 4.5],
  [60, 4.5],
  [-30, 3.8],
  [30, 3.8],
  [-90, 4],
  [90, 4],
];

/**
 * How much floor the door needs, in metres: half its width with its wings and a little room (`halfWide`), and how far
 * in front of it a visitor stands to walk in (`before`). From any other door's middle, at least `fromDoors`. And from
 * the line between where they arrive and any of the world's doors behind it, at least `fromSight`, so it hides none.
 */
export const MAIN_DOOR_ROOM = { halfWide: 1.4, before: 1.6, fromDoors: DOOR_SPACING + 1, fromSight: 2 } as const;

export interface MainDoorSpotOptions {
  /** Where visitors arrive, on the floor: x and z. */
  at: readonly [number, number];
  /** The way they face as they arrive, in degrees: an entry point's `yaw` (0 faces -Z, turning to the left as it grows). */
  yaw: number;
  /** Whether a visitor may stand at (x, z): the world's own floor, solids and edges. */
  canStand(x: number, z: number): boolean;
  /** Where the world's own doors stand (x, z): the main door keeps `MAIN_DOOR_ROOM.fromDoors` from each. */
  doors?: readonly (readonly [number, number])[];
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
  points: [number, number][];
}

const RAD = Math.PI / 180;

/**
 * The spots to try, in order, each clear of the world's doors, with the floor it needs: the whole door's width, room in
 * front to walk up to it, and the way back to where they arrive. An engine with floors of its own (Godot) tries these
 * with its own rays; `mainDoorSpot` with a world's `canStand`.
 */
export function mainDoorCandidates(o: Omit<MainDoorSpotOptions, "canStand">): MainDoorCandidate[] {
  const [ax, az] = o.at;
  const out: MainDoorCandidate[] = [];
  for (const [deg, far] of MAIN_DOOR_SPOTS) {
    const a = (o.yaw + deg) * RAD;
    // Facing -Z at yaw 0, turning left (toward -X) as it grows: as a camera's rotation.y does.
    const x = ax - Math.sin(a) * far;
    const z = az - Math.cos(a) * far;
    if ((o.doors ?? []).some(([dx, dz]) => Math.hypot(dx - x, dz - z) < MAIN_DOOR_ROOM.fromDoors)) continue;
    if ((o.doors ?? []).some((d) => hides([ax, az], d, [x, z]))) continue;
    // Its front (+Z) turned toward where they arrive.
    const facing = Math.atan2(ax - x, az - z) / RAD;
    out.push({ x: round(x), z: round(z), facing: round(facing), points: floorFor(ax, az, x, z) });
  }
  return out;
}

/** The first clear spot for the main door, or null. */
export function mainDoorSpot(o: MainDoorSpotOptions): MainDoorSpot | null {
  for (const c of mainDoorCandidates(o)) if (c.points.every(([x, z]) => o.canStand(x, z))) return { x: c.x, z: c.z, facing: c.facing };
  return null;
}

function floorFor(ax: number, az: number, x: number, z: number): [number, number][] {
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
  // And floor all the way back to where they arrive, so it isn't behind a wall or across a gap.
  const steps = Math.max(2, Math.ceil(len / 0.5));
  for (let i = 1; i < steps; i++) points.push([x + (tx * i) / steps, z + (tz * i) / steps]);
  return points.map(([px, pz]) => [round(px), round(pz)]);
}

/**
 * Whether a door standing at `spot` would hide the world's door at `door` from someone standing at `at`: it is nearer
 * than that door, and within `MAIN_DOOR_ROOM.fromSight` of the line between them.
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
  return off < MAIN_DOOR_ROOM.fromSight;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
