/**
 * Which forearm the arch is on in a headset: the one hand turned palm up, near and in view, held a moment
 * (docs/backlog/headset-menu-on-the-arm.md). The same test and the same timing in every world: the kit's own
 * (console.ts) and a world of another engine, which hands its grips to `hands()` (engine-hands.ts) and draws what
 * comes back. Nothing here draws or touches a headset: it is numbers in, a side out.
 */
import { hypot3 } from "@nswp/core";

/** A point or a way in the room, in metres: `[x, y, z]`, y up. */
export type Vec3 = readonly [number, number, number];

/** A tracked hand, as this test needs it: where its grip is, the way its palm faces, and whether it is busy. */
export interface ArmHand {
  side: "left" | "right";
  at: Vec3;
  /** The way the palm faces, a unit vector. */
  palm: Vec3;
  /** Pressing anything, or holding something of the world's: such a hand doesn't bring the arch up. */
  busy: boolean;
}

/**
 * How near, how much in view and how far turned up a hand must be. A hand that is the arm already is held on to a
 * little less up and a little further (`keep`), so the arch doesn't flicker at the edge.
 */
export const ARM_UP = {
  far: 0.7,
  inView: 0.5,
  up: 0.6,
  keep: { far: 0.8, inView: 0.35, up: 0.35 },
  /** Seconds a palm is up before the arch comes, and down before it goes. */
  showAfter: 0.3,
  hideAfter: 0.5,
} as const;

/**
 * The arch and the world's tile on the forearm: each 4.5 cm wide, 1 cm apart. At the 45 cm or so a forearm turned up
 * is from the eyes, that is 5.7° across: the floating arch's 15 cm at 75 cm was 11.4°, a pointing target of the same
 * order as the bar's keys.
 */
export const ARM_TILE = { width: 0.045, gap: 0.01 } as const;
/**
 * The menu opened on the arm: the same horizontal menu with its bar, at 0.5 of its floating size, 12 cm above the
 * forearm and a fifth of the way to the eyes. Floating, it is 1.0 m wide at about 1.05 m: 51° across. On the arm it is
 * 0.5 m wide at about 0.45 m: 58° across, so its text is a little larger in view than the floating menu's, which was
 * sized to be read on a Quest 3S (SHEET_LOOK; docs/plans/headset-menu.md).
 */
export const ARM_MENU = { scale: 0.5, above: 0.12, towardEyes: 0.2 } as const;

/** The line said once, the first time a visitor is in a headset: how to find the menu. */
export const FIND_ARM_LINE = "Turn a hand palm up to find your menu.";
/** Where it is kept that it was said, so it is said once. */
export const FOUND_ARM = "nswp.console.found-arm";

/** The hand turned palm up this frame, or "": `arm` is the one the arch is on now, held on to more loosely. */
export function palmUpNow(hands: readonly ArmHand[], head: Vec3, facing: Vec3, arm: "left" | "right" | ""): "left" | "right" | "" {
  let now: "left" | "right" | "" = "";
  for (const h of hands) {
    const keep = h.side === arm;
    const to = [h.at[0] - head[0], h.at[1] - head[1], h.at[2] - head[2]] as const;
    const far = hypot3(to[0], to[1], to[2]);
    const inView = far > 0 ? (to[0] * facing[0] + to[1] * facing[1] + to[2] * facing[2]) / far : 0;
    const up = h.palm[1];
    const t = keep ? ARM_UP.keep : ARM_UP;
    if (far < t.far && inView > t.inView && up > t.up && !(!keep && h.busy)) {
      now = h.side;
      if (keep) break;
    }
  }
  return now;
}

/**
 * The arch's arm from frame to frame: up a moment and it comes, to the other hand if that one is turned up a moment,
 * down a moment and it goes. `dropped` is true the frame it went: a menu opened on that arm is put away with it.
 */
export function createArmKeeper(): { frame(dt: number, nowUp: "left" | "right" | ""): { arm: "left" | "right" | ""; dropped: boolean }; readonly arm: "left" | "right" | ""; drop(): void; reset(): void } {
  let arm: "left" | "right" | "" = "";
  let upHand: "left" | "right" | "" = "";
  let upFor = 0;
  let downFor = 0;
  return {
    get arm() {
      return arm;
    },
    frame(dt, nowUp) {
      if (nowUp && nowUp === upHand) upFor += dt;
      else upFor = nowUp ? dt : 0;
      upHand = nowUp;
      if (nowUp) downFor = 0;
      else downFor += dt;
      let dropped = false;
      if (!arm && nowUp && upFor > ARM_UP.showAfter) arm = nowUp;
      else if (arm && nowUp && nowUp !== arm && upFor > ARM_UP.showAfter) arm = nowUp;
      else if (arm && !nowUp && downFor > ARM_UP.hideAfter) {
        arm = "";
        dropped = true;
      }
      return { arm, dropped };
    },
    /** No arm now (its hand is gone, or the session ended), the timers left as they are. */
    drop() {
      arm = "";
    },
    reset() {
      arm = "";
      upHand = "";
      upFor = 0;
      downFor = 0;
    },
  };
}
