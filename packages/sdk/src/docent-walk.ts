/**
 * How the Docent walks and how far its joints go (docs/plans/docent-figure.md): taken from the agents session's
 * playground (nswp-agents `agents/playground` 1eb288d: `src/walker/walker.ts`, `src/docent/limits.ts`,
 * `src/gaze.ts`), the parts it counts as settled, and trimmed to what a person's figure needs in phase 1. Sitting,
 * reaching, carrying, manners and four legs are left there.
 *
 * The body is moved by someone else (here, where a person's head is, as a room says). This works out what its legs
 * do about it: when each foot lifts, where it comes down, how the knee bends; and how the arms swing against the
 * legs. A foot on the ground is planted in the world, so it stays where it is while the body passes over it. Each
 * limb is solved as two bones. No model, no clips: arithmetic, the same on any machine.
 *
 * Learned, in the playground, from the design of three-procedural-locomotion (Pablo Mesquida, MIT), which was read
 * and not taken in. None of its code is here.
 */
import * as THREE from "three";
import { hypot, hypot3 } from "@nswp/core";

export interface Vec {
  x: number;
  y: number;
  z: number;
}

/** A pair of legs, in metres: read from the model's own bones, never constants (phase 2 draws it to a person's size). */
export interface LegShape {
  thigh: number;
  shin: number;
  /** Half the distance between the hips. */
  hipWidth: number;
  /** How high a foot lifts in a step. */
  lift: number;
}

/** A pair of arms: upper arm and forearm, where the shoulders sit (to either side, and above the hips). */
export interface ArmShape {
  upper: number;
  fore: number;
  shoulderWidth: number;
  shoulderHeight: number;
}

export interface LegPose {
  hip: Vec;
  knee: Vec;
  foot: Vec;
  planted: boolean;
}
export interface ArmPose {
  shoulder: Vec;
  elbow: Vec;
  hand: Vec;
  /** How far it has swung forward from hanging, in radians. */
  swing: number;
}
export interface WalkerPose {
  /** The middle of the hips. */
  pelvis: Vec;
  /** Which way the body faces, in radians: 0 faces +z, turning toward +x is positive. */
  heading: number;
  /** Leaning forward, in radians. */
  lean: number;
  legs: [LegPose, LegPose];
}

/** How far a head turns, tips up and tips down from the body's front, in degrees: past the turn, the body turns. */
export const NECK = { turn: 80, up: 45, down: 60 } as const;

/**
 * How much of a leg's reach the hips stand at, standing still: a person's knees nearly straight (about 11 degrees
 * for the Docent). The playground stood at 0.97, which on the Docent's short legs bent the knees 26 degrees: a
 * crouch, seen from behind as a body pitched forward.
 */
export const WALK_STANDING = 0.995;

/** How far the hips rise and fall in a step, in metres. */
const WALK_BOB = 0.018;

