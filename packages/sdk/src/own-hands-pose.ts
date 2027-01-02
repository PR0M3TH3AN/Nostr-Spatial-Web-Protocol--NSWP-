/**
 * The visitor's own hands on what they hold, as numbers: which hold an item has, how each joint is turned in it, and how
 * a sleeve lies from the wrist to the elbow. Nothing is drawn here, and nothing here moves the item: a hand's place is
 * worked out from where the item already is.
 *
 * All of it is worked out for a right hand. A left one is the same hand in a mirror across x: `mirrored` turns a place
 * worked out there into its place here.
 */
import * as THREE from "three";
import { BENDS, HOLDS, WRIST } from "./own-hands-fits.js";
import type { Leg, PartNames } from "./own-hands-move.js";
import type { Rod } from "./own-hands-shade.js";

type V3 = readonly [number, number, number];
/** The hands there are to wear: a work glove, a thick one, and none. */
export type HandLook = "work" | "bulky" | "bare";
export const HAND_LOOKS: readonly HandLook[] = ["work", "bulky", "bare"];

/** A place: where, and turned how (x, y, z, w). */
export interface Lies {
  at: V3;
  turn: readonly [number, number, number, number];
}
/** One hand on an item: its wrist in the item's space (m, and a turn as x, y, z, w), and its bends (`BENDS`, degrees). */
export interface HandPose extends Lies {
  bends: readonly number[];
}
/**
 * The main hand resting (`grip`), with its finger on the trigger, half way there (`over`: round the
 * guard, not through it), and with the trigger drawn (`pull`); and the other
 * hand, in the mirror: under the item's fore-end, round its magazine and on its handle.
 */
export type LookHold = Record<"grip" | "over" | "trigger" | "pull" | "fore" | "magazine" | "handle", HandPose>;
export interface ItemHold {
  name: string;
  size: V3;
  grips: readonly [V3, V3];
  /** The item told as rods, for what it hides of the light on the hands. */
  rods: readonly Rod[];
  /** What its moving parts are called in its file. */
  parts: PartNames;
  /** Where each palm lies on it: the hand gives round this. The other hand's is in the mirror. */
  palms: { main: V3; fore: V3 };
  /** The other hand's ways through its reload, by its clip's time; and how far the
   * magazine has gone from its rest as it lets go of the old one and has a new one, and the handle as it is let go. */
  reload: { legs: readonly Leg[]; taken: Lies; fresh: Lies; pulled: Lies };
  looks: Record<HandLook, LookHold>;
}
/** How a sleeve is worn: slid along the arm from where the wrist bends (m), and how wide its cuff is. */
export interface Worn {
  slide: number;
  wide: number;
}

const near = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) < 0.0011);

/**
 * The hold fitted to an item, or null: hands are drawn only on what they were fitted to. An item is known by its size and
 * its two grips, not by its file: a new color or a lamp more keeps its hands, and a new shape says so in one of these.
 */
export function holdFor(size: readonly number[], grips: readonly { at: readonly number[] }[]): ItemHold | null {
  return HOLDS.find((h) => near(h.size, size) && grips.length === 2 && near(h.grips[0], grips[0]!.at) && near(h.grips[1], grips[1]!.at)) ?? null;
}

