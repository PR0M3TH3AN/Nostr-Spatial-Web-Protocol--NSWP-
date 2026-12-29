/**
 * An early try of acting for a character: head and hands as a person moved them, kept so that any body with two arms can do it.
 *
 * Kept in the actor's own space: x to their left, y up, z the way they faced, metres, from the floor under their head as the take
 * began. The legs aren't kept: the character's own walk makes them.
 */
import { chrClamp, chrPoint, chrSet, chrTwoBone, type ChrPoint, type ChrPose, type ChrRig } from "../../../packages/sdk/src/characters/index.js";
import type { ChrActor } from "./character-course.js";

export type P3 = [number, number, number];
/** The middle of the palm, which way the fingers go, which way the thumb goes, and how far the fingers are closed (0 to 1). */
export type ActHand = { at: P3; fingers: P3; thumb: P3; grip: number };
/** The right hand first, as in a character's rig. */
export type ActFrame = { head: P3; look: P3; hands: [ActHand | null, ActHand | null] };
/** `held`: which hand held the thing, and from when to when, in seconds. */
export type ActTake = { name: string; hz: number; eye: number; frames: ActFrame[]; held?: { hand: 0 | 1; from: number; to: number } };

export const actHz = 30;
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = (v: P3): P3 => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
const between = (a: ActHand | null, b: ActHand | null, t: number): ActHand | null =>
  a && b ? { at: mix(a.at, b.at, t), fingers: unit(mix(a.fingers, b.fingers, t)), thumb: unit(mix(a.thumb, b.thumb, t)), grip: a.grip + (b.grip - a.grip) * t } : t < 0.5 ? a : b;
export const actSeconds = (t: ActTake) => (t.frames.length - 1) / t.hz;
export function actAt(take: ActTake, seconds: number): ActFrame {
  const k = chrClamp(seconds * take.hz, 0, take.frames.length - 1), i = Math.floor(k), a = take.frames[i]!, b = take.frames[Math.min(i + 1, take.frames.length - 1)]!, t = k - i;
  return { head: mix(a.head, b.head, t), look: unit(mix(a.look, b.look, t)), hands: [between(a.hands[0], b.hands[0], t), between(a.hands[1], b.hands[1], t)] };
}
/** A hand out of the cameras' sight for a moment: the way between the two places where it was seen. */
export function actFilled(frames: ActFrame[], longest = actHz / 2): ActFrame[] {
  const out = frames.map((f) => ({ ...f, hands: [...f.hands] as ActFrame["hands"] }));
  for (const h of [0, 1] as const) for (let i = 1, last = out[0]?.hands[h] ? 0 : -1; i < out.length; i++) {
    if (!out[i]!.hands[h]) continue;
    if (last >= 0 && i - last > 1 && i - last <= longest) for (let j = last + 1; j < i; j++) out[j]!.hands[h] = between(out[last]!.hands[h], out[i]!.hands[h], (j - last) / (i - last));
    last = i;
  }
  return out;
}
const flip = (p: P3): P3 => [-p[0], p[1], p[2]];
/** As in a mirror: their right hand is the left hand of whoever faces them. */
export function actMirrored(f: ActFrame): ActFrame {
  const turned = (h: ActHand | null) => h && { at: flip(h.at), fingers: flip(h.fingers), thumb: flip(h.thumb), grip: h.grip };
  return { head: flip(f.head), look: flip(f.look), hands: [turned(f.hands[1]), turned(f.hands[0])] };
}

/** Parts of a person's height, from the floor to their eyes: to the shoulder, out to it, and from there to the palm. */
const body = { shoulder: 0.874, out: 0.122, arm: 0.405, back: 0.05 };
/** Where the shoulder is that belongs to a hand, by the head alone. */
export const actShoulder = (f: ActFrame, eye: number, hand: 0 | 1): P3 =>
  [f.head[0] - f.look[0] * body.back * eye + (hand ? 1 : -1) * body.out * eye, f.head[1] - (1 - body.shoulder) * eye, f.head[2] - f.look[2] * body.back * eye];

/** The middle of a hand from its wrist as it hangs (`y` down the fingers, `z` to the thumb), and from there to the skin of the palm. */
export type ActPalm = { y: number; z: number; skin: number };
/** What one body has of its own: how far its eyes are above its shoulders, and its hands. In metres. */
export type ActForm = { above: number; hands: [ActPalm, ActPalm] };
export function actForm({ pose: { rig }, figureData: f }: ChrActor): ActForm {
  const palm = (h: 0 | 1): ActPalm => {
    const l = rig.arms[h];
    if (!l || !f) return { y: -0.08, z: 0.01, skin: 0.025 };
    const wrist = rig.bones[l.first + 2]!, sign = f.forward === "-Z" ? -1 : 1, level = f.levels[0], joint = f.joints.findIndex((j) => j.name === wrist.name), all: P3[] = [];
    for (let k = 0; k < level.joint.length; k++) if (level.joint[k] === joint && level.weight[k]! > 200) {
      const i = 3 * (k >> 2);
      all.push([sign * level.position[i]! - wrist.rest.x, level.position[i + 1]! - wrist.rest.y, sign * level.position[i + 2]! - wrist.rest.z]);
    }
    if (!all.length) return { y: -0.08, z: 0.01, skin: 0.025 };
    const mean = (n: 1 | 2) => all.reduce((sum, p) => sum + p[n], 0) / all.length, y = mean(1), z = mean(2);
    // Only what lies in the middle of the palm: a thumb stands further out.
    const near = all.filter((p) => Math.hypot(p[1] - y, p[2] - z) < 0.035);
    return { y, z, skin: Math.max(0, ...near.map((p) => (h ? -1 : 1) * p[0])) };
  };
  // Eyes are halfway up a head, whatever its size.
  const head = rig.bones[2]!.rest.y, top = f?.height ?? head + 0.24;
  return { above: (head + top) / 2 - (rig.bones[rig.arms[0]?.first ?? 2]?.rest.y ?? head), hands: [palm(0), palm(1)] };
}
/**
 * From the shoulder to the wrist for a hand of the actor's, in this body's measures. Out and forward goes by the length of the arm. Up
 * goes by where the head is, so a hand beside the actor's head is beside this one's too, large or small.
 */
