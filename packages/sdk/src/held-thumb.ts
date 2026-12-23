/**
 * Where the thumb of a held hand is (held-hands.ts): on which control, how far it presses it, and, on the stick, how far
 * the stick is tilted under it. The owner, 2026-12-22: "we should have a touching position and a pressing position. And
 * if the joystick is moving around it should snap the thumb to the moving position + the angle of the joystick".
 *
 * It works out the thumb's bones themselves, from the poses in the hand's file, and how far each button is drawn in, so
 * that the two go together. A pose is `THUMB_BONES` bones of seven numbers: where it is, and how it is turned. Nothing of
 * three.js here, and nothing made per frame. Not part of the package's entries.
 */
import type { PadLike } from "./actions.js";

/** From touching a control to pressing it, back again, and from one control to another. */
export const THUMB_MS = { pressed: 40, released: 60, moved: 90 } as const;

/** Tilted this far, a stick has the thumb on it, whatever its touch sensor says; and until it is back within the second. */
export const THUMB_TILT = { on: 0.15, off: 0.1 } as const;

/** The controls a thumb is on, by the clip of it touching each: `thumb-up` and so on. */
export const THUMB_ON = ["up", "rest", "lower", "upper", "stick"] as const;
const THUMB_LOWER = 2;
const THUMB_UPPER = 3;
const THUMB_STICK = 4;

/** The thumb's bones, each on its own in the hand, and the numbers of one pose of them all. */
export const THUMB_BONES = 4;
export const THUMB_POSE = 28;
/** The stick's poses are a square of so many a side, from left to right and from forward to back, evenly apart. */
export const THUMB_RIDE_SIDE = 5;

/** The thumb's poses, as a hand's file has them. */
export interface ThumbPoses {
  /** Touching each control, in the order of `THUMB_ON`. */
  touching: readonly ArrayLike<number>[];
  /** On the stick at each of its 25 tilts, one after another; null has it stay as it is on the stick upright. */
  ride: ArrayLike<number> | null;
  /** The stick, the lower button and the upper pressed in; null has the thumb only touch it. */
  pressed: readonly (ArrayLike<number> | null)[];
}

export interface HeldThumb {
  /** Read the controls: which one the thumb is on, and how far each button is wanted in. Call before `step`. */
  read(buttons: PadLike["buttons"], x: number, y: number): void;
  /** Go on by `ms`; with `settle`, be there at once. */
  step(ms: number, settle: boolean): void;
  /** The control it is on, of `THUMB_ON`, as last read. */
  readonly at: number;
  /** How far along it is to that control, 0 to 1. */
  readonly there: number;
  /** How far each of the stick, the lower and the upper button is wanted in, as last read. */
  readonly want: Float64Array;
  /** How far it presses each of them now, wherever the thumb is. */
  readonly pressed: Float64Array;
  /** Whether it is still on its way: to be stepped again though nothing on the controller changed. */
  readonly moving: boolean;
  /** The thumb's bones now. */
  readonly pose: Float32Array;
  /** How far in the stick, the lower and the upper button are to be drawn. */
  readonly depth: Float64Array;
}

const thumbWithin = (v: number) => (v > -1 ? (v < 1 ? v : 1) : v <= -1 ? -1 : 0);

/** Turn the four numbers at `i` to length one. */
const thumbEven = (p: Float64Array, i: number) => {
  const by = 1 / (Math.sqrt(p[i]! * p[i]! + p[i + 1]! * p[i + 1]! + p[i + 2]! * p[i + 2]! + p[i + 3]! * p[i + 3]!) || 1);
  for (let k = i; k < i + 4; k++) p[k] = p[k]! * by;
};

/**
 * The thumb on the stick at a tilt, into `out`: the four poses round it, each by how near it is. Where a bone is goes in a
 * straight line between them, and how it is turned by the short way.
 */
