/**
 * A throw in a headset is the hand's own (docs/plans/intent-in-every-mode.md, step 3): what is let go leaves with the
 * speed and way the hand had over its last tenth of a second, and turning as the wrist turned. **No help at all**
 * (the orchestrator, for the owner, 2026-12-01): nothing is aimed for them, sped up or smoothed beyond the window.
 * The owner's Quest judges it; any help added later is said, never hidden.
 *
 * Plain arithmetic, tested without a headset: a hand's places and turns, each with when.
 */
import { hypot3, SEND_FLIGHT_LIMITS } from "@nswp/core";

/** Where a hand was, and how it was turned, at a moment (seconds), in the world. */
export interface HandSample {
  t: number;
  at: readonly [number, number, number];
  /** Its turn, as a quaternion x, y, z, w. */
  turn: readonly [number, number, number, number];
}

/** What a throw is: the way and speed it leaves with (metres a second), and its spin (radians a second about x, y, z). */
export interface HandThrow {
  velocity: [number, number, number];
  spin: [number, number, number];
  /** How fast, metres a second. */
  speed: number;
}

/** Over how long a hand's motion makes the throw, in seconds: its last tenth. */
export const THROW_WINDOW = 0.1;
/** The fastest a thrown thing may leave, metres a second: as fast as anything sent out (NSWP-17). */
export const THROW_MOST = SEND_FLIGHT_LIMITS.speed;
/** The fastest it may spin, radians a second: about six turns a second. */
export const SPIN_MOST = 40;

/** Samples kept: no older than this window and a little more, and never more than this many. */
export const HAND_SAMPLES_KEPT = 16;

/**
 * The throw from a hand's last samples, newest last: its speed and way from the first sample within the last
 * `THROW_WINDOW` to the newest, its spin from how its turn changed between them. Still, or with fewer than two
 * samples, nothing: a thing let go from a still hand drops.
 */
export function handThrow(samples: readonly HandSample[]): HandThrow {
  const still: HandThrow = { velocity: [0, 0, 0], spin: [0, 0, 0], speed: 0 };
  const last = samples[samples.length - 1];
  if (!last || samples.length < 2) return still;
  const first = samples.find((s) => last.t - s.t <= THROW_WINDOW + 1e-9 && s !== last) ?? samples[samples.length - 2]!;
  const dt = last.t - first.t;
  if (!(dt > 1e-4)) return still;
  let velocity: [number, number, number] = [(last.at[0] - first.at[0]) / dt, (last.at[1] - first.at[1]) / dt, (last.at[2] - first.at[2]) / dt];
  let speed = hypot3(velocity[0], velocity[1], velocity[2]);
  if (!Number.isFinite(speed)) return still;
  if (speed > THROW_MOST) {
    velocity = velocity.map((v) => (v * THROW_MOST) / speed) as [number, number, number];
    speed = THROW_MOST;
  }
  // The turn from the first to the last: last × first⁻¹, as an axis and an angle, over the time between.
  const [ax, ay, az, aw] = first.turn;
  const [bx, by, bz, bw] = last.turn;
  // b * conj(a)
  let x = bw * -ax + bx * aw + by * -az - bz * -ay;
  let y = bw * -ay - bx * -az + by * aw + bz * -ax;
  let z = bw * -az + bx * -ay - by * -ax + bz * aw;
  let w = bw * aw - bx * -ax - by * -ay - bz * -az;
  if (w < 0) [x, y, z, w] = [-x, -y, -z, -w];
  const sin = hypot3(x, y, z);
  const angle = 2 * Math.atan2(sin, w);
  const rate = Math.min(SPIN_MOST, angle / dt);
  const spin: [number, number, number] = sin > 1e-9 && Number.isFinite(rate) ? [(x / sin) * rate, (y / sin) * rate, (z / sin) * rate] : [0, 0, 0];
  return { velocity, spin, speed };
}