export function actReach(form: ActForm, l: ChrRig["arms"][number], f: ActFrame, h: 0 | 1, eye: number, yaw: number, out = chrPoint()): ChrPoint {
  const hand = f.hands[h]!, from = actShoulder(f, eye, h), palm = form.hands[h], arm = (l.upper + l.lower - palm.y) / (body.arm * eye), above = (1 - body.shoulder) * eye, up = hand.at[1] - from[1];
  const high = up <= 0 ? up * arm : Math.min(up, above) * (form.above / above) + Math.max(0, up - above) * arm, c = Math.cos(yaw), s = Math.sin(yaw), x = (hand.at[0] - from[0]) * arm, z = (hand.at[2] - from[2]) * arm;
  // It is the palm that is there: the wrist is as far behind it as this hand is long.
  const [, along, thumb] = actAxes(hand, yaw);
  chrSet(out, c * x + s * z - along.x * palm.y - thumb.x * palm.z, high - along.y * palm.y - thumb.y * palm.z, c * z - s * x - along.z * palm.y - thumb.z * palm.z);
  // A child's arms are short beside its head: rather a little lower than with a straight arm where the actor's was bent.
  const straight = Math.hypot(up, hand.at[0] - from[0], hand.at[2] - from[2]) / (body.arm * eye), most = (l.upper + l.lower) * chrClamp(straight, 0.93, 1), flat = out.x ** 2 + out.z ** 2;
  if (out.y > 0 && flat + out.y ** 2 > most ** 2) out.y = Math.sqrt(Math.max(0, most ** 2 - flat));
  return out;
}

/** How far each hand is the actor's (0 to 1), eased from call to call. */
export class ActArms {
  constructor(private readonly form: ActForm) {}
  readonly weight = [0, 0];
  readonly target = [chrPoint(), chrPoint()];
  /** Metres that the hand stays short of where it should be. */
  readonly short = [0, 0];
  private readonly pole = chrPoint();
  /** After the character's own step: its arms go where the actor's went, measured in its own arms. */
  pose(pose: ChrPose, yaw: number, f: ActFrame | undefined, eye: number, dt: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw), { arms, bones } = pose.rig;
    for (const h of [0, 1] as const) {
      const hand = f?.hands[h], l = arms[h];
      this.short[h] = 0;
      if (!l) continue;
      this.weight[h] = chrClamp(this.weight[h]! + (hand ? dt : -dt) / 0.3, 0, 1);
      const u = pose.joints[l.first]!.at, palm = pose.joints[l.first + 2]!.at, t = this.target[h]!;
      if (hand && f) actReach(this.form, l, f, h, eye, yaw, t);
      if (!this.weight[h]) continue;
      const w = this.weight[h]! ** 2 * (3 - 2 * this.weight[h]!), p = l.pole;
      const goal = chrPoint(palm.x + (u.x + t.x - palm.x) * w, palm.y + (u.y + t.y - palm.y) * w, palm.z + (u.z + t.z - palm.z) * w);
      // Of a raised hand the elbow hangs beside the body, not behind it.
      chrSet(this.pole, c * p.x + s * p.z, p.y, c * p.z - s * p.x);
      chrTwoBone(u, goal, l.upper, l.lower, this.pole, pose.joints[l.first + 1]!.at, palm, bones[l.first + 1]!.limit);
      if (hand) this.short[h] = Math.hypot(goal.x - palm.x, goal.y - palm.y, goal.z - palm.z);
    }
  }
}
/** Three axes for a hand that hangs with its fingers down and its thumb to the front as it rests: where each of them goes. */
export function actAxes(h: ActHand, yaw: number): [ChrPoint, ChrPoint, ChrPoint] {
  const c = Math.cos(yaw), s = Math.sin(yaw), turn = (v: P3) => chrPoint(c * v[0] + s * v[2], v[1], c * v[2] - s * v[0]);
  const f = turn(unit(h.fingers)), t = turn(h.thumb), dot = f.x * t.x + f.y * t.y + f.z * t.z, y = chrPoint(-f.x, -f.y, -f.z);
  const z = chrPoint(t.x - f.x * dot, t.y - f.y * dot, t.z - f.z * dot), n = Math.hypot(z.x, z.y, z.z) || 1;
  chrSet(z, z.x / n, z.y / n, z.z / n);
  return [chrPoint(y.y * z.z - y.z * z.y, y.z * z.x - y.x * z.z, y.x * z.y - y.y * z.x), y, z];
}
