/**
 * WHERE A PERFORMER'S HANDS GO, waiting or singing, placed from its own body's shape so they are never inside
 * it (the owner: "There should be spaces where the arms can not go. like through the agents hips"), and not all the
 * same (the owner: "while they are singing they still all have the same hands in front pose").
 *
 * Each way is a place for each hand, with which way its fingers point and its palm faces, in the body's own space
 * (+x its left, +y up, +z its front; the right hand on -x). Heights go by its eyes; how far out goes by its torso
 * (a Docent's measured `torso`), so a hand clasped before it is just before its belly, one at its side is just clear of its hip,
 * and one behind it is just behind its back, whatever its shape.
 *
 * A singer's way changes at the end of a phrase, its favourite most often (`singHandsAt`), and the music then raises
 * and opens it (`raise`, `open`, 0 to 1, from `gesture`).
 */
import * as THREE from "three";
import { torsoAt, type Torso } from "./docent-walk.js";
import type { Performer } from "./music-performance.js";
import { hash01 } from "./music-idle.js";

export type HandsWay = "front" | "low" | "behind" | "sides" | "chest" | "open";

export interface HandPlace {
  at: THREE.Vector3;
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
}

/** How far a hand's middle keeps from the skin (a hand is about this thick, and the knuckles stand off it). */
export const CLEAR = 0.06;

/** The widest the body is between two heights: an arm hanging from its shoulder passes all of it on the way down. */
export function widestBetween(torso: Torso, y0: number, y1: number): number {
  let most = 0;
  for (let y = y0; y <= y1 + 1e-6; y += 0.02) most = Math.max(most, bodyAt(torso, y).halfX);
  return most;
}

