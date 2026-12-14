import { hypot, hypot3 } from "@nswp/core";
/**
 * What is held, swung, in a headset (docs/plans/intent-in-every-mode.md, step 4): a strike is the held thing meeting
 * a shape of the world fast enough to be one, and how hard is its speed where it met; a block is holding it across
 * the front of the body. By the body, with no help: nothing is aimed or sped up for the visitor.
 *
 * Plain arithmetic, tested without a headset: where the head is and which way it faces, where the held thing's middle
 * is and which way its length runs.
 */

/** Slower than this where it meets, metres a second, it is a touch, not a strike. */
export const STRIKE_LEAST = 1;
/** One strike on one thing at most this often, in seconds: a swing through it is one strike, not a run of them. */
export const STRIKE_AGAIN = 0.3;

/** How far from straight across a held thing's length may run and still block, in radians (30 degrees). */
export const BLOCK_ACROSS = Math.PI / 6;
/** Where a block is held: this near in front of the eyes, and between these depths below them, in metres. */
export const BLOCK_AHEAD = { least: 0.1, most: 0.7 };
export const BLOCK_BELOW = { least: 0.05, most: 0.9 };

type V3 = readonly [number, number, number];

/**
 * Whether a held thing is held across the front of the body: its middle in front of the eyes, below them and not far
 * off, and its length running across, near level: at right angles to the way the head faces, within `BLOCK_ACROSS`.
 * `facing` is the way the head faces, any length; only its level part counts.
 */
export function isBlocking(eyes: V3, facing: V3, middle: V3, length: V3): boolean {
  const fl = hypot(facing[0], facing[2]);
  const ll = hypot3(length[0], length[1], length[2]);
  if (fl < 1e-6 || ll < 1e-6) return false;
  const ahead: V3 = [facing[0] / fl, 0, facing[2] / fl];
  const across: V3 = [-ahead[2], 0, ahead[0]];
  const d: V3 = [middle[0] - eyes[0], middle[1] - eyes[1], middle[2] - eyes[2]];
  const front = d[0] * ahead[0] + d[2] * ahead[2];
  const below = -d[1];
  if (front < BLOCK_AHEAD.least || front > BLOCK_AHEAD.most || below < BLOCK_BELOW.least || below > BLOCK_BELOW.most) return false;
  // Its length against straight across: either way along it.
  const cos = Math.abs((length[0] * across[0] + length[2] * across[2]) / ll);
  return Math.acos(Math.min(1, cos)) <= BLOCK_ACROSS;
}

/** A strike: what was met, where, and how hard (the held thing's speed there, metres a second, and its way). */
export interface Strike {
  at: [number, number, number];
  speed: number;
  velocity: [number, number, number];
}

/**
 * A strike from where a held thing's middle was and is, over `dt` seconds (by the clock), meeting something at `hit`:
 * a strike if it was going at least `STRIKE_LEAST`, else nothing.
 */
export function strikeOf(from: V3, to: V3, dt: number, hit: V3): Strike | null {
  if (!(dt > 1e-4)) return null;
  const velocity: [number, number, number] = [(to[0] - from[0]) / dt, (to[1] - from[1]) / dt, (to[2] - from[2]) / dt];
  const speed = hypot3(velocity[0], velocity[1], velocity[2]);
  if (!Number.isFinite(speed) || speed < STRIKE_LEAST) return null;
  return { at: [hit[0], hit[1], hit[2]], speed, velocity };
}
