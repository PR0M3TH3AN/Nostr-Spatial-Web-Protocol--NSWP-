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
 * The menu opened on the arm: the same horizontal menu with its bar, at 0.5 of its floating size, laid along the
 * forearm and over it, at least half a metre from the eyes (`armPlace`). Floating, it is 1.0 m wide at about 1.05 m:
 * 51° across. On the arm it is 0.5 m wide at 0.5 m or a little more: about 53° across, read as the floating menu is,
 * which was sized for a Quest 3S (SHEET_LOOK; docs/plans/headset-menu.md). `above` and `towardEyes` are what an engine
 * script before version 30 placed it by (12 cm above the forearm, a fifth of the way to the eyes, which put it near the
 * face); `hands()` now answers `armPlace` instead.
 */
export const ARM_MENU = { scale: 0.5, above: 0.12, towardEyes: 0.2 } as const;

/**
 * The forearm, from a hand's grip (docs/backlog/headset-menu-on-the-arm.md, "Where it sits, from the owner's Quest").
 * In WebXR's grip space, which the artist's hands are authored in (packages/sdk/assets/hands): x runs across the palm,
 * out of the left palm and into the right; the fingers close round z, and -z is the way the thumb points, as a sword
 * held in the fist would; the wrist is 5.6 cm along +y from the grip and 3.8 cm toward the back of the hand. The
 * forearm runs from the wrist back along the controller's ray, which Meta lines up with it: in a Quest's grip space
 * (its grip turned 45° down from its ray) that is 0.70 of +y and 0.70 of +z, a little toward the back of the hand.
 * Until 2026-12-11 the kit started from the grip and went 10 cm along +z: that put the arch below the knuckles, on the
 * controller's underside (the owner's Quest 3S, in BitBrowser), and pulled the menu toward the face.
 */
export const FOREARM = {
  /** The wrist from the grip, in the grip's own space: toward the back of the hand (against `palm`), along y, along z. */
  wrist: { back: 0.038, y: 0.056, z: 0.008 },
  /** The way up the forearm from the wrist, in the grip's own space: against `palm`, along y, along z. */
  elbow: { back: 0.122, y: 0.702, z: 0.702 },
  /** The arch: this far up the forearm from the wrist, and this far off its middle, on the side the eyes see. */
  tiles: { up: 0.05, off: 0.035 },
  /**
   * The menu: over the point this far up the forearm from the wrist and this far off it, on the side seen, pushed out
   * along the line from the eyes to at least `reach` from them (nearer is hard to read in a headset, and was too near
   * the owner's face); its lower edge raised in view to `gap` (at that distance) over that point, the arch, and the
   * hand (`hand` over the grip, on the side seen), whichever is seen highest. `half` is about half the kit's menu's
   * height on the arm, to face its middle to the eyes.
   */
  menu: { up: 0.12, off: 0.04, reach: 0.5, gap: 0.03, hand: 0.06, half: 0.17 },
} as const;

/** A grip, as `armPlace` needs it: where it is, the way its palm faces (unit), and its own z axis (unit). */
export interface ArmGrip {
  at: Vec3;
  palm: Vec3;
  z: Vec3;
}

/** Where the arch and the menu go on a forearm, in the room. Every way is a unit vector. */
export interface ArmPlace {
  /** The wrist, and the way up the forearm from it, toward the elbow. */
  wrist: Vec3;
  elbow: Vec3;
  /** The side of the forearm the eyes see: across it, toward the eyes. */
  top: Vec3;
  /** Where the arch goes (the world's tile beside it, toward the elbow). */
  tiles: Vec3;
  /**
   * The menu standing on the forearm (the owner's Pip-Boy shape, 2026-12-09): its lower edge just over the forearm as
   * the eyes see it, half a metre or more from them, so the hand and the arch are below it and nothing of it is
   * hidden; facing the eyes, so it can be read; and turned in view to lie along the forearm as it is seen, up to
   * `ARM_LEAN` either way, back toward level as the forearm is seen more upright than that, and level with the
   * forearm held straight out. `foot` is the middle of its lower edge: a world puts its own menu there, its lower
   * edge along `right`. Then its right, its up, and its face (toward the eyes).
   */
  menu: { foot: Vec3; right: Vec3; up: Vec3; face: Vec3 };
}

