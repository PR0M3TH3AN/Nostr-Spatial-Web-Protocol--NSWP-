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
 * Where no spot is clear, it still stands, on the least blocked (`mainDoorTries`, `leastBlocked`), and the page warns
 * once: a world always has its door (the orchestrator, 2026-12-16).
 *
 * Plain numbers in, plain numbers out: our worlds' page, the template's and the engine script ask the same thing.
 */
import { DOOR_SPACING, PORTAL_WIDTH } from "./gate-size.js";

/**
 * The spots tried, in order: degrees to the left of the way visitors face as they arrive (negative is to the right),
 * and metres away along the floor. All within 45° of the way they face, so it is in view as they arrive, at a desk and
 * in a headset (the orchestrator, 2026-12-15: "the door is meant to be seen on arriving"). To one side first; then
 * further out and nearer the middle, past the world's doors where they stand to either side. Then wider than that, where
 * a visitor turns a little to find it: better than in front of what the world is about. Straight ahead is last: it
 * covers the middle, so it is stood on only where it is clear and no spot off to a side is (a narrow hall).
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
  [-54, 8],
  [54, 8],
  [-57, 6.5],
  [57, 6.5],
  [-60, 5.5],
  [60, 5.5],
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
  /**
   * What the door must never hide from where they arrive, as a world's own doors: its welcome sign (where it hangs, x
   * and z, and half its width). The Workshop, 2026-12-16: the door stood in front of its welcome sign.
   */
  keepSeen?: readonly { at: readonly [number, number]; half: number }[];
  /**
   * What the world is about, where it names it (`centrepieceSetting`): the door never stands in front of any part of
   * it as they arrive, nor in it. Left out, the way straight ahead is all that is kept clear for it.
   */
  centrepiece?: Centrepiece | null;
  /**
   * The world's own word for where it stands (`mainDoorSetting`): there, and nowhere else is tried. What is wrong with
   * the place, if anything is, is said on the try (`but`), for the page to warn its maker.
   */
  exact?: { at: readonly [number, number]; facing?: number } | null;
}

/** What a world is about, on the floor: where its middle is (x, z), and half its width as seen by those arriving, in metres. */
export interface Centrepiece {
  at: readonly [number, number];
  half: number;
}

