/**
 * How the visitor's own hands go along with what they hold as it moves: as numbers, with nothing drawn. The item's own
 * clips move its parts; this reads where they are and never sets them. A hand's palm stays on the item to the frame.
 * What is soft is behind it: the hand gives a little round its palm, the elbow follows the wrist a moment later, and the
 * sleeve slides on the arm.
 */
import * as THREE from "three";

/** What a hold calls the item's moving parts: the names its file gives them. */
export interface PartNames {
  body: string;
  trigger: string;
  magazine: string;
  handle: string;
  /** How far the trigger turns when it is drawn (radians). */
  drawn: number;
}

/** Where an item's parts have gone from their rest, in the item's own space: what lies on one goes along. */
export interface Parts {
  read(): void;
  readonly body: THREE.Matrix4;
  readonly magazine: THREE.Matrix4;
  readonly handle: THREE.Matrix4;
  /** Whether there is a magazine to be seen. */
  readonly loaded: boolean;
  /** How far the trigger is drawn, 0 to 1. */
  readonly drawn: number;
}

/** An item's parts, by name. Their rest is how they stand now: ask as the item is first held, before a clip plays. */
export function partsOf(model: THREE.Object3D, names: PartNames): Parts {
  const find = (name: string) => {
    const node = model.getObjectByName(name) ?? null;
    const now = new THREE.Matrix4();
    const place = (): THREE.Matrix4 => {
      now.identity();
      for (let o: THREE.Object3D | null = node; o && o !== model; o = o.parent) {
        if (o.matrixAutoUpdate) o.updateMatrix();
        now.premultiply(o.matrix);
      }
      return now;
    };
    return { node, back: place().clone().invert(), moved: new THREE.Matrix4(), place };
  };
  const body = find(names.body);
  const magazine = find(names.magazine);
  const handle = find(names.handle);
  const trigger = model.getObjectByName(names.trigger);
  const still = trigger?.quaternion.clone();
  let loaded = true;
  let drawn = 0;
  return {
    read() {
      for (const p of [body, handle]) p.moved.multiplyMatrices(p.place(), p.back);
      loaded = !magazine.node || magazine.node.scale.x > 0.5;
      // Shrunk to nothing it says nothing of where it is: it stays where it was last seen.
      if (loaded) magazine.moved.multiplyMatrices(magazine.place(), magazine.back);
      drawn = trigger && still ? Math.min(1, trigger.quaternion.angleTo(still) / names.drawn) : 0;
    },
    body: body.moved,
    magazine: magazine.moved,
    handle: handle.moved,
    get loaded() {
      return loaded;
    },
    get drawn() {
      return drawn;
    },
  };
}

/** Something that follows a point as if on a spring: how far behind it is, which comes back to nothing. */
export interface Follower {
  readonly behind: THREE.Vector3;
  /** The point went on by `step` in these `dt` seconds. */
  follow(step: THREE.Vector3, dt: number): THREE.Vector3;
  rest(): void;
}

/**
 * `hz`: how quickly it comes back; `damp`: under 1 it goes a little past. Worked out in one go for any `dt`, so a slow
 * page sees the same movement as a quick one, only at fewer moments, and it can't run away.
 */
export function follower(hz: number, damp: number): Follower {
  const w = hz * Math.PI * 2;
  const wd = w * Math.sqrt(1 - damp * damp);
  const behind = new THREE.Vector3();
  const speed = new THREE.Vector3();
  return {
    behind,
    follow(step, dt) {
      if (!(dt > 0)) return behind.sub(step);
      // The point goes evenly through the step: felt halfway through it.
      const swing = (t: number): void => {
        const e = Math.exp(-damp * w * t);
        const c = Math.cos(wd * t);
        const s = Math.sin(wd * t) / wd;
        for (const k of ["x", "y", "z"] as const) {
          const b = behind[k];
          const v = speed[k];
          behind[k] = e * (b * (c + damp * w * s) + v * s);
          speed[k] = e * (v * (c - damp * w * s) - b * w * w * s);
        }
      };
      swing(dt / 2);
      behind.sub(step);
      swing(dt / 2);
      return behind;
    },
    rest() {
      behind.set(0, 0, 0);
      speed.set(0, 0, 0);
    },
  };
}