const vAdd = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const vSub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const vMul = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const vLen = (a: Vec) => hypot3(a.x, a.y, a.z);
const vMix = (a: Vec, b: Vec, t: number): Vec => vAdd(a, vMul(vSub(b, a), t));
const walkClamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const walkSmooth = (lo: number, hi: number, v: number) => {
  const t = walkClamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Two bones from a root to an end (hip to foot, shoulder to hand): where the middle joint is. An end further than
 * the limb reaches is brought in to where it can, and `short` says by how much: a hand past reach is drawn at full
 * reach, never with the arm stretched.
 */
export function twoBone(root: Vec, end: Vec, upper: number, lower: number, bendsToward: Vec): { mid: Vec; end: Vec; short: number } {
  const reach = upper + lower - 1e-4;
  const least = Math.abs(upper - lower) + 1e-4;
  let to = vSub(end, root);
  const far = vLen(to);
  let short = 0;
  let d = far;
  if (far > reach) {
    short = far - reach;
    d = reach;
  } else if (far < least) d = least;
  to = far > 1e-6 ? vMul(to, d / far) : { x: 0, y: -d, z: 0 };
  const at = vAdd(root, to);
  // Along the limb to under the middle joint, then out the way it bends.
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const dir = vMul(to, 1 / d);
  const dot = bendsToward.x * dir.x + bendsToward.y * dir.y + bendsToward.z * dir.z;
  let bend = vSub(bendsToward, vMul(dir, dot));
  const bendLen = vLen(bend);
  bend = bendLen > 1e-6 ? vMul(bend, 1 / bendLen) : { x: 0, y: 0, z: 1 };
  return { mid: vAdd(vAdd(root, vMul(dir, along)), vMul(bend, out)), end: at, short };
}

/** How the gait changes with speed, for legs of a given length: shorter legs step faster for the same speed. */
export function gaitAt(speed: number, legLength: number): { frequency: number; duty: number; travel: number } {
  const scale = Math.sqrt(0.92 / legLength);
  /** Cycles a second: each leg steps once a cycle. */
  const frequency = (0.7 + 0.4 * speed) * scale;
  /** The part of a cycle a foot is on the ground: less when running. */
  const duty = walkClamp(0.62 - 0.24 * walkSmooth(1.6, 3, speed * scale * scale), 0.3, 0.75);
  return { frequency, duty, travel: (speed * duty) / frequency };
}

interface Leg {
  /** -1 its right, 1 its left: which side of the body its hip is. */
  side: number;
  /** Where in the cycle it is, as against the clock. */
  offset: number;
  planted: boolean;
  /** Where it is planted, or where it last was. */
  at: Vec;
  /** Where its swing began. */
  from: Vec;
  /** How far through its swing, 0 to 1. */
  swing: number;
}

/** Two legs that walk under a body something else moves, and two arms that swing against them. */
export class Walker {
  readonly shape: LegShape;
  /** Steps taken since the start: for tests. */
  steps = 0;
  private position: Vec;
  private heading: number;
  private velocity: Vec = { x: 0, y: 0, z: 0 };
  private phase = 0;
  private height: number;
  private readonly legs: [Leg, Leg];
  /** How fast the hips swing round as the body turns, in metres a second. */
  private spin = 0;
  private armSwing = [0, 0];
  private armReach = 0;
  private leanNow = 0;
  private last: WalkerPose | null = null;

  constructor(at: { x: number; z: number }, heading: number, shape: LegShape) {
    this.shape = shape;
    this.position = { x: at.x, y: 0, z: at.z };
    this.heading = heading;
    this.height = this.standing;
    const leg = (side: number, offset: number): Leg => {
      const home = this.homeOf(side);
      return { side, offset, planted: true, at: home, from: { ...home }, swing: 0 };
    };
    // Its right leg first, then its left, half a cycle apart.
    this.legs = [leg(-1, 0), leg(1, 0.5)];
  }
  private get reach() {
    return this.shape.thigh + this.shape.shin;
  }
  /** The height of the hips, standing: a little short of straight. */
  get standing() {
    return this.reach * WALK_STANDING;
  }
  private get forward(): Vec {
    return { x: Math.sin(this.heading), y: 0, z: Math.cos(this.heading) };
  }
  /** To the body's left (+x when it faces +z, as the model's axes are). */
  private get left(): Vec {
    return { x: Math.cos(this.heading), y: 0, z: -Math.sin(this.heading) };
  }
  private homeOf(side: number): Vec {
    return vAdd(this.position, vMul(this.left, side * this.shape.hipWidth));
  }
  get speed() {
    return hypot(this.velocity.x, this.velocity.z);
  }
  /** Whether both feet are on the ground under their hips: standing still. */
  get settled(): boolean {
    return this.legs.every((l) => {
      const home = this.homeOf(l.side);
      return l.planted && hypot(l.at.x - home.x, l.at.z - home.z) <= 0.07;
    });
  }

  /** The body is here now, facing this way: where its legs are, `dt` seconds on. */
  follow(at: { x: number; z: number }, heading: number, dt: number): WalkerPose {
    if (dt > 0) {
      const now = { x: (at.x - this.position.x) / dt, y: 0, z: (at.z - this.position.z) / dt };
      // The body may start and stop at once; the legs take a moment to believe it.
      this.velocity = vMix(this.velocity, now, walkClamp(dt / 0.12, 0, 1));
      // Turning on the spot moves the hips too: a body spun round at once can't be stepped after, a brisk walk's at most.
      const turned = Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading));
      const spin = Math.min(1.4, (Math.abs(turned) / dt) * this.shape.hipWidth);
      this.spin += (spin - this.spin) * walkClamp(dt / 0.12, 0, 1);
    }
    this.position = { x: at.x, y: 0, z: at.z };
    this.heading = heading;
    const speed = Math.max(this.speed, this.spin);
    const moving = speed > 0.08;
    const gait = gaitAt(speed, this.reach);
    if (moving) this.phase = (this.phase + gait.frequency * dt) % 1;

    // The hips ride at the height the legs can reach for this length of step, low enough that a foot half a step
    // behind is still reached at the top of the bob.
    const half = gait.travel / 2;
    const reachable = Math.sqrt(Math.max(0.01, this.reach ** 2 - half ** 2));
    const want = moving ? Math.min(this.standing, reachable * 0.95 - WALK_BOB) : this.standing;
    this.height += (want - this.height) * walkClamp(dt / 0.15, 0, 1);

    const swingTime = moving ? (1 - gait.duty) / gait.frequency : 0.28;
    const outOfReach = Math.sqrt(Math.max(0, (this.reach * 0.98) ** 2 - (this.height + WALK_BOB) ** 2)) - 0.05;
    for (const leg of this.legs) {
      const home = this.homeOf(leg.side);
      const other = this.legs.find((l) => l !== leg)!;
      let local = (this.phase + leg.offset) % 1;
      if (moving) {
        // A planted foot left too far behind (the body set off at once, or turned) is lifted now, if the other is
        // down: the clock is moved on to match, so the rhythm carries on from this step.
        if (leg.planted && other.planted && local < gait.duty && hypot(leg.at.x - home.x, leg.at.z - home.z) > Math.min(half + 0.12, outOfReach)) {
          this.phase = (gait.duty - leg.offset + 1) % 1;
          local = gait.duty;
        }
        const onGround = local < gait.duty;
        if (leg.planted && !onGround) this.lift(leg);
        if (!leg.planted) {
          leg.swing = onGround ? 1 : (local - gait.duty) / (1 - gait.duty);
          const left = (1 - leg.swing) * swingTime;
          // Where the hip will be when it lands, and half a step ahead of that.
          const direction = vMul(this.velocity, 1 / Math.max(speed, 1e-6));
          const target = vAdd(vAdd(home, vMul(this.velocity, left)), vMul(direction, half));
          if (onGround) this.plant(leg, target);
          else leg.at = this.arc(leg.from, target, leg.swing);
        }
      } else if (leg.planted) {
        // Standing: a foot away from under its hip is brought home, one at a time.
        if (hypot(leg.at.x - home.x, leg.at.z - home.z) > 0.06 && other.planted) this.lift(leg);
      } else {
        leg.swing = Math.min(1, leg.swing + dt / swingTime);
        if (leg.swing >= 1) this.plant(leg, home);
        else leg.at = this.arc(leg.from, home, leg.swing);
      }
    }

    // The hips: up and down twice a cycle, and over the standing foot.
    const bob = moving ? Math.cos(this.phase * 4 * Math.PI) * WALK_BOB * Math.min(1, speed) : 0;
    const sway = moving ? Math.sin(this.phase * 2 * Math.PI) * 0.02 : 0;
    const pelvis = vAdd({ x: this.position.x, y: this.height + bob, z: this.position.z }, vMul(this.left, sway));
    const legs = this.legs.map((leg) => {
      const hip = vAdd(pelvis, vMul(this.left, leg.side * this.shape.hipWidth));
      const solved = twoBone(hip, leg.at, this.shape.thigh, this.shape.shin, this.forward);
      return { hip, knee: solved.mid, foot: solved.end, planted: leg.planted };
    }) as [LegPose, LegPose];
    this.swingArms(moving, speed, gait.duty, dt);
    this.leanNow += ((moving ? Math.min(0.14, 0.035 * speed) : 0) - this.leanNow) * walkClamp(dt / 0.12, 0, 1);
    this.last = { pelvis, heading: this.heading, lean: this.leanNow, legs };
    return this.last;
  }

  /** Each arm swings against the leg on its own side: forward as that foot is behind, back as it is ahead. */
  private swingArms(moving: boolean, speed: number, duty: number, dt: number) {
    if (dt <= 0) return;
    const reach = Math.max(0, Math.min(0.7, moving ? 0.2 + 0.12 * speed : 0));
    this.armReach += (reach - this.armReach) * walkClamp(dt / 0.25, 0, 1);
    this.legs.forEach((leg, i) => {
      const local = (this.phase + leg.offset) % 1;
      const want = -this.armReach * Math.cos(2 * Math.PI * (local - (duty - 0.5) / 2));
      this.armSwing[i]! += (want - this.armSwing[i]!) * walkClamp(dt / 0.05, 0, 1);
    });
  }

  /**
   * Where the arms are, for the last pose, right then left: hanging from the shoulders and swung forward or back,
   * the elbow bending a little more as the arm comes forward and never backward.
   */
  arms(shape: ArmShape): [ArmPose, ArmPose] | [] {
    const pose = this.last;
    if (!pose) return [];
    const forward = this.forward;
    const way = (a: number): Vec => ({ x: forward.x * Math.sin(a), y: -Math.cos(a), z: forward.z * Math.sin(a) });
    return this.legs.map((leg, i) => {
      const swing = this.armSwing[i]!;
      const shoulder = vAdd(
        vAdd(pose.pelvis, { x: forward.x * Math.sin(pose.lean) * shape.shoulderHeight, y: shape.shoulderHeight * Math.cos(pose.lean), z: forward.z * Math.sin(pose.lean) * shape.shoulderHeight }),
        vMul(this.left, leg.side * shape.shoulderWidth),
      );
      const bend = 0.12 + 0.6 * Math.max(0, swing);
      const elbow = vAdd(shoulder, vMul(way(swing), shape.upper));
      const hand = vAdd(elbow, vMul(way(swing + bend), shape.fore));
      return { shoulder, elbow, hand, swing };
    }) as [ArmPose, ArmPose];
  }

  private lift(leg: Leg) {
    leg.planted = false;
    leg.from = { ...leg.at };
    leg.swing = 0;
  }
  private plant(leg: Leg, at: Vec) {
    leg.planted = true;
    leg.at = { x: at.x, y: 0, z: at.z };
    leg.swing = 0;
    this.steps++;
  }
  /** Through the air from one spot to another: slow off the ground, slow onto it. */
  private arc(from: Vec, to: Vec, t: number): Vec {
    const at = vMix(from, to, t * t * (3 - 2 * t));
    return { x: at.x, y: Math.sin(Math.PI * t) * this.shape.lift, z: at.z };
  }
}