export function rideThumb(ride: Float64Array, x: number, y: number, out: Float64Array): void {
  const across = ((thumbWithin(x) + 1) / 2) * (THUMB_RIDE_SIDE - 1);
  const down = ((thumbWithin(y) + 1) / 2) * (THUMB_RIDE_SIDE - 1);
  const column = Math.min(THUMB_RIDE_SIDE - 2, Math.floor(across));
  const row = Math.min(THUMB_RIDE_SIDE - 2, Math.floor(down));
  const fx = across - column;
  const fy = down - row;
  out.fill(0);
  const near = (row * THUMB_RIDE_SIDE + column) * THUMB_POSE;
  for (let corner = 0; corner < 4; corner++) {
    const right = corner & 1;
    const back = corner >> 1;
    const by = (right ? fx : 1 - fx) * (back ? fy : 1 - fy);
    if (by === 0) continue;
    const key = near + (back * THUMB_RIDE_SIDE + right) * THUMB_POSE;
    for (let bone = 0; bone < THUMB_POSE; bone += 7) {
      for (let k = bone; k < bone + 3; k++) out[k] = out[k]! + ride[key + k]! * by;
      let same = 0;
      for (let k = bone + 3; k < bone + 7; k++) same += ride[key + k]! * ride[near + k]!;
      const way = same < 0 ? -by : by;
      for (let k = bone + 3; k < bone + 7; k++) out[k] = out[k]! + ride[key + k]! * way;
    }
  }
  for (let bone = 0; bone < THUMB_POSE; bone += 7) thumbEven(out, bone + 3);
}

/** What pressing adds to touching, bone by bone: how far each goes, and how it turns (in the hand's own space). */
function pressAdds(touching: ArrayLike<number>, pressed: ArrayLike<number>): Float64Array {
  const add = new Float64Array(THUMB_POSE);
  for (let bone = 0; bone < THUMB_POSE; bone += 7) {
    for (let k = bone; k < bone + 3; k++) add[k] = pressed[k]! - touching[k]!;
    // pressed, after touching undone
    const [ax, ay, az, aw] = [pressed[bone + 3]!, pressed[bone + 4]!, pressed[bone + 5]!, pressed[bone + 6]!];
    const [bx, by, bz, bw] = [-touching[bone + 3]!, -touching[bone + 4]!, -touching[bone + 5]!, touching[bone + 6]!];
    const turn = [ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz];
    for (let k = 0; k < 4; k++) add[bone + 3 + k] = turn[3]! < 0 ? -turn[k]! : turn[k]!;
    thumbEven(add, bone + 3);
  }
  return add;
}

/** Lay `by` of a press on top of a pose. */
function pressOn(pose: Float64Array, add: Float64Array, by: number): void {
  if (by === 0) return;
  for (let bone = 0; bone < THUMB_POSE; bone += 7) {
    for (let k = bone; k < bone + 3; k++) pose[k] = pose[k]! + add[k]! * by;
    const i = bone + 3;
    const ax = add[i]! * by;
    const ay = add[i + 1]! * by;
    const az = add[i + 2]! * by;
    const aw = 1 - by + add[i + 3]! * by;
    const bx = pose[i]!;
    const by_ = pose[i + 1]!;
    const bz = pose[i + 2]!;
    const bw = pose[i + 3]!;
    pose[i] = ax * bw + aw * bx + ay * bz - az * by_;
    pose[i + 1] = ay * bw + aw * by_ + az * bx - ax * bz;
    pose[i + 2] = az * bw + aw * bz + ax * by_ - ay * bx;
    pose[i + 3] = aw * bw - ax * bx - ay * by_ - az * bz;
    thumbEven(pose, i);
  }
}

