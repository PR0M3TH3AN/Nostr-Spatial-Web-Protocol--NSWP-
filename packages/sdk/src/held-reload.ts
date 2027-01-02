/**
 * How a rifle is held up to be reloaded, on a flat screen: its magazine and its handle are at the foot of the view or
 * below it where it is held to shoot, so while it reloads it comes up and toward the middle and rolls over, and it is
 * back where it was before the reload is over. By the clip's own time. The item's clip moves its parts and is left as it
 * is; this only says where the whole of it is, as held-view.ts does. Never in a headset: there it is where the hand is.
 *
 * Plain arithmetic, by shares of the view like the hold it leaves: the same on every screen.
 */
import { type HeldViewShape } from "./held-view.js";

type V3 = [number, number, number];
/** Where an item is before the eye: its base, and its turn (x, y, z). */
export interface HeldAt {
  base: V3;
  turn: V3;
}
/** Where a point of the item is put: shares of the view across and down, how far off (m), and the item's turn (x, y, z). */
export interface Shown {
  point: V3;
  across: number;
  down: number;
  depth: number;
  turn: V3;
}
/** One screen's way: held so while the magazine changes, and so while the handle is drawn. */
export interface ReloadHold {
  magazine: Shown;
  handle: Shown;
  /**
   * How far it sinks while a new magazine is fetched, as a share of the view's height: the clip takes the old one away
   * and brings the new one in below the picture, and both must be under its foot then.
   */
  dip: number;
}
/** By the clip (seconds): up from the hold, over to the handle, and back down; and the dip between. */
export const RELOAD_TIMES = { up: [0, 0.36], over: [1.2, 1.5], back: [1.7, 2.14], sinks: [0.44, 0.7], rises: [0.98, 1.24] } as const;

/** On a wide view, and on one held upright. */
export const RELOAD_HOLD: ReloadHold = {
  magazine: { point: [0.005, 0.12, 0.08], across: 0.52, down: 0.72, depth: 0.34, turn: [-0.05, 0.55, 0.1] },
  handle: { point: [0.0, 0.21, 0.24], across: 0.53, down: 0.72, depth: 0.34, turn: [0.1, 0.4, 0.45] },
  dip: 0.07,
};
export const RELOAD_HOLD_UPRIGHT: ReloadHold = {
  magazine: { point: [0.005, 0.12, 0.08], across: 0.32, down: 0.72, depth: 0.56, turn: [0.3, 0.05, -0.1] },
  handle: { point: [0.0, 0.21, 0.24], across: 0.42, down: 0.76, depth: 0.6, turn: [0.15, 0.1, 0.2] },
  dip: 0.05,
};

/** From nothing to all with no jerk at either end. */
const gently = (t: number, [from, to]: readonly [number, number]): number => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * k * (k * (k * 6 - 15) + 10);
};

/** A point of the item, turned as three.js's Euler "XYZ" turns it. */
const turned = ([x, y, z]: V3, [ax, ay, az]: V3): V3 => {
  [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
  [x, z] = [x * Math.cos(ay) + z * Math.sin(ay), -x * Math.sin(ay) + z * Math.cos(ay)];
  [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
  return [x, y, z];
};

/** The base of an item, before the eye, that puts its point there. */
export function baseFor(view: HeldViewShape, s: Shown): V3 {
  const half = Math.tan((view.fov * Math.PI) / 360);
  const p = turned(s.point, s.turn);
  return [(2 * s.across - 1) * s.depth * half * view.aspect - p[0], (1 - 2 * s.down) * s.depth * half - p[1], -s.depth - p[2]];
}

/**
 * Where the item is, so far into its reload (`t`, seconds), from where it is held (`base`, `turn`). `side`: a left hand's
 * is the same in a mirror. Before the reload and after `RELOAD_TIMES.back` it is just where it is held.
 */
export function heldToReload(view: HeldViewShape, held: HeldAt, t: number, side: "left" | "right" = "right", way?: ReloadHold): HeldAt {
  const up = gently(t, RELOAD_TIMES.up) * (1 - gently(t, RELOAD_TIMES.back));
  if (up <= 0) return held;
  const { magazine, handle, dip } = way ?? (view.aspect < 1 ? RELOAD_HOLD_UPRIGHT : RELOAD_HOLD);
  // Further over on a view wider than a desk's, a phone on its side: its stock stays clear of the round buttons there.
  const aside = Math.min(0.1, Math.max(0, (view.aspect - 1.6) * 0.2));
  const on = gently(t, RELOAD_TIMES.over);
  const sunk = dip * gently(t, RELOAD_TIMES.sinks) * (1 - gently(t, RELOAD_TIMES.rises));
  const [a, b] = [baseFor(view, { ...magazine, across: magazine.across - aside, down: magazine.down + sunk }), baseFor(view, handle)];
  const m = side === "left" ? -1 : 1;
  const mix = (x: number, y: number, k: number): number => x + (y - x) * k;
  const at = (i: 0 | 1 | 2): number => mix(held.base[i], mix(a[i], b[i], on) * (i === 0 ? m : 1), up);
  const by = (i: 0 | 1 | 2): number => mix(held.turn[i], mix(magazine.turn[i], handle.turn[i], on) * (i === 0 ? 1 : m), up);
  return { base: [at(0), at(1), at(2)], turn: [by(0), by(1), by(2)] };
}