/** No further than `most`, and coming to it softly. */
export const within = (v: THREE.Vector3, most: number): THREE.Vector3 => {
  const long = v.length();
  return long < 1e-9 ? v : v.multiplyScalar((most * Math.tanh(long / most)) / long);
};

export const FEEL = {
  /** The hand round its palm: how quickly, how much it goes past, how far the wrist trails (m), and how much of the way it feels. */
  hand: { hz: 6.5, damp: 0.5, most: 0.0016, share: 0.35 },
  /** The elbow behind the wrist. `arm`: how long the arm is that swings (m); `most`: how far it trails (m). */
  elbow: { hz: 2.6, damp: 0.42, arm: 0.26, most: 0.045 },
  /** The sleeve along the arm: a share of what the elbow trails, no further forward or back than this (m). */
  cloth: { share: 0.45, forward: 0.005, back: 0.002 },
  /** The first finger: to the trigger in `go` seconds, on it for `stay` after it was last drawn, and back in `leave`. */
  finger: { go: 0.03, stay: 0.45, leave: 0.28 },
  /** A finger on a switch: it clicks as it is pressed, and comes off after: off by `off`, back by `back` (s), so far straighter. */
  tap: { off: 0.09, back: 0.26, by: 0.35 },
  /** A step longer than this in one frame isn't a movement: it was put elsewhere (m). */
  jump: 0.2,
} as const;

/** The first finger's way: along the item (0) to the trigger (1). A drawn trigger is always under it. */
export function fingerOf(): { tend(drawn: number, wants: number, dt: number): number; readonly k: number } {
  let since = 1e9;
  let gone = 0;
  let k = 0;
  return {
    tend(drawn, wants, dt) {
      since = drawn > 0.01 ? 0 : since + dt;
      const to = since < FEEL.finger.stay ? 1 : wants;
      gone += Math.sign(to - gone) * Math.min(Math.abs(to - gone), dt / (to > gone ? FEEL.finger.go : FEEL.finger.leave));
      gone = Math.max(gone, drawn);
      k = gone * gone * (3 - 2 * gone);
      if (drawn > 0) k = Math.max(k, drawn);
      return k;
    },
    get k() {
      return k;
    },
  };
}

/** How far a finger is off a switch, so long after it pressed it. */
export const tapped = (since: number): number => {
  const { off, back, by } = FEEL.tap;
  return since >= back ? 0 : by * (since < off ? eased(since / off) : 1 - eased((since - off) / (back - off)));
};

