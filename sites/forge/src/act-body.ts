// A character that does what an actor did: its arms, its hands and what lies in them.
import * as T from "three";
import type { ChrActor } from "./character-course.js";
import type { ChrBatch } from "./character-draw.js";
import { ActArms, actAxes, actForm, actReach, type ActFrame, type ActHand } from "./act-take.js";

type Binding = ChrBatch["bindings"][number];
const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(), at = new T.Vector3(), one = new T.Vector3(1, 1, 1), basis = new T.Matrix4(), old = new T.Matrix4(), to = new T.Quaternion(), q = new T.Quaternion();
/** How a hand is turned that does this. */
export function actTurn(h: ActHand, yaw: number, out: T.Quaternion) {
  const [a, b, c] = actAxes(h, yaw);
  return out.setFromRotationMatrix(basis.makeBasis(x.set(a.x, a.y, a.z), y.set(b.x, b.y, b.z), z.set(c.x, c.y, c.z)));
}
/** A flat thing of this thickness, flat in the palm: `off` from the middle of the hand to the skin of the palm. The hand's x goes from the back of a right hand to its palm. */
export function actInPalm(thing: T.Object3D, palm: T.Vector3, turn: T.Quaternion, hand: 0 | 1, off: number, thick: number) {
  const side = hand ? -1 : 1;
  x.set(side, 0, 0).applyQuaternion(turn);
  thing.position.copy(palm).addScaledVector(x, off + thick / 2);
  // Its width lies across the hand, its depth along the fingers.
  z.set(0, 1, 0).applyQuaternion(turn);
  thing.quaternion.setFromRotationMatrix(basis.makeBasis(y.crossVectors(x, z), x, z));
}

export class ActBody {
  readonly arms: ActArms;
  readonly form;
  constructor(readonly actor: ChrActor, private readonly binding: Binding) {
    this.form = actForm(actor);
    this.arms = new ActArms(this.form);
  }
  private wrist(h: 0 | 1) { return this.actor.pose.rig.arms[h]!.first + 2; }
  /** After the character's own step. */
  pose(f: ActFrame | undefined, eye: number, dt: number, tier = 0) {
    const { pose, root } = this.actor, { bones, arms } = pose.rig, { matrices } = this.binding;
    this.arms.pose(pose, root.yaw, f, eye, dt);
    this.binding.solve(tier);
    for (const h of [0, 1] as const) {
      const hand = f?.hands[h];
      if (!arms[h] || !hand) continue;
      const wrist = this.wrist(h), now = matrices[wrist]!;
      old.copy(now).invert();
      now.decompose(at, q, one);
      now.compose(at, q.slerp(actTurn(hand, root.yaw, to), this.arms.weight[h]!), one.set(1, 1, 1));
      old.premultiply(now);
      const under = (k: number) => { while ((k = bones[k]!.parent) >= 0) if (k === wrist) return true; return false; };
      matrices.forEach((m, k) => { if (under(k)) m.premultiply(old); });
    }
  }
  /** Into the hand as it is drawn now. */
  hold(thing: T.Object3D, h: 0 | 1, thick: number) {
    this.binding.matrices[this.wrist(h)]!.decompose(at, q, one);
    one.set(1, 1, 1);
    const p = this.form.hands[h];
    actInPalm(thing, at.add(x.set(0, p.y, p.z).applyQuaternion(q)), q, h, p.skin, thick);
  }
  /** Where the hand will be that does this, wherever it is now. */
  await(thing: T.Object3D, f: ActFrame, h: 0 | 1, eye: number, thick: number) {
    const { pose, root } = this.actor, l = pose.rig.arms[h]!, hand = f.hands[h];
    if (!hand) return;
    const u = pose.joints[l.first]!.at, t = actReach(this.form, l, f, h, eye, root.yaw), p = this.form.hands[h];
    actTurn(hand, root.yaw, q);
    actInPalm(thing, at.set(u.x + t.x, u.y + t.y, u.z + t.z).add(x.set(0, p.y, p.z).applyQuaternion(q)), q, h, p.skin, thick);
  }
}