export function createHeldThumb(poses: ThumbPoses): HeldThumb {
  // The three that go in, in the order of `want`, `pressed` and `depth`: the stick, the lower button, the upper.
  const presses = [
    { button: 3, on: THUMB_STICK },
    { button: 4, on: THUMB_LOWER },
    { button: 5, on: THUMB_UPPER },
  ] as const;
  const adds = presses.map((p, k) => (poses.pressed[k] ? pressAdds(poses.touching[p.on]!, poses.pressed[k]!) : null));
  // All of one kind of array, so that the numbers read in a frame are never made anew on their way.
  const touching = poses.touching.map((p) => Float64Array.from(p));
  const ride = poses.ride ? Float64Array.from(poses.ride) : null;
  const pose = new Float32Array(THUMB_POSE);
  const now = new Float64Array(THUMB_POSE);
  const left = new Float64Array(THUMB_POSE);
  const aim = new Float64Array(THUMB_POSE);
  const want = new Float64Array(3);
  const pressed = new Float64Array(3);
  const depth = new Float64Array(3);
  // How far in each button was drawn as the thumb last set off: it comes out with the thumb as that leaves.
  const was = new Float64Array(3);
  // A button that has once given something between 0 and 1 says for itself how far in it is.
  const says = [false, false, false];
  // The stick's two ways, and how far along the thumb is, 0 to 1, from where it was when it left for the control it is on.
  // Kept in an array: a number changed every frame outside one is a new one every frame.
  const is = new Float64Array([0, 0, 1]);
  let next = 0;
  let at = 0;
  let moving = false;
  const touched = (b: PadLike["buttons"], i: number) => !!b[i] && (!!b[i]!.touched || b[i]!.pressed || b[i]!.value > 0);
  return {
    pose,
    depth,
    want,
    pressed,
    get at() {
      return next;
    },
    get there() {
      return is[2]!;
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
      if (b[4]?.pressed) next = THUMB_LOWER;
      else if (b[5]?.pressed) next = THUMB_UPPER;
      else if (b[3]?.pressed || far > (next === THUMB_STICK ? THUMB_TILT.off : THUMB_TILT.on)) next = THUMB_STICK;
      else if (touched(b, 4)) next = THUMB_LOWER;
      else if (touched(b, 5)) next = THUMB_UPPER;
      else if (touched(b, 3)) next = THUMB_STICK;
      else if (touched(b, 6)) next = 1;
      else next = 0;
    },
    step(ms, settle) {
      if (settle) {
        at = next;
        is[2] = 1;
      } else if (next !== at) {
        // Off from wherever it stands now, on its way or not.
        left.set(now);
        was.set(depth);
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
      if (at === THUMB_STICK && ride) rideThumb(ride, is[0]!, is[1]!, aim);
      else aim.set(touching[at]!);
      for (let k = 0; k < 3; k++) if (presses[k]!.on === at && adds[k]) pressOn(aim, adds[k]!, pressed[k]!);
      const e = there * there * (3 - 2 * there);
      if (there >= 1) now.set(aim);
      else
        for (let bone = 0; bone < THUMB_POSE; bone += 7) {
          for (let k = bone; k < bone + 3; k++) now[k] = left[k]! * (1 - e) + aim[k]! * e;
          let same = 0;
          for (let k = bone + 3; k < bone + 7; k++) same += left[k]! * aim[k]!;
          const way = same < 0 ? -e : e;
          for (let k = bone + 3; k < bone + 7; k++) now[k] = left[k]! * (1 - e) + aim[k]! * way;
          thumbEven(now, bone + 3);
        }
      pose.set(now);
      // A button goes in with the thumb and comes out with it: never ahead of it, and never the other way meanwhile.
      for (let k = 0; k < 3; k++) {
        const drawn = depth[k]!;
        const with_ = was[k]! * (1 - e) + (presses[k]!.on === at ? pressed[k]! * e : 0);
        if (settle || says[k]) depth[k] = pressed[k]!;
        else if (want[k]) depth[k] = Math.max(drawn, presses[k]!.on === at ? with_ : pressed[k]!);
        else depth[k] = Math.min(drawn, Math.max(with_, pressed[k]!));
      }
    },
  };
}
