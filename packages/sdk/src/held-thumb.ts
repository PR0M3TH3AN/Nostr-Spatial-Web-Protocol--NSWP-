/**
 * Where the thumb of a held hand is (held-hands.ts): on which control, how far it presses it, and, on the stick, how far
 * the stick is tilted under it. The owner, 2026-12-22: "we should have a touching position and a pressing position. And
 * if the joystick is moving around it should snap the thumb to the moving position + the angle of the joystick".
 *
 * It gives a weight for each of the hand's thumb clips, and how far each button is drawn in, so that the two go
 * together. Nothing of three.js here, and nothing made per frame. Not part of the package's entries.
 */
import type { PadLike } from "./actions.js";

/** From touching a control to pressing it, back again, and from one control to another. */
export const THUMB_MS = { pressed: 40, released: 60, moved: 90 } as const;

/** Tilted this far, a stick has the thumb on it, whatever its touch sensor says; and until it is back within the second. */
export const THUMB_TILT = { on: 0.15, off: 0.1 } as const;

/** The controls a thumb is on. */
export const THUMB_AT = { up: 0, rest: 1, lower: 2, upper: 3, stick: 4 } as const;

/**
 * The clips weighed, in the order of `weights`. All but the last sum to 1. The nine of the stick are its tilts, forward
 * row first and left to right in each, the middle one straight up. The last, the stick pressed in, is laid on top.
 */
export const THUMB_CLIPS = [
  "thumb-up",
  "thumb-rest",
  "thumb-lower",
  "thumb-lower-pressed",
  "thumb-upper",
  "thumb-upper-pressed",
  "thumb-stick-forward-left",
  "thumb-stick-forward",
  "thumb-stick-forward-right",
  "thumb-stick-left",
  "thumb-stick",
  "thumb-stick-right",
  "thumb-stick-back-left",
  "thumb-stick-back",
  "thumb-stick-back-right",
  "thumb-stick-pressed",
] as const;
const THUMB_TILT_FIRST = 6;
const THUMB_STICK_PRESSED = 15;

/** What a hand's file has of the new clips: what it lacks is played by the plain touching clip. */
export interface ThumbHas {
  tilts: boolean;
  stick: boolean;
  lower: boolean;
  upper: boolean;
}

/** The new clips a hand's file has, or null where it has none and is moved as it always was. The tilts count only all together. */
export function thumbHas(names: readonly string[]): ThumbHas | null {
  const all = new Set(names);
  const has: ThumbHas = {
    tilts: THUMB_CLIPS.slice(THUMB_TILT_FIRST, THUMB_STICK_PRESSED).every((n) => all.has(n)),
    stick: all.has("thumb-stick") && all.has("thumb-stick-pressed"),
    lower: all.has("thumb-lower") && all.has("thumb-lower-pressed"),
    upper: all.has("thumb-upper") && all.has("thumb-upper-pressed"),
  };
  return has.tilts || has.stick || has.lower || has.upper ? has : null;
}

const thumbWithin = (v: number) => (v > -1 ? (v < 1 ? v : 1) : v <= -1 ? -1 : 0);

/** Weigh the nine stick clips for a tilt, into `out` from `first`: none below 0, and 1 in all. */
export function weighTilt(x: number, y: number, out: Float64Array, first = 0): void {
  const tx = thumbWithin(x);
  const ty = thumbWithin(y);
  for (let row = 0; row < 3; row++) {
    const down = row === 1 ? 1 - Math.abs(ty) : Math.max(0, row === 0 ? -ty : ty);
    for (let col = 0; col < 3; col++) out[first + row * 3 + col] = down * (col === 1 ? 1 - Math.abs(tx) : Math.max(0, col === 0 ? -tx : tx));
  }
}

export interface HeldThumb {
  /** Read the controls: which one the thumb is on, and how far each button is wanted in. Call before `step`. */
  read(buttons: PadLike["buttons"], x: number, y: number): void;
  /** Go on by `ms`; with `settle`, be there at once. */
  step(ms: number, settle: boolean): void;
  /** The control it is on, of `THUMB_AT`, as last read. */
  readonly at: number;
  /** How far each of the stick, the lower and the upper button is wanted in, as last read. */
  readonly want: Float64Array;
  /** Whether it is still on its way: to be stepped again though nothing on the controller changed. */
  readonly moving: boolean;
  /** Each clip's weight, by `THUMB_CLIPS`. */
  readonly weights: Float64Array;
  /** How far in the stick, the lower and the upper button are to be drawn. */
  readonly depth: Float64Array;
}