// What is worked out as this file loads is marked, so a page that has no hands carries nothing of it.
const FINGERS = ["index", "middle", "ring", "pinky"] as const;
/** Each joint a hand is tied to, after the wrist, and the joint before it: named as WebXR names them. */
export const CHAIN: readonly (readonly [joint: string, before: string])[] = /* @__PURE__ */ chain();
function chain(): (readonly [string, string])[] {
  return [
    ["thumb-metacarpal", "wrist"], ["thumb-phalanx-proximal", "thumb-metacarpal"], ["thumb-phalanx-distal", "thumb-phalanx-proximal"],
    ...FINGERS.flatMap((f) => ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal"].map((b, i, all) => [`${f}-finger-${b}`, i ? `${f}-finger-${all[i - 1]}` : "wrist"] as const)),
  ];
}

const DEG = 0.017453292519943295;

/** The turn of one joint about its own axes: toward the palm, sideways, and round its bone. */
function turnOf(joint: string, bends: readonly number[], out: THREE.Matrix4): boolean {
  const b = (n: string): number => bends[(BENDS as readonly string[]).indexOf(n)]! * DEG;
  const e = new THREE.Euler();
  const [finger, bone] = joint.startsWith("thumb") ? ["thumb", joint.slice(6)] : [joint.split("-")[0]!, joint.split("-finger-")[1]!];
  if (finger === "thumb") {
    if (bone === "metacarpal") e.set(-b("thumb.bend"), b("thumb.side"), b("thumb.roll"));
    else e.set(-b(bone === "phalanx-proximal" ? "thumb.mid" : "thumb.end"), 0, 0);
  } else if (bone === "metacarpal") return false;
  else if (bone === "phalanx-proximal") e.set(-b(`${finger}.bend`), b(`${finger}.side`), 0);
  else e.set(-b(`${finger}.${bone === "phalanx-intermediate" ? "mid" : "end"}`), 0, 0);
  // The order the fit turns them in (assets/gloves/build/rig.py).
  e.order = "YXZ";
  out.makeRotationFromEuler(e);
  return true;
}

/** Where every joint is, in the wrist's space, for these bends. `rest`: where each is in the glove's file. */
export function jointsOf(bends: readonly number[], rest: ReadonlyMap<string, THREE.Matrix4>, out: Map<string, THREE.Matrix4> = new Map()): Map<string, THREE.Matrix4> {
  const turn = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  out.set("wrist", (out.get("wrist") ?? new THREE.Matrix4()).copy(rest.get("wrist")!));
  for (const [joint, before] of CHAIN) {
    const m = out.get(joint) ?? new THREE.Matrix4();
    m.copy(out.get(before)!).multiply(back.copy(rest.get(before)!).invert()).multiply(rest.get(joint)!);
    if (turnOf(joint, bends, turn)) m.multiply(turn);
    out.set(joint, m);
  }
  return out;
}

/** The wrist's place in the item's space. */
export const wristOf = (p: Lies, out = new THREE.Matrix4()): THREE.Matrix4 => out.compose(new THREE.Vector3(...p.at), new THREE.Quaternion(...p.turn), new THREE.Vector3(1, 1, 1));

/** A pose between two of one hand, from 0 to 1. */
export function between(a: HandPose, b: HandPose, k: number): HandPose {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const q = new THREE.Quaternion(...a.turn).slerp(new THREE.Quaternion(...b.turn), k);
  const mix = (x: number, y: number): number => x + (y - x) * k;
  return { at: [mix(a.at[0], b.at[0]), mix(a.at[1], b.at[1]), mix(a.at[2], b.at[2])], turn: [q.x, q.y, q.z, q.w], bends: a.bends.map((v, i) => mix(v, b.bends[i]!)) };
}

/** The thumb folded in over nothing, as it lies where a hand goes from one place to the next. */
const FOLDED: Readonly<Record<string, number>> = { "thumb.bend": 18, "thumb.mid": 30, "thumb.end": 40 };
/**
 * Fingers opened by `k` (0 to 1) from what they hold: each bend a share straighter, and nothing sideways. `thumb`: how
 * far it opens with them; under nothing it folds in instead, by that share, so that it is not held out before the eye.
 */
export const loosened = (bends: readonly number[], k: number, thumb = 0.6): number[] =>
  bends.map((v, i) => {
    const name = BENDS[i]!;
    if (name.endsWith("side") || name === "thumb.roll") return v;
    if (!name.startsWith("thumb")) return v * (1 - k * 0.75);
    return thumb >= 0 ? v * (1 - k * thumb) : v + (FOLDED[name]! - v) * k * -thumb;
  });

/** A finger or the thumb lifted off what it lies on: its own bends a share straighter, and nothing else of the hand. */
export const lifted = (bends: readonly number[], off: { thumb: number; index: number }): number[] =>
  bends.map((v, i) => (BENDS[i]!.endsWith("side") || BENDS[i] === "thumb.roll" ? v : v * (1 - (BENDS[i]!.startsWith("thumb") ? off.thumb : BENDS[i]!.startsWith("index") ? off.index : 0))));

/** From one pose of a hand to another by way of a third, in one curve: only what bends, for a hand that stays where it is. */
export function through(a: HandPose, over: HandPose, b: HandPose, k: number): HandPose {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const [x, y, z] = [(1 - 2 * k) * (1 - k), 4 * k * (1 - k), k * (2 * k - 1)];
  return { at: a.at, turn: a.turn, bends: a.bends.map((v, i) => (v === b.bends[i] && v === over.bends[i] ? v : v * x + over.bends[i]! * y + b.bends[i]! * z)) };
}

/** A place in the mirror across x, here, or the other way: the same sum both ways. */
export function mirrored(m: THREE.Matrix4): THREE.Matrix4 {
  const e = m.elements;
  for (const i of [1, 2, 4, 8, 12]) e[i] = -e[i]!;
  return m;
}

/**
 * Where the arm goes from a wrist, toward an elbow that lies `way` from it, all in one space. The wrist bends just before
 * its joint, the least way there is and no further than a wrist does; the glove's strap and cuff, and the sleeve, are the
 * arm's and go with it.
 */
export function armOf(wrist: THREE.Matrix4, way: THREE.Vector3, out: THREE.Matrix4): THREE.Matrix4 {
  const z = new THREE.Vector3().setFromMatrixColumn(wrist, 2).normalize();
  const at = new THREE.Vector3().setFromMatrixPosition(wrist).addScaledVector(z, WRIST.at);
  const to = way.clone().normalize();
  const axis = new THREE.Vector3().crossVectors(z, to);
  const angle = Math.min(Math.atan2(axis.length(), z.dot(to)), WRIST.most * DEG);
  if (axis.lengthSq() < 1e-12) axis.set(1, 0, 0);
  const turn = new THREE.Quaternion().setFromAxisAngle(axis.normalize(), angle).multiply(new THREE.Quaternion().setFromRotationMatrix(wrist));
  return out.compose(at, turn, new THREE.Vector3(1, 1, 1));
}

/** The sleeve's two joints on an arm: both lie along it, the cuff drawn in to suit what it is worn over. */
export function sleeveOf(arm: THREE.Matrix4, worn: Worn, cuff: THREE.Matrix4, sleeve: THREE.Matrix4): void {
  sleeve.makeTranslation(0, 0, worn.slide).premultiply(arm);
  cuff.copy(sleeve).scale(new THREE.Vector3(worn.wide, worn.wide, 1));
}