/** A world's `centrepiece` setting, read: `{ "at": [x, z], "half": metres }` (half left out, 1). null for anything else. */
export function centrepieceSetting(said: unknown): Centrepiece | null {
  const o = said as { at?: unknown; half?: unknown } | null | undefined;
  if (!o || typeof o !== "object" || !Array.isArray(o.at) || o.at.length !== 2 || !o.at.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const half = o.half === undefined ? 1 : o.half;
  if (typeof half !== "number" || !Number.isFinite(half) || half <= 0) return null;
  return { at: [o.at[0], o.at[1]], half };
}

/**
 * A world's `mainDoor` setting, read: false is no door; `{ "at": [x, z] }`, with `"facing"` in degrees if it shouldn't
 * face where visitors arrive, is exactly there; anything else (true, or nothing said) is the kit's own choice, null.
 */
export function mainDoorSetting(said: unknown): false | { at: [number, number]; facing?: number } | null {
  if (said === false) return false;
  const o = said as { at?: unknown; facing?: unknown } | null | undefined;
  if (!o || typeof o !== "object" || !Array.isArray(o.at) || o.at.length !== 2 || !o.at.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return { at: [o.at[0], o.at[1]], ...(typeof o.facing === "number" && Number.isFinite(o.facing) ? { facing: o.facing } : {}) };
}

/** Where the door stands (x, z) and the way it faces, degrees (as `yaw`: toward the arrival). */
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
  /** Straight ahead, across what the world is about: only where it is clear and no other is, never as the least blocked. */
  middle?: true;
}

/** Each spot as tried, and why it was passed over: too near a door, it would hide one, or no floor. null: taken. */
export interface MainDoorTry {
  x: number;
  z: number;
  /** Degrees to the left of the way they face, and metres away (`MAIN_DOOR_SPOTS`). */
  spot: readonly [number, number];
  why: MainDoorWhy | "not tried" | null;
  /**
   * On the one taken, what is still wrong with it: where the world said exactly where (`exact`), why the kit would have
   * passed it over; "covers the middle" where the kit found no clear spot to either side.
   */
  but?: MainDoorWhy;
  /** The way it faces, in degrees, where the world said so (`exact`): otherwise toward where visitors arrive. */
  facing?: number;
  /**
   * Set on the one taken where no spot was clear, so a world always has its main door (the orchestrator, 2026-12-16:
   * a builder's full front room with no door is worse than a door beside a sign): of the spots clear of the world's
   * doors and welcome if any are, else of those only hiding the welcome, else of all; why it was passed over at first, and
   * how many of its points (`of`: its floor and the way to its opening) aren't clear. The fewest; the earlier spot of
   * those as few (nearest the way they face, as the spots are tried).
   */
  leastBlocked?: { was: MainDoorWhy; blocked: number; of: number };
}
/** What can be wrong with a spot. */
export type MainDoorWhy = "hides the centrepiece" | "near a door" | "hides a door" | "hides the welcome" | "covers the middle" | "no floor" | "in the way";

const RAD = Math.PI / 180;

/** Every spot in order, where it is and the floor it needs, and why it can't be, before any floor is asked. */
function spotsFor(o: Omit<MainDoorSpotOptions, "canStand">, spots: readonly (readonly [number, number])[] = MAIN_DOOR_SPOTS): (MainDoorCandidate & { spot: readonly [number, number]; why: MainDoorWhy | null })[] {
  const [ax, az] = o.at;
  return spots.map((spot) => {
    const [deg, far] = spot;
    const a = (o.yaw + deg) * RAD;
    // Facing -Z at yaw 0, turning left (toward -X) as it grows: as a camera's rotation.y does.
    const x = ax - Math.sin(a) * far;
    const z = az - Math.cos(a) * far;
    const doors = o.doors ?? [];
    const c = o.centrepiece;
    const why = c && (Math.hypot(c.at[0] - x, c.at[1] - z) < c.half + MAIN_DOOR_ROOM.mainHalf || hides([ax, az], c.at, [x, z], c.half, 0))
      ? "hides the centrepiece"
      : doors.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < MAIN_DOOR_ROOM.fromDoors)
      ? "near a door"
      : doors.some((d) => hides([ax, az], d, [x, z]))
        ? "hides a door"
        : (o.keepSeen ?? []).some((k) => hides([ax, az], k.at, [x, z], k.half))
          ? "hides the welcome"
          : // The line straight ahead, as they arrive, is the world's own: what it is about stands there, solid or not (the
            // Observatory's orrery, 2026-12-21). The door's frame never crosses it.
            Math.cos(deg * RAD) > 0 && Math.abs(Math.sin(deg * RAD)) * far < MAIN_DOOR_ROOM.mainHalf
            ? "covers the middle"
            : null;
    // Its front (+Z) turned toward where they arrive.
    const facing = Math.atan2(ax - x, az - z) / RAD;
    const { floor, between } = floorFor(ax, az, x, z);
    return { x: round(x), z: round(z), facing: round(facing), points: [...floor, ...between], floor, between, spot, why };
  });
}

/**
 * The spots to try, in order, each clear of the world's doors and hiding none of them, with the floor it needs: the
 * whole door's width, room in front to walk up to it, and the way back to where they arrive. An engine with floors of
 * its own (Godot) tries these with its own rays; `mainDoorSpot` with a world's `canStand`. `the rest`: those that would
 * be in the way of something of the world's, for where there are no others; in front of its centrepiece only if all are.
 */
export function mainDoorCandidates(o: Omit<MainDoorSpotOptions, "canStand">, which: "clear of the doors" | "the rest" = "clear of the doors"): MainDoorCandidate[] {
  const all = spotsFor(o).filter((c) => (c.why === null || c.why === "covers the middle") === (which === "clear of the doors"));
  const besides = all.filter((c) => c.why !== "hides the centrepiece");
  return (besides.length ? besides : all)
    .map(({ x, z, facing, points, floor, between, why }) => ({ x, z, facing, points, floor, between, ...(why === "covers the middle" ? { middle: true as const } : {}) }));
}

/**
 * Every spot as tried, in order, and why each before the one taken was passed over: for a trial, or a world's maker.
 * One is always taken: the first clear spot, or where none is, the least blocked (`leastBlocked`), of those clear of
 * the world's doors if any are, else of them all.
 */