/** One arm: the palm on the item, and what follows it. All in the space the eye is in, but for `give`. */
export interface Arm {
  /**
   * The hand's own give, as a turn round its palm: laid between the item's movement and the hand's place on it.
   * `palm`, `wrist`: where both lie on the item at rest; `moved`: how the part they lie on has gone from its rest;
   * `share`: how much of it is felt, less as the hand comes off.
   */
  give(palm: THREE.Vector3, wrist: THREE.Vector3, moved: THREE.Matrix4, dt: number, share?: number): THREE.Matrix4;
  /** How far the elbow is behind, for a wrist that is now here. */
  trail(wrist: THREE.Vector3, dt: number): THREE.Vector3;
  rest(): void;
}
export function armThatFollows(): Arm {
  const hand = follower(FEEL.hand.hz, FEEL.hand.damp);
  const elbow = follower(FEEL.elbow.hz, FEEL.elbow.damp);
  const palmWas = new THREE.Vector3();
  const wristWas = new THREE.Vector3();
  let felt = false;
  let seen = false;
  const [now, step, lag, arm] = Array.from({ length: 4 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const turn = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  return {
    give(palm, wrist, moved, dt, share = 1) {
      now.copy(palm).applyMatrix4(moved);
      step.subVectors(now, palmWas);
      palmWas.copy(now);
      if (!felt || step.length() > FEEL.jump) hand.rest();
      else hand.follow(step, dt);
      felt = true;
      within(lag.copy(hand.behind).multiplyScalar(FEEL.hand.share), FEEL.hand.most);
      // Turned round the palm, so that the wrist trails and the palm stays.
      arm.subVectors(wrist, palm);
      const long = arm.lengthSq();
      arm.cross(lag).divideScalar(long);
      const angle = arm.length();
      if (angle * share < 1e-7) return turn.identity();
      turn.makeRotationAxis(arm.divideScalar(angle), angle * share);
      return turn.premultiply(back.makeTranslation(palm.x, palm.y, palm.z)).multiply(back.makeTranslation(-palm.x, -palm.y, -palm.z));
    },
    trail(wrist, dt) {
      step.subVectors(wrist, wristWas);
      wristWas.copy(wrist);
      if (!seen || step.length() > FEEL.jump) elbow.rest();
      else elbow.follow(step, dt);
      seen = true;
      return within(lag.copy(elbow.behind), FEEL.elbow.most);
    },
    rest() {
      felt = seen = false;
      hand.rest();
      elbow.rest();
    },
  };
}

/** Where the other hand can be: under the fore-end, round the magazine, on the handle; or where
 * one was as it is let go or taken: the old magazine, the new one, the handle drawn back. */
export type Place = "fore" | "magazine" | "handle" | "taken" | "fresh" | "pulled";
/** One way of the other hand in a reload, by the clip's own time (seconds). Between two it stays where it came to. */
export interface Leg {
  from: Place;
  to: Place;
  leaves: number;
  arrives: number;
  /** Which way it goes off one and comes to the other (m, in the item's space): round the metal, not through it. */
  off: readonly [number, number, number];
  onto: readonly [number, number, number];
  /** How far its fingers open on the way: 0 to 1. */
  open: number;
  /** How far the thumb opens with them (0.6 where nothing is said); under nothing, it folds in (`loosened`). */
  thumb?: number;
}
export interface Way {
  from: Place;
  to: Place;
  /** How far along it is, 0 to 1. */
  k: number;
  leg: Leg | null;
}

/** Where the other hand is on its way, so far into the reload; under the fore-end where there is none. */
export function wayOf(legs: readonly Leg[], t: number | null): Way {
  let at: Place = "fore";
  if (t !== null)
    for (const leg of legs) {
      if (t < leg.leaves) break;
      if (t < leg.arrives) return { from: leg.from, to: leg.to, k: (t - leg.leaves) / (leg.arrives - leg.leaves), leg };
      // Handed a new magazine, it goes along with it from there.
      at = leg.to === "fresh" ? "magazine" : leg.to;
    }
  return { from: at, to: at, k: 0, leg: null };
}

/** Off gently and onto gently. */
export const eased = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);
/** How open the fingers are along a way: open before the hand is off, closed as it is on. */
export const opened = (k: number): number => {
  const up = Math.min(1, k / 0.45);
  const down = Math.min(1, (1 - k) / 0.35);
  return Math.min(up * up * (3 - 2 * up), down * down * (3 - 2 * down));
};

const [p0, p1, p2, p3, one] = /* @__PURE__ */ Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const [q0, q3] = /* @__PURE__ */ Array.from({ length: 2 }, () => new THREE.Quaternion()) as [THREE.Quaternion, THREE.Quaternion];
/** A hand between two places, along a bow that leaves the one by `off` and comes to the other from `onto`. */
export function along(a: THREE.Matrix4, b: THREE.Matrix4, off: readonly number[], onto: readonly number[], k: number, out: THREE.Matrix4): THREE.Matrix4 {
  a.decompose(p0, q0, one);
  b.decompose(p3, q3, one);
  p1.set(off[0]!, off[1]!, off[2]!).add(p0);
  p2.set(onto[0]!, onto[1]!, onto[2]!).add(p3);
  const s = eased(k);
  const r = 1 - s;
  p0.multiplyScalar(r * r * r).addScaledVector(p1, 3 * r * r * s).addScaledVector(p2, 3 * r * s * s).addScaledVector(p3, s * s * s);
  return out.compose(p0, q0.slerp(q3, s), one.set(1, 1, 1));
}
