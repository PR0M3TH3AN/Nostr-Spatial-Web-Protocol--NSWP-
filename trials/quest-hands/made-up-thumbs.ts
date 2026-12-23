// Made-up clips of the thumb pressing its controls and riding the stick, for trials/quest-hands.mjs and
// packages/sdk/test/held-thumb.test.ts, while the owner's own poses aren't in the hand files (held-thumb.ts). Each is
// the file's own touching clip with the thumb's three joints turned until its pad has gone just as far as the control
// under it has: the stick at each of 25 tilts, a button in as far as it goes. So they
// say how well the thumb stays on a control between the poses, and nothing of how a hand should look.
import * as THREE from "three";

type File = { scene: THREE.Object3D; animations: THREE.AnimationClip[] };
const TIP = "thumb-tip";
const JOINTS = ["thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal"];
/** The part of the controller under the thumb on each control. */
export const UNDER: Record<"stick" | "lower" | "upper", readonly string[]> = { stick: ["thumbstick"], lower: ["a_button", "x_button"], upper: ["b_button", "y_button"] };
/** Where the thumb's pad meets the control under it, as both now stand: a point of the control's, and of the thumb's last bone. */
export interface Pad {
  control: THREE.Object3D;
  onControl: THREE.Vector3;
  bone: THREE.Object3D;
  onBone: THREE.Vector3;
}
export function padOn(controller: THREE.Object3D, hand: THREE.Object3D, on: "stick" | "lower" | "upper"): Pad {
  controller.updateMatrixWorld(true);
  hand.updateMatrixWorld(true);
  const control = UNDER[on].map((n) => controller.getObjectByName(n)).find((o) => o)!;
  const bone = hand.getObjectByName(JOINTS[2]!)!;
  const middle = new THREE.Box3().setFromObject(control, true).getCenter(new THREE.Vector3());
  const inside = new THREE.Line3(bone.getWorldPosition(new THREE.Vector3()), hand.getObjectByName(TIP)!.getWorldPosition(new THREE.Vector3())).closestPointToPoint(middle, true, new THREE.Vector3());
  // From inside the thumb towards the control, about half a thumb's thickness.
  const pad = inside.clone().add(middle.sub(inside).clampLength(0, 0.01));
  return { control, onControl: control.worldToLocal(pad.clone()), bone, onBone: bone.worldToLocal(pad.clone()) };
}
/** How far the pad is from where it met the control, in mm. */
export function padOff(p: Pad): number {
  return p.control.localToWorld(p.onControl.clone()).distanceTo(p.bone.localToWorld(p.onBone.clone())) * 1000;
}
/** The stick's 25 tilts, in the order of the ride's keys: left to right, and forward to back. */
export const RIDE: readonly (readonly [number, number])[] = Array.from({ length: 25 }, (_, k) => [-1 + 0.5 * (k % 5), -1 + 0.5 * Math.floor(k / 5)] as const);