export function mainDoorTries(o: MainDoorSpotOptions): MainDoorTry[] {
  let taken = false;
  const sees = o.canSee ?? o.canStand;
  const clear = (points: [number, number][]) => points.every(([px, pz]) => o.canStand(px, pz));
  const seen = (points: [number, number][]) => points.every(([px, pz]) => sees(px, pz));
  // Its own floor is somewhere to stand, and nothing hangs over it (a sign) or across the way to it.
  const wrong = (c: MainDoorCandidate) => (!clear(c.floor) ? "no floor" : !seen(c.floor) || !seen(c.between) ? "in the way" : null);
  if (o.exact) {
    const [x, z] = o.exact.at;
    const [lx, lz] = [x - o.at[0], z - o.at[1]];
    const spot: [number, number] = [round(Math.atan2(-lx, -lz) / RAD - o.yaw), round(Math.hypot(lx, lz))];
    const [c] = spotsFor(o, [spot]);
    const but = c.why ?? wrong(c);
    return [{ x: round(x), z: round(z), spot, why: null, ...(but ? { but } : {}), ...(o.exact.facing !== undefined ? { facing: o.exact.facing } : {}) }];
  }
  const spots = spotsFor(o);
  const tries: MainDoorTry[] = spots.map((c) => {
    const { x, z, spot } = c;
    if (taken) return { x, z, spot, why: "not tried" };
    const reason = c.why ?? wrong(c);
    if (reason === null) taken = true;
    return { x, z, spot, why: reason };
  });
  if (taken || spots.length === 0) return tries;
  // No spot to either side is clear: straight ahead, where that is (a narrow hall), before one that is blocked.
  const ahead = spots.findIndex((c) => c.why === "covers the middle" && wrong(c) === null);
  if (ahead >= 0) {
    tries[ahead] = { ...tries[ahead], why: null, but: "covers the middle" };
    return tries;
  }
  // Nowhere clear: the spot with the fewest points not clear, its floor and its view, of those clear of the doors and
  // the welcome; failing any, of those that only hide the welcome; failing any, of those near or hiding a door. In
  // front of what the world is about only where every spot is.
  const aboutTheWorld = (why: (typeof spots)[number]["why"]) => why === "covers the middle" || why === "hides the centrepiece";
  const tiers: ((why: (typeof spots)[number]["why"]) => boolean)[] = [(why) => why === null, (why) => why === "hides the welcome", (why) => !aboutTheWorld(why), () => true];
  const inTier = tiers.find((t) => spots.some((c) => t(c.why)))!;
  let best = -1;
  let fewest = Infinity;
  spots.forEach((c, i) => {
    if (!inTier(c.why)) return;
    const blocked = c.floor.filter(([px, pz]) => !o.canStand(px, pz) || !sees(px, pz)).length + c.between.filter(([px, pz]) => !sees(px, pz)).length;
    if (blocked < fewest) [best, fewest] = [i, blocked];
  });
  const was = tries[best].why as NonNullable<MainDoorTry["leastBlocked"]>["was"];
  tries[best] = { ...tries[best], why: null, leastBlocked: { was, blocked: fewest, of: spots[best].points.length } };
  return tries;
}

/** The spot for the main door: the first clear one, or the least blocked (`mainDoorTries`). null only with no spots. */
export function mainDoorSpot(o: MainDoorSpotOptions): MainDoorSpot | null {
  const taken = mainDoorTries(o).find((t) => t.why === null);
  if (!taken) return null;
  if (o.exact) return { x: taken.x, z: taken.z, facing: taken.facing ?? round(Math.atan2(o.at[0] - taken.x, o.at[1] - taken.z) / RAD) };
  const c = [...mainDoorCandidates(o), ...mainDoorCandidates(o, "the rest")].find((k) => k.x === taken.x && k.z === taken.z)!;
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
  // The door's own floor, all of it: across its whole width with its wings every quarter of it, from a little behind
  // its face (its frame's depth) to just in front; three points across missed a plinth 0.66 m from its middle (the
  // Gallery, 2026-12-16). Then the room in front to walk up to it.
  const points: [number, number][] = [];
  for (const back of [-0.35, 0, 0.35])
    for (const k of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) points.push([x + sx * halfWide * k + fx * back, z + sz * halfWide * k + fz * back]);
  points.push(
    [x + fx * before, z + fz * before],
    [x + fx * before + sx * halfWide * 0.5, z + fz * before + sz * halfWide * 0.5],
    [x + fx * before - sx * halfWide * 0.5, z + fz * before - sz * halfWide * 0.5],
  );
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
function hides(at: readonly [number, number], door: readonly [number, number], spot: readonly [number, number], doorHalf: number = MAIN_DOOR_ROOM.doorHalf, hiddenMost: number = MAIN_DOOR_ROOM.hiddenMost): boolean {
  const lx = door[0] - at[0];
  const lz = door[1] - at[1];
  const len = Math.hypot(lx, lz);
  if (len < 1e-6) return false;
  // How far along the line the spot is, and how far off it.
  const along = ((spot[0] - at[0]) * lx + (spot[1] - at[1]) * lz) / len;
  if (along <= 0 || along >= len) return false;
  const off = Math.abs((spot[0] - at[0]) * lz - (spot[1] - at[1]) * lx) / len;
  const { mainHalf } = MAIN_DOOR_ROOM;
  const seen = (doorHalf * along) / len;
  return off < mainHalf + seen * (1 - 2 * hiddenMost);
}

const round = (v: number) => Math.round(v * 1000) / 1000;
