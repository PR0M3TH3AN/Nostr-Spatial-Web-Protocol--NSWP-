// What the headset says of a person's head and hands, in the group's space, as an actor's frame.
import * as T from "three";
import type { ActFrame, ActHand, P3 } from "./act-take.js";

/** Where the actor stood as the take began: the floor under their head, and the way they faced. As a character's: 0 looks along +z. */
export type ActStart = { x: number; y: number; z: number; yaw: number };
const m = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), one = new T.Vector3();
const own = (p: T.Vector3, s: ActStart, place: boolean): P3 => {
  const x = p.x - (place ? s.x : 0), y = p.y - (place ? s.y : 0), z = p.z - (place ? s.z : 0), c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return [c * x - n * z, y, n * x + c * z];
};
const joint = (hand: T.XRHandSpace, name: string) => { const j = hand.joints[name as XRHandJoint]; return j?.visible ? j : undefined; };

/** Each hand by its side, however the headset orders them. `base`: from the headset's space to the group's. */
export function actHands(xr: T.WebXRManager, base: T.Matrix4, start: ActStart): ActFrame["hands"] {
  const out: ActFrame["hands"] = [null, null], sources = xr.getSession()?.inputSources;
  for (const i of [0, 1]) {
    // three keeps a controller's number while it is connected, and tells it which source it is.
    const side = (xr.getController(i).userData.actSide ?? [...(sources ?? [])][i]?.handedness) as XRHandedness | undefined;
    if (side !== "left" && side !== "right") continue;
    const source = [...(sources ?? [])].find((s) => s.handedness === side), hand = xr.getHand(i), grip = xr.getControllerGrip(i);
    const at = (o: T.Object3D) => new T.Vector3().setFromMatrixPosition(m.multiplyMatrices(base, o.matrix));
    let found: ActHand | null = null;
    if (source?.hand) {
      const names = ["wrist", "middle-finger-phalanx-proximal", "index-finger-phalanx-proximal", "pinky-finger-phalanx-proximal"].map((n) => joint(hand, n));
      if (names.every(Boolean)) {
        const [wrist, middle, index, pinky] = names.map((j) => at(j!)) as [T.Vector3, T.Vector3, T.Vector3, T.Vector3];
        let bent = 0;
        for (const f of ["index", "middle", "ring", "pinky"]) {
          const [a, b, c, d] = ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"].map((n) => joint(hand, f + "-finger-" + n));
          if (a && b && c && d) bent += at(b).sub(at(a)).angleTo(at(d).sub(at(c))) / 2.4 / 4;
        }
        found = { at: own(wrist.clone().lerp(middle, 0.6), start, true), fingers: own(middle.clone().sub(wrist).normalize(), start, false),
          thumb: own(index.sub(pinky).normalize(), start, false), grip: Math.min(1, bent) };
      }
    } else if (source && grip.visible) {
      m.multiplyMatrices(base, grip.matrix).decompose(v, q, one);
      const pad = source.gamepad?.buttons;
      // A grip's own axes: y to the wrist, z away from the thumb.
      found = { at: own(v, start, true), fingers: own(one.set(0, -1, 0).applyQuaternion(q), start, false), thumb: own(new T.Vector3(0, 0, -1).applyQuaternion(q), start, false),
        grip: Math.max(pad?.[1]?.value ?? 0, 0.6 * (pad?.[0]?.value ?? 0)) };
    }
    out[side === "right" ? 0 : 1] = found;
  }
  return out;
}
export function actFrame(head: T.Matrix4, hands: ActFrame["hands"], start: ActStart): ActFrame {
  return { head: own(v.setFromMatrixPosition(head), start, true), look: own(one.set(0, 0, -1).transformDirection(head), start, false), hands };
}
/** A frame of the group's own space, from where the actor stood. */
export function actFrom(f: ActFrame, s: ActStart): ActFrame {
  const from = (p: P3, place: boolean) => own(v.fromArray(p), s, place), hand = (h: ActHand | null) => h && { at: from(h.at, true), fingers: from(h.fingers, false), thumb: from(h.thumb, false), grip: h.grip };
  return { head: from(f.head, true), look: from(f.look, false), hands: [hand(f.hands[0]), hand(f.hands[1])] };
}
