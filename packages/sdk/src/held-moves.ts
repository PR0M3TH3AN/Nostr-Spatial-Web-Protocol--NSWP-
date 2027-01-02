/**
 * How a long gun is carried on a flat screen by what its holder does: up from below as it is taken in hand and down as
 * it is put away, low and turned across the body while they run, and held up while it reloads (held-reload.ts). It only
 * says where the whole of it is, from the kit's one place for it (held-view.ts); it is back there at once when they
 * press or aim. Never in a headset: there it is where the hand is.
 */
import { heldToReload, type HeldAt } from "./held-reload.js";
import type { HeldViewShape } from "./held-view.js";

export const MOVES = {
  /** Up from below the view, and down out of it (seconds); how far, as a share of the view's height; how it is turned there. */
  taken: 0.4,
  away: 0.24,
  below: 0.6,
  turn: [-0.45, 0.25, -0.3],
  /** Running is faster than this (m/s); how long it takes to carry it so, to come back, and to come back to shoot. */
  runs: 3.2,
  carry: 0.32,
  back: 0.28,
  ready: 0.09,
} as const;
/** Carried running: moved by shares of the view's height as wide as it is far, turned, and swung with each step. */
const RUN_CARRY = { by: [-0.05, -0.05, 0.02], turn: [-0.14, 0.42, 0.16], swing: 0.045 } as const;
/** On a view held upright the round buttons are beside it: it only dips and turns a little. */
const RUN_CARRY_UPRIGHT = { by: [-0.06, -0.01, 0], turn: [-0.1, 0.12, 0.1], swing: 0.03 } as const;

const gentle = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);

export interface HeldDoing {
  dt: number;
  side: "left" | "right";
  /** How far into its reload it is (seconds), or null. */
  reload: number | null;
  /** How fast they go (m/s), and where in their step they are (radians). */
  speed: number;
  step: number;
  /** They aim, or press, or just did: it points where they look. */
  ready: boolean;
  /** They asked for less movement: it is just there, with no swing. */
  still?: boolean;
}
export interface HeldMoves {
  /** A new thing in hand: it comes up from below. */
  take(): void;
  /** What was in hand goes down: `place` says where, until `gone`. */
  putAway(): void;
  readonly gone: boolean;
  place(view: HeldViewShape, held: HeldAt, doing: HeldDoing): HeldAt;
}

export function createHeldMoves(): HeldMoves {
  /** How much of it is up (0 below, 1 held), and which way it goes; how much it is carried as one runs. */
  let up = 1;
  let going: 1 | -1 = 1;
  let run = 0;
  return {
    take() {
      up = 0;
      going = 1;
      run = 0;
    },
    putAway() {
      going = -1;
    },
    get gone() {
      return going < 0 && up <= 0;
    },
    place(view, held, { dt, side, reload, speed, step, ready, still = false }) {
      up = still ? (going > 0 ? 1 : 0) : Math.min(1, Math.max(0, up + (going * dt) / (going > 0 ? MOVES.taken : MOVES.away)));
      const runs = speed > MOVES.runs && !ready && reload === null;
      run = Math.min(1, Math.max(0, run + (runs ? dt / MOVES.carry : -dt / (ready ? MOVES.ready : MOVES.back))));
      const m = side === "left" ? -1 : 1;
      let { base, turn } = held;
      // The view's height as far off as it is held.
      const tall = 2 * Math.tan((view.fov * Math.PI) / 360) * Math.abs(base[2]);
      if (run > 0) {
        const { by, turn: over, swing } = view.aspect < 1 ? RUN_CARRY_UPRIGHT : RUN_CARRY;
        const k = gentle(run);
        const s = still ? 0 : Math.sin(step) * swing;
        base = [base[0] + m * by[0] * tall * k, base[1] + by[1] * tall * k, base[2] + by[2] * tall * k];
        turn = [turn[0] + over[0] * k, turn[1] + m * (over[1] + s) * k, turn[2] + m * (over[2] - s * 0.6) * k];
      }
      if (reload !== null) ({ base, turn } = heldToReload(view, { base, turn }, reload, side));
      if (up < 1) {
        // Quick below the view, where nobody sees it, and soft as it arrives; going down, the other way.
        const k = (1 - up) ** 3;
        base = [base[0], base[1] - MOVES.below * tall * k, base[2]];
        turn = [turn[0] + MOVES.turn[0] * k, turn[1] + m * MOVES.turn[1] * k, turn[2] + m * MOVES.turn[2] * k];
      }
      return { base, turn };
    },
  };
}