export function createHeldThumb(has: ThumbHas): HeldThumb {
  // The three that go in, in the order of `want` and `depth`: the stick, the lower button, the upper.
  const presses = [
    { button: 3, at: THUMB_AT.stick, clip: THUMB_STICK_PRESSED },
    { button: 4, at: THUMB_AT.lower, clip: 3 },
    { button: 5, at: THUMB_AT.upper, clip: 5 },
  ] as const;
  const weights = new Float64Array(THUMB_CLIPS.length);
  const left = new Float64Array(THUMB_CLIPS.length);
  const aim = new Float64Array(THUMB_CLIPS.length);
  const want = new Float64Array(3);
  const pressed = new Float64Array(3);
  const depth = new Float64Array(3);
  // A button that has once given something between 0 and 1 says for itself how far in it is.
  const says = [false, false, false];
  const laid = [has.stick, has.lower, has.upper];
  // The stick's two ways, and how far along the thumb is, 0 to 1, from where it was when it left for the control it is on.
  // Kept in an array: a number changed every frame outside one is a new one every frame.
  const is = new Float64Array([0, 0, 1]);
  let next: number = THUMB_AT.up;
  let at: number = THUMB_AT.up;
  let moving = false;
  const touched = (b: PadLike["buttons"], i: number) => !!b[i] && (!!b[i]!.touched || b[i]!.pressed || b[i]!.value > 0);
  return {
    weights,
    depth,
    want,
    get at() {
      return next;
    },
    get moving() {
      return moving;
    },
    read(b, sx, sy) {
      is[0] = thumbWithin(sx);
      is[1] = thumbWithin(sy);
      for (let k = 0; k < 3; k++) {
        const button = b[presses[k]!.button];
        const v = button?.value ?? 0;
        if (v > 0 && v < 1) says[k] = true;
        want[k] = says[k] ? thumbWithin(v) : button?.pressed || v >= 1 ? 1 : 0;
      }
      // One pressed before one only touched; and a stick that is tilted has the thumb on it.
      const far = Math.max(Math.abs(is[0]!), Math.abs(is[1]!));
      if (b[4]?.pressed) next = THUMB_AT.lower;
      else if (b[5]?.pressed) next = THUMB_AT.upper;
      else if (b[3]?.pressed || far > (next === THUMB_AT.stick ? THUMB_TILT.off : THUMB_TILT.on)) next = THUMB_AT.stick;
      else if (touched(b, 4)) next = THUMB_AT.lower;
      else if (touched(b, 5)) next = THUMB_AT.upper;
      else if (touched(b, 3)) next = THUMB_AT.stick;
      else if (touched(b, 6)) next = THUMB_AT.rest;
      else next = THUMB_AT.up;
    },
    step(ms, settle) {
      if (settle) {
        at = next;
        is[2] = 1;
      } else if (next !== at) {
        // Off from wherever it stands now, on its way or not.
        left.set(weights);
        at = next;
        is[2] = 0;
      }
      let there = is[2]! + ms / THUMB_MS.moved;
      if (there > 1 - 1e-6) there = 1;
      is[2] = there;
      moving = there < 1;
      for (let k = 0; k < 3; k++) {
        const to = want[k]!;
        const from = pressed[k]!;
        const by = ms / (to > from ? THUMB_MS.pressed : THUMB_MS.released);
        // There, too, when only a rounding is left of the way.
        pressed[k] = settle || says[k] || Math.abs(to - from) <= by + 1e-6 ? to : to > from ? from + by : from - by;
        if (pressed[k] !== to) moving = true;
      }
      aim.fill(0);
      if (at === THUMB_AT.lower) {
        aim[3] = has.lower ? pressed[1]! : 0;
        aim[2] = 1 - aim[3]!;
      } else if (at === THUMB_AT.upper) {
        aim[5] = has.upper ? pressed[2]! : 0;
        aim[4] = 1 - aim[5]!;
      } else if (at === THUMB_AT.stick) {
        if (has.tilts) weighTilt(is[0]!, is[1]!, aim, THUMB_TILT_FIRST);
        else aim[THUMB_TILT_FIRST + 4] = 1;
        if (has.stick) aim[THUMB_STICK_PRESSED] = pressed[0]!;
      } else aim[at] = 1;
      if (there >= 1) weights.set(aim);
      else {
        const e = there * there * (3 - 2 * there);
        for (let i = 0; i < weights.length; i++) weights[i] = left[i]! * (1 - e) + aim[i]! * e;
      }
      // A button goes in with the thumb and comes out with it: never ahead of it, and never the other way meanwhile.
      for (let k = 0; k < 3; k++) {
        const p = presses[k]!;
        const by = laid[k] ? weights[p.clip]! : pressed[k]!;
        const was = depth[k]!;
        if (settle || says[k]) depth[k] = pressed[k]!;
        else if (want[k]) depth[k] = Math.max(was, at === p.at ? by : pressed[k]!);
        else depth[k] = Math.min(was, Math.max(by, pressed[k]!));
      }
    },
  };
}