// ------------------------------------------------------------------ the joints' limits

/**
 * The torso in the model's space (+x its left, +y up, +z forward): what no arm passes through. Round across, an
 * ellipse `halfX` wide and `halfZ` deep, from `minY` to `maxY`, measured from the body's own skin.
 */
export interface Torso {
  halfX: number;
  minY: number;
  maxY: number;
  halfZ: number;
  /**
   * The body's own shape, height by height: at each `y`, how wide (`halfX`), how far it stands out in front (`front`)
   * and behind (`back`), straight between one and the next, from the lowest to the highest. Where it is given it is
   * the torso, hips and all, and `minY` to `maxY` with one ellipse are only its outline. (The widest band alone left
   * the hips below it open: a hand held at a figure's side or behind its back sank into them.)
   */
  slices?: readonly TorsoSlice[];
}

export interface TorsoSlice {
  y: number;
  halfX: number;
  front: number;
  back: number;
}

/** The body's half-width, and its depth on `p`'s side (front or back), at `p`'s height; null above or below it. */
export function torsoAt(p: THREE.Vector3, t: Torso): { a: number; b: number } | null {
  const sl = t.slices;
  if (!sl?.length) {
    if (p.y < t.minY || p.y > t.maxY) return null;
    return { a: t.halfX, b: t.halfZ };
  }
  if (p.y < sl[0]!.y || p.y > sl[sl.length - 1]!.y) return null;
  let i = 0;
  while (i < sl.length - 2 && sl[i + 1]!.y < p.y) i++;
  const lo = sl[i]!;
  const hi = sl[Math.min(i + 1, sl.length - 1)]!;
  const k = hi.y > lo.y ? (p.y - lo.y) / (hi.y - lo.y) : 0;
  const mix = (x: number, y: number) => x + (y - x) * k;
  return { a: mix(lo.halfX, hi.halfX), b: p.z >= 0 ? mix(lo.front, hi.front) : mix(lo.back, hi.back) };
}