/** The body's half-width, and how far it stands out in front and behind, at height `y` (its nearest where it has none). */
export function bodyAt(torso: Torso, y: number): { halfX: number; front: number; back: number } {
  const sl = torso.slices;
  const yy = sl?.length ? Math.max(sl[0].y, Math.min(sl[sl.length - 1].y, y)) : Math.max(torso.minY, Math.min(torso.maxY, y));
  const f = torsoAt(new THREE.Vector3(0, yy, 1), torso);
  const b = torsoAt(new THREE.Vector3(0, yy, -1), torso);
  return { halfX: f?.a ?? torso.halfX, front: f?.b ?? torso.halfZ, back: b?.b ?? torso.halfZ };
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Both hands' places for a way of holding them. `raise` and `open` (0 to 1) are what the music asks: hands rise toward
 * the chest and part. `breath` (0 to 1) lifts them a little.
 */
export function handsFor(way: HandsWay, eyes: number, torso: Torso, raise = 0, open = 0, breath = 0): { right: HandPlace; left: HandPlace } {
  const lift = 0.006 * breath;
  const mirror = (p: HandPlace): HandPlace => ({ at: v(-p.at.x, p.at.y, p.at.z), fingers: v(-p.fingers.x, p.fingers.y, p.fingers.z), palm: v(-p.palm.x, p.palm.y, p.palm.z) });
  const pair = (right: HandPlace) => ({ right, left: mirror(right) });
  switch (way) {
    case "front":
    case "low": {
      // Clasped before it: at the waist (front) or lower (low), rising to the chest and parting as the music asks.
      const y = eyes * (way === "front" ? 0.6 + 0.17 * raise : 0.5 + 0.12 * raise) + lift;
      const at = bodyAt(torso, y);
      const x = 0.04 + 0.2 * open;
      return pair({ at: v(-x, y, at.front + CLEAR + 0.12 * raise), fingers: v(0.5, -0.3, 0.6).normalize(), palm: v(1, 0, 0.2).normalize() });
    }
    case "open": {
      // Apart before it, palms a little up, as one who offers the words.
      const y = eyes * (0.56 + 0.12 * raise) + lift;
      const at = bodyAt(torso, y);
      return pair({ at: v(-(at.halfX * 0.6 + 0.08 + 0.1 * open), y, at.front + CLEAR + 0.14 + 0.06 * raise), fingers: v(0.2, -0.1, 1).normalize(), palm: v(0.5, 0.8, 0).normalize() });
    }
    case "behind": {
      // Held behind its back, just clear of it, fingers in toward each other and down.
      const y = eyes * 0.5 + lift;
      const at = bodyAt(torso, y);
      return pair({ at: v(-0.06, y, -(at.back + CLEAR)), fingers: v(0.6, -0.6, 0).normalize(), palm: v(0, 0, -1) });
    }
    case "chest": {
      // The right hand on its chest, the left down at its side: a singer feeling the line. The music lifts the left.
      const y = eyes * 0.72 + lift;
      const at = bodyAt(torso, y);
      const right: HandPlace = { at: v(-0.05, y, at.front + CLEAR * 0.6), fingers: v(1, 0.2, 0).normalize(), palm: v(0, 0, -1) };
      const side = handsFor("sides", eyes, torso, raise, open, breath).left;
      return { right, left: side };
    }
    case "sides":
    default: {
      // Down at its sides, just clear of its hips, palms toward its thighs; the music brings them a little forward.
      // Its hand hangs clear of the widest of it above (a round belly, a hip), not only of the body at its own height.
      const y = eyes * (0.43 + 0.08 * raise) + lift;
      const x = widestBetween(torso, y, y + eyes * 0.3) + CLEAR * 0.6;
      return pair({ at: v(-x, y, 0.02 + 0.12 * raise), fingers: v(0, -1, 0.15).normalize(), palm: v(1, 0, 0) });
    }
  }
}

/** The ways a singer holds its hands while singing, its favourite first in its own list. */
export const SINGING_WAYS: readonly HandsWay[] = ["front", "low", "sides", "chest", "open"];

const phraseEnds = new WeakMap<Performer, number[]>();
/** Which phrase of its line a performer is in at `t` (0 the first), by the syllables that end a phrase. */
export function phraseAt(f: Performer, t: number): number {
  let ends = phraseEnds.get(f);
  if (!ends) {
    ends = f.syllables.filter((s) => s.phraseEnd).map((s) => s.end);
    phraseEnds.set(f, ends);
  }
  let n = 0;
  while (n < ends.length && ends[n] <= t) n++;
  return n;
}

/** A singer's favourite way of holding its hands as it sings, from its seed. */
export function favouriteSinging(seed: number): HandsWay {
  return SINGING_WAYS[Math.floor(hash01(seed, 313) * SINGING_WAYS.length)];
}

/**
 * How a singer holds its hands in this phrase: its favourite more often than not, now and then another, chosen again
 * at each phrase's end (in the breath between phrases, as a singer shifts), so the twelve are never all alike.
 */
export function singHandsAt(seed: number, f: Performer, t: number): HandsWay {
  const phrase = phraseAt(f, t);
  const fav = favouriteSinging(seed);
  const r = hash01(seed, phrase, 17);
  if (r < 0.6) return fav;
  const others = SINGING_WAYS.filter((w) => w !== fav);
  return others[Math.floor(((r - 0.6) / 0.4) * others.length) % others.length];
}

/**
 * A hand moved toward its place this frame (`k` of the way), kept out of the body as it goes: a hand going from before
 * it to behind it goes round its side, not through its hips.
 */
export function moveHand(hand: HandPlace, to: HandPlace, k: number, torso: Torso, side: 1 | -1): void {
  hand.at.lerp(to.at, k);
  hand.fingers.lerp(to.fingers, k).normalize();
  hand.palm.lerp(to.palm, k).normalize();
  keepOut(hand.at, torso, side);
}

/** A point inside the body (with a hand's clearance) pushed straight out to just clear of it, on `side` if at its middle. */
export function keepOut(p: THREE.Vector3, torso: Torso, side: 1 | -1, clear = CLEAR): boolean {
  const at = torsoAt(p, torso);
  if (!at) return false;
  const a = at.a + clear;
  const b = at.b + clear;
  const d = (p.x / a) ** 2 + (p.z / b) ** 2;
  if (d >= 1) return false;
  if (Math.abs(p.x) < 1e-4 && Math.abs(p.z) < 1e-4) p.x = side * 1e-3;
  // Out sideways more than straight back or forward: round the hip, as an arm goes.
  const k = 1 / Math.sqrt(d);
  p.x *= k * 1.001;
  p.z *= k * 1.001;
  return true;
}