/** The four clips for one hand: the three pressed ones and `thumb-stick-ride`. Both files are left as they were found. */
export function madeUpThumbs(ctl: File, hand: File): THREE.AnimationClip[] {
  const stood: [THREE.Object3D, THREE.Vector3, THREE.Quaternion][] = [];
  for (const scene of [ctl.scene, hand.scene]) scene.traverse((o) => stood.push([o, o.position.clone(), o.quaternion.clone()]));
  const node = (scene: THREE.Object3D, names: readonly string[]) => names.map((n) => scene.getObjectByName(n)).find((o) => o)!;
  const named = (n: string) => hand.animations.find((c) => c.name === n)!;
  const put = (clip: THREE.AnimationClip) => {
    for (const t of clip.tracks) {
      const at = t.name.lastIndexOf(".");
      const o = hand.scene.getObjectByName(t.name.slice(0, at)) as unknown as Record<string, { fromArray(a: ArrayLike<number>): void }> | undefined;
      o?.[t.name.slice(at + 1)]?.fromArray(t.values);
    }
  };
  const part = (n: string, t: number) => {
    const [value, min, max] = ["value", "min", "max"].map((e) => ctl.scene.getObjectByName(`${n}_pressed_${e}`));
    if (!value || !min || !max) return;
    value.position.lerpVectors(min.position, max.position, t);
    value.quaternion.slerpQuaternions(min.quaternion, max.quaternion, t);
  };
  const tip = node(hand.scene, [TIP]);
  const joints = JOINTS.map((n) => node(hand.scene, [n]));
  // The file's bones stand side by side in the hand, none in another: a joint turned takes those past it along itself.
  const thumb = [...joints, tip];
  if (thumb.some((o) => o.parent !== tip.parent)) throw new Error("made-up-thumbs: the thumb's bones aren't side by side in this file");
  const update = () => {
    ctl.scene.updateMatrixWorld(true);
    hand.scene.updateMatrixWorld(true);
  };
  /** Turn the joints, each as little as will do, until the pad is where it met the control again. */
  const reach = (p: Pad) => {
    const goal = tip.parent!.worldToLocal(p.control.localToWorld(p.onControl.clone()));
    const pad = tip.parent!.worldToLocal(p.bone.localToWorld(p.onBone.clone()));
    for (let round = 0; round < 400; round++) {
      const miss = goal.clone().sub(pad);
      if (miss.length() < 1e-7) break;
      // Half a millimetre at a time, so that no joint is ever turned far at once.
      miss.clampLength(0, 5e-4);
      // Each joint about each of the three ways, and how the pad goes with it. Damped least squares on the nine.
      const ways = joints.flatMap((joint, j) =>
        [0, 1, 2].map((k) => {
          const axis = new THREE.Vector3().setComponent(k, 1);
          return { j, axis, goes: axis.clone().cross(pad.clone().sub(joint.position)) };
        }),
      );
      const m = new THREE.Matrix3().set(1e-5, 0, 0, 0, 1e-5, 0, 0, 0, 1e-5);
      for (const { goes: g } of ways) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m.elements[c * 3 + r]! += g.getComponent(r) * g.getComponent(c);
      const by = miss.applyMatrix3(m.invert());
      for (const { j, axis, goes } of ways) {
        const turn = new THREE.Quaternion().setFromAxisAngle(axis, goes.dot(by));
        const about = joints[j]!.position.clone();
        thumb.slice(j).forEach((o) => {
          o.position.sub(about).applyQuaternion(turn).add(about);
          o.quaternion.premultiply(turn);
        });
        pad.sub(about).applyQuaternion(turn).add(about);
      }
    }
    // Out of reach of joints that only turn (the stick forward: the thumb is nearly straight on it): the rest by its bones
    // drawn out, the first of the two half as far.
    const short = goal.sub(pad);
    joints[1]!.position.addScaledVector(short, 0.5);
    joints[2]!.position.add(short);
    tip.position.add(short);
    update();
    return short.length() * 1000;
  };
  /** The touching clip, with the thumb's own bones where they come to stand at each of `ways`, a second apart. */
  const make = (name: string, on: keyof typeof UNDER, ways: readonly (() => void)[]): THREE.AnimationClip => {
    const touching = named(`thumb-${on}`);
    const times = ways.map((_, k) => k);
    const values = new Map<string, number[]>(touching.tracks.map((t) => [t.name, []]));
    // How many mm the joints alone fell short by at each, for whoever makes the real ones.
    const short: number[] = [];
    for (const moved of ways) {
      for (const p of ["xr_standard_thumbstick_xaxis", "xr_standard_thumbstick_yaxis"]) part(p, 0.5);
      for (const p of ["xr_standard_thumbstick", "a_button", "b_button", "x_button", "y_button"]) part(p, 0);
      put(named("hold"));
      put(touching);
      update();
      const pad = padOn(ctl.scene, hand.scene, on);
      moved();
      update();
      short.push(reach(pad));
      for (const o of thumb) {
        values.get(`${o.name}.position`)!.push(...o.position.toArray());
        values.get(`${o.name}.quaternion`)!.push(...o.quaternion.toArray());
      }
    }
    const clip = new THREE.AnimationClip(name, times.length - 1, touching.tracks.map((t) => new (t.constructor as typeof THREE.VectorKeyframeTrack)(t.name, times, values.get(t.name)!, THREE.InterpolateLinear)));
    clip.userData = { short };
    return clip;
  };
  const clips = [
    make(
      "thumb-stick-ride",
      "stick",
      RIDE.map(([x, y]) => () => {
        part("xr_standard_thumbstick_xaxis", (x + 1) / 2);
        part("xr_standard_thumbstick_yaxis", (y + 1) / 2);
      }),
    ),
    make("thumb-stick-pressed", "stick", [() => part("xr_standard_thumbstick", 1)]),
    make("thumb-lower-pressed", "lower", [() => ["a_button", "x_button"].forEach((n) => part(n, 1))]),
    make("thumb-upper-pressed", "upper", [() => ["b_button", "y_button"].forEach((n) => part(n, 1))]),
  ];
  for (const [o, p, q] of stood) {
    o.position.copy(p);
    o.quaternion.copy(q);
  }
  update();
  return clips;
}
