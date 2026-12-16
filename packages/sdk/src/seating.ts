/**
 * Sitting on a world's seats (docs/plans/seats.md, part 3): which places are free, which one a press takes, and how a
 * visitor gets there. Data only: the page walks them, fades the view, lowers it and says they are seated
 * (sites/shared/world.ts). A seat is as solids.ts has it (`kit.seat`).
 *
 * - A place is taken while someone else's head is within `SEAT_TAKEN_M` of it, over the floor: the next one along is
 *   offered, and a seat with none free offers nothing.
 * - A visitor is walked to a seat from its sitting side only, never through it from behind (the agents' playground's
 *   finding): from behind, past its nearer end (behind it, then level with its front), then to its front, each leg
 *   clear of it.
 * - They stand up just in front of it (`SEAT_FRONT_M`), facing as they sat.
 * - The walk never goes through a doorway where another way round doesn't (`clear`): in the Grove, the nearer end of
 *   the bench by the main door led through that door, and a click to sit took the visitor to Cyberspace (2026-12-16).
 *   The page also takes no door by walking while the kit walks them to a seat.
 */
import { seatPlaces, type Seat } from "./solids.js";
import { hypot } from "@nswp/core";

/** A place someone else's head is within this of, over the floor, is taken. */
export const SEAT_TAKEN_M = 0.3;
/** A seat with a free place within this of the visitor stands as a row ("Sit on the bench"), for the keys and a reader. */
export const SEAT_NEAR_M = 3;
/** Where a sitter is walked to, and stands up at: this far in front of their place. */
export const SEAT_FRONT_M = 0.55;
/** Round a seat's end, this far past it, to come at it from the front. */
const ROUND_M = 0.55;

/** One place on a seat: which seat (its place in the page's list), which place on it, where, and which way it faces. */
export interface SeatPlace {
  seat: number;
  place: number;
  at: [number, number, number];
  facing: number;
}

/** Every place on these seats, seat by seat. */
export function placesOf(seats: readonly Seat[]): SeatPlace[] {
  return seats.flatMap((s, seat) => seatPlaces(s).map((p, place) => ({ seat, place, at: p.at, facing: p.facing })));
}

/** Which way a seat faces, as a step over the floor: (x, z), 0 degrees toward +z, 90 toward +x. */
export function facingStep(facing: number): [number, number] {
  const a = (facing * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
}

/** Whether someone (at one of `others`, over the floor) is on this place. */
export function taken(place: SeatPlace, others: readonly (readonly [number, number])[]): boolean {
  return others.some(([x, z]) => hypot(x - place.at[0], z - place.at[2]) <= SEAT_TAKEN_M);
}

/**
 * The free place a press takes: on `seat` where it is given (the one pressed), else on any seat; the nearest to `from`.
 * Null where every place is taken (or there are none).
 */
export function freePlace(seats: readonly Seat[], others: readonly (readonly [number, number])[], from: readonly [number, number], seat?: number): SeatPlace | null {
  let best: SeatPlace | null = null;
  let bestFar = Infinity;
  for (const p of placesOf(seats)) {
    if (seat !== undefined && p.seat !== seat) continue;
    if (taken(p, others)) continue;
    const far = hypot(p.at[0] - from[0], p.at[2] - from[1]);
    if (far < bestFar) {
      best = p;
      bestFar = far;
    }
  }
  return best;
}

/** Just in front of a place, where a sitter is walked to and stands up. */
export function frontOf(place: SeatPlace): [number, number] {
  const [fx, fz] = facingStep(place.facing);
  return [place.at[0] + fx * SEAT_FRONT_M, place.at[2] + fz * SEAT_FRONT_M];
}

/**
 * The way to a place from `from`: straight to its front where they are on its sitting side; else past the seat's
 * nearer end, first behind it, then level with its front (so no leg clips its corner), then to its front. Points over
 * the floor. With `clear` (whether a straight leg from one point to the next goes through no doorway), the farther end
 * where the nearer one's way isn't clear and the farther one's is.
 */
export function routeTo(
  seats: readonly Seat[],
  place: SeatPlace,
  from: readonly [number, number],
  clear?: (a: readonly [number, number], b: readonly [number, number]) => boolean,
): [number, number][] {
  const front = frontOf(place);
  const [fx, fz] = facingStep(place.facing);
  const seat = seats[place.seat];
  const mid = seat ? seat.at : place.at;
  // Ahead of the seat's middle, or level with it: the sitting side.
  if ((from[0] - mid[0]) * fx + (from[1] - mid[2]) * fz >= 0) return [front];
  // Behind: round the nearer end. Across the seat is its facing turned a quarter.
  const ax = fz;
  const az = -fx;
  const half = (seat?.w ?? 0) / 2 + ROUND_M;
  const nearer = (from[0] - mid[0]) * ax + (from[1] - mid[2]) * az >= 0 ? 1 : -1;
  const round = (side: number): [number, number][] => {
    const past = (ahead: number): [number, number] => [mid[0] + ax * half * side + fx * ahead, mid[2] + az * half * side + fz * ahead];
    return [past(-SEAT_FRONT_M), past(SEAT_FRONT_M), front];
  };
  const way = round(nearer);
  if (!clear) return way;
  const isClear = (route: [number, number][]) => route.every((p, i) => clear(i === 0 ? from : route[i - 1]!, p));
  if (isClear(way)) return way;
  const other = round(-nearer);
  return isClear(other) ? other : way;
}

/**
 * Whether a straight walk from `a` to `b` (over the floor, in a doorway's own frame: x across it, z through it) goes
 * through that doorway: it crosses the doorway's plane within its opening, or ends within `depth` of it there. As the
 * page's own walk-in test reads a doorway (`walkedInto`), so what this calls clear is never taken by walking.
 */
export function throughDoorway(a: readonly [number, number], b: readonly [number, number], halfWidth: number, depth = 0.25): boolean {
  const within = (p: readonly [number, number]) => Math.abs(p[0]) < halfWidth && Math.abs(p[1]) < depth;
  if (within(a) || within(b)) return true;
  if ((a[1] > 0) === (b[1] > 0)) return false;
  const t = a[1] / (a[1] - b[1]);
  return Math.abs(a[0] + (b[0] - a[0]) * t) < halfWidth;
}

/** What a seat's row and its press say: the world's own words, else the kit's. */
export function seatWords(says?: string | null): string {
  const own = typeof says === "string" ? says.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  return own || "Sit down";
}