const LIMB_DEG = Math.PI / 180;
/** The most an elbow or a knee bends, from straight. */
export const MOST_BEND = 150 * LIMB_DEG;

const limbA = new THREE.Vector3();
const limbB = new THREE.Vector3();
const limbC = new THREE.Vector3();

/** Puts `p` at `length` from `from`, the way it was. */
function limbAtLength(from: THREE.Vector3, p: THREE.Vector3, length: number) {
  limbA.subVectors(p, from);
  if (limbA.lengthSq() < 1e-12) limbA.set(0, -1, 0);
  p.copy(from).addScaledVector(limbA.normalize(), length);
}

/** Whether a point is inside the torso, with a gap round it. */
export function insideTorso(p: THREE.Vector3, t: Torso, gap = 0.03): boolean {
  const at = torsoAt(p, t);
  if (!at) return false;
  return (p.x / (at.a + gap)) ** 2 + (p.z / (at.b + gap)) ** 2 < 1;
}

/** A point inside the torso, pushed straight out to its surface; true if it was moved. */
function outOfTorsoAt(p: THREE.Vector3, side: number, t: Torso, gap = 0.03): boolean {
  if (!insideTorso(p, t, gap)) return false;
  const at = torsoAt(p, t)!;
  const a = at.a + gap;
  const b = at.b + gap;
  if (Math.abs(p.x) < 1e-6 && Math.abs(p.z) < 1e-6) p.x = side * 1e-3;
  const k = 1 / Math.sqrt((p.x / a) ** 2 + (p.z / b) ** 2);
  p.x *= k * 1.001;
  p.z *= k * 1.001;
  return true;
}

