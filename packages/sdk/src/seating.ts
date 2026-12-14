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
 * the floor.
 */
export function routeTo(seats: readonly Seat[], place: SeatPlace, from: readonly [number, number]): [number, number][] {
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
  const side = (from[0] - mid[0]) * ax + (from[1] - mid[2]) * az >= 0 ? 1 : -1;
  const past = (ahead: number): [number, number] => [mid[0] + ax * half * side + fx * ahead, mid[2] + az * half * side + fz * ahead];
  return [past(-SEAT_FRONT_M), past(SEAT_FRONT_M), front];
}

/** What a seat's row and its press say: the world's own words, else the kit's. */
export function seatWords(says?: string | null): string {
  const own = typeof says === "string" ? says.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  return own || "Sit down";
}