const armSub = (a: Vec3, b: Vec3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const armDot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const armCross = (a: Vec3, b: Vec3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const armNorm = (a: Vec3, or: Vec3): [number, number, number] => {
  const n = hypot3(a[0], a[1], a[2]);
  return n > 1e-6 ? [a[0] / n, a[1] / n, a[2] / n] : [or[0], or[1], or[2]];
};
const armOff = (from: Vec3, by: Vec3, k: number): [number, number, number] => [from[0] + by[0] * k, from[1] + by[1] * k, from[2] + by[2] * k];
/** `v` with its share along the unit `along` taken out, made unit: or `or`. */
const armAcross = (v: Vec3, along: Vec3, or: Vec3) => armNorm(armOff(v, along, -armDot(v, along)), or);

/** The most the menu on the arm is turned in view to follow the forearm, either way: past it, words are hard to read. */
export const ARM_LEAN = (40 * Math.PI) / 180;

/**
 * Where the arch and the menu go on the forearm of the hand whose grip this is, seen from `head` looking along
 * `facing`. The same in every world: console.ts places by it, and `hands()` answers it to an engine.
 */
export function armPlace(grip: ArmGrip, side: "left" | "right", head: Vec3, facing: Vec3): ArmPlace {
  // The grip's x, out of the left palm and into the right; its y from z and x (x × y = z).
  const x: Vec3 = side === "left" ? grip.palm : [-grip.palm[0], -grip.palm[1], -grip.palm[2]];
  const z = grip.z;
  const y = armNorm(armCross(z, x), [0, 1, 0]);
  const w = FOREARM.wrist;
  const wrist = armOff(armOff(armOff(grip.at, grip.palm, -w.back), y, w.y), z, w.z);
  const e = FOREARM.elbow;
  const elbow = armNorm(armOff(armOff(armOff([0, 0, 0], grip.palm, -e.back), y, e.y), z, e.z), y);
  const top = armAcross(armSub(head, wrist), elbow, grip.palm);
  const tiles = armOff(armOff(wrist, elbow, FOREARM.tiles.up), top, FOREARM.tiles.off);
  // Over the forearm, seen from the eyes, and no nearer them than `reach`.
  const m = FOREARM.menu;
  const over = armOff(armOff(wrist, elbow, m.up), top, m.off);
  const sight = armSub(over, head);
  const far = hypot3(sight[0], sight[1], sight[2]);
  const out = far > 1e-6 ? armOff(head, sight, Math.max(far, m.reach) / far) : over;
  // How far it is turned from level, facing the eyes from there: the forearm as seen turns it as far as ARM_LEAN;
  // seen steeper, less, back to level when it is seen upright (held straight out) or end on. Smooth all the way, so
  // the menu never flips.
  const lean = armLean(elbow, armNorm(armSub(head, out), [0, 0, 1]), facing);
  // Its lower edge `gap` over that, the arch and the hand as seen, whichever is highest; and its face turned to the eyes
  // from its middle, about `half` higher.
  const first = armTurned(armNorm(armSub(head, out), [0, 0, 1]), facing, lean);
  const seenAt = (p: Vec3) => Math.asin(Math.max(-1, Math.min(1, armDot(armNorm(armSub(p, head), first.face), first.up))));
  const highest = Math.max(seenAt(over), seenAt(tiles), seenAt(armOff(grip.at, top, m.hand)));
  const reach = hypot3(...armSub(out, head));
  const raise = Math.max(0, highest - seenAt(out)) + Math.atan(m.gap / Math.max(reach, 1e-6));
  const foot = armOff(out, first.up, reach * Math.tan(Math.min(raise, Math.PI / 3)));
  // Twice, so its middle is found from its own up, near enough.
  let turned = first;
  for (let i = 0; i < 2; i++) turned = armTurned(armNorm(armSub(head, armOff(foot, turned.up, m.half)), first.face), facing, lean);
  return { wrist, elbow, top, tiles, menu: { foot, ...turned } };
}

/** The seen forearm's angle from level on a face, eased to level past ARM_LEAN and when seen short (see `armPlace`). */
function armLean(elbow: Vec3, face: Vec3, facing: Vec3): number {
  const { level, levelUp } = armLevel(face, facing);
  const seen = armOff(elbow, face, -armDot(elbow, face));
  const seenLong = hypot3(seen[0], seen[1], seen[2]);
  if (seenLong < 1e-6) return 0;
  // Either way along it: -90° to 90°.
  let a = Math.atan2(armDot(seen, levelUp), armDot(seen, level));
  if (a > Math.PI / 2) a -= Math.PI;
  if (a < -Math.PI / 2) a += Math.PI;
  const steep = Math.abs(a);
  const most = steep <= ARM_LEAN ? steep : (ARM_LEAN * (Math.PI / 2 - steep)) / (Math.PI / 2 - ARM_LEAN);
  return Math.sign(a) * most * Math.min(1, Math.max(0, (seenLong - 0.3) / 0.3));
}

/** Level on a face: the visitor's right (from where the head faces) across it, and up on it. */
function armLevel(face: Vec3, facing: Vec3) {
  const level = armAcross(armNorm([-facing[2], 0, facing[0]], [1, 0, 0]), face, [1, 0, 0]);
  return { level, levelUp: armCross(face, level) };
}

/** A face's right and up, turned `lean` from level. */
function armTurned(face: Vec3, facing: Vec3, lean: number): { right: Vec3; up: Vec3; face: Vec3 } {
  const { level, levelUp } = armLevel(face, facing);
  const c = Math.cos(lean);
  const sn = Math.sin(lean);
  const right = armNorm([level[0] * c + levelUp[0] * sn, level[1] * c + levelUp[1] * sn, level[2] * c + levelUp[2] * sn], level);
  return { right, up: armNorm(armCross(face, right), levelUp), face };
}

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