/** The elbow put back on the circle it can be on for the hand to stay where it is, nearest `toward`. */
function reElbow(shoulder: THREE.Vector3, elbow: THREE.Vector3, hand: THREE.Vector3, upper: number, fore: number, toward: THREE.Vector3): boolean {
  const to = limbA.subVectors(hand, shoulder);
  const d = to.length();
  if (d >= upper + fore - 1e-4 || d <= Math.abs(upper - fore) + 1e-4) return false;
  const dir = to.clone().divideScalar(d);
  const along = (upper * upper - fore * fore + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const bend = toward.clone().sub(shoulder);
  bend.addScaledVector(dir, -bend.dot(dir));
  if (bend.lengthSq() < 1e-9) return false;
  bend.normalize();
  elbow.copy(shoulder).addScaledVector(dir, along).addScaledVector(bend, out);
  return true;
}

/** Keeps the bend at `mid` between straight and the most it bends, on the side `bendsToward` says: the end moves. */
function limbHinge(root: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3, lower: number, bendsToward: THREE.Vector3) {
  const up = limbB.subVectors(mid, root).normalize();
  const down = limbC.subVectors(end, mid);
  if (down.lengthSq() < 1e-12) return;
  down.normalize();
  let bend = Math.acos(THREE.MathUtils.clamp(up.dot(down), -1, 1));
  const across = new THREE.Vector3().subVectors(end, root);
  const fromRoot = new THREE.Vector3().subVectors(mid, root);
  const off = fromRoot.clone().sub(across.clone().multiplyScalar(fromRoot.dot(across) / Math.max(1e-9, across.lengthSq())));
  const wrongWay = off.lengthSq() > 1e-6 && off.dot(bendsToward) < 0;
  if (!wrongWay && bend <= MOST_BEND) return;
  if (bend > MOST_BEND) bend = MOST_BEND;
  const axis = new THREE.Vector3().crossVectors(up, bendsToward);
  if (axis.lengthSq() < 1e-9) axis.set(1, 0, 0);
  axis.normalize();
  end.copy(mid).addScaledVector(up.clone().applyAxisAngle(axis, -bend), lower);
}

/**
 * An arm's elbow and hand, limited, in the model's space: not across the middle, not through the torso, the elbow
 * bent one way and no further than it bends. `side` is 1 for the left arm, -1 for the right.
 */
export function limitArm(side: number, shoulder: THREE.Vector3, elbow: THREE.Vector3, hand: THREE.Vector3, upper: number, fore: number, torso: Torso): void {
  if (elbow.x * side < 0.04) elbow.x = side * 0.04;
  if (hand.x * side < -0.2) hand.x = side * -0.2;
  const pushed = elbow.clone();
  if (outOfTorsoAt(pushed, side, torso)) {
    // Pushed out: the arm solved again toward where it was pushed, the hand left where it was sent; only if that
    // can't be, the hand gives.
    if (!reElbow(shoulder, elbow, hand, upper, fore, pushed) || insideTorso(elbow, torso, 0.02)) elbow.copy(pushed);
  }
  limbAtLength(shoulder, elbow, upper);
  const bendsToward = new THREE.Vector3(side * 0.6, -0.4, -0.7).normalize();
  for (let n = 0; n < 3; n++) {
    if (outOfTorsoAt(hand, side, torso)) {
      const before = elbow.clone();
      if (!reElbow(shoulder, elbow, hand, upper, fore, before) || insideTorso(elbow, torso, 0.02)) elbow.copy(before);
    }
    limbAtLength(elbow, hand, fore);
    limbHinge(shoulder, elbow, hand, fore, bendsToward);
  }
  // No forearm through the body either: an elbow and a hand each just outside it can still have the forearm between
  // them pass through a round belly or a hip. Along the forearm the deepest point inside is found and the elbow turned
  // out, round the line from shoulder to hand, until it clears; the hand stays where it was sent. Only where no elbow
  // can clear it does the hand give, pushed out as far.
  for (let n = 0; n < 6; n++) {
    const push = forearmInside(elbow, hand, side, torso);
    if (!push) break;
    const toward = elbow.clone().addScaledVector(push, 3);
    if (n === 5 || !reElbow(shoulder, elbow, hand, upper, fore, toward)) {
      hand.add(push);
      elbow.add(push);
      limbAtLength(shoulder, elbow, upper);
      limbAtLength(elbow, hand, fore);
    }
  }
  // The elbow's own limits last: turned out, it may not bend past what it bends, nor the wrong way.
  limbHinge(shoulder, elbow, hand, fore, bendsToward);
}

/** The most the forearm between `elbow` and `hand` is inside the torso, as the way out from its deepest point; null if clear. */
function forearmInside(elbow: THREE.Vector3, hand: THREE.Vector3, side: number, torso: Torso): THREE.Vector3 | null {
  let most: THREE.Vector3 | null = null;
  for (const f of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    const p = elbow.clone().lerp(hand, f);
    const q = p.clone();
    if (!outOfTorsoAt(q, side, torso, 0.02)) continue;
    const d = q.sub(p);
    if (!most || d.lengthSq() > most.lengthSq()) most = d;
  }
  return most && most.lengthSq() > 1e-8 ? most.multiplyScalar(1.05) : null;
}

/** A leg's knee and foot, limited: the thigh within a hip's range, the knee bent forward and no further than it bends. */
export function limitLeg(side: number, hip: THREE.Vector3, knee: THREE.Vector3, foot: THREE.Vector3, thigh: number, shin: number): void {
  const d = new THREE.Vector3().subVectors(knee, hip);
  if (d.lengthSq() > 1e-12) {
    d.normalize();
    const forward = Math.atan2(d.z, -d.y);
    const out = Math.atan2(d.x * side, -d.y);
    const f = THREE.MathUtils.clamp(forward, -40 * LIMB_DEG, 125 * LIMB_DEG);
    const o = THREE.MathUtils.clamp(out, -20 * LIMB_DEG, 50 * LIMB_DEG);
    if (f !== forward || o !== out) knee.copy(hip).addScaledVector(new THREE.Vector3(Math.tan(o) * side, -1, Math.tan(f)).normalize(), thigh);
  }
  limbAtLength(hip, knee, thigh);
  limbHinge(hip, knee, foot, shin, new THREE.Vector3(0, 0, 1));
  limbAtLength(knee, foot, shin);
}
