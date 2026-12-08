/**
 * AN INSTRUMENT IN ITS PLAYER'S HANDS (NSWP-18, "An instrument": `held`): where it is, where its bow is, and where each
 * hand goes, from the notes sounding, in its player's body's own space (+x its left, +y up, +z the way it faces).
 *
 * - **Bowed strings** (violin and viola under the chin, cello and double bass on the floor between the knees): the
 *   left hand stops the highest note sounding on the string its pitch picks (the highest open string at or below it),
 *   as far along as the note is above that string; the bow crosses that string between the bridge and the fingerboard,
 *   turned on the bridge's arch to it, drawn one way through a note and back through the next, further for a longer
 *   note. Between phrases its bow is lifted off the strings; through a long rest, or while it waits, it rests the
 *   instrument (a violin upright on its left knee) and its bow on its right knee.
 * - **A wind** (oboe): its reed at the lips, its bell lower for a low note and higher for a high one, both hands on its
 *   keys; a breath before each phrase, the instrument drawn a little from the lips for it. Through a long rest it rests
 *   on its right knee.
 *
 * What a body is, here, is where its own joints are now (its neck, eyes, shoulders and knees, as it sits): any
 * figure's, at any size. Every length given in metres is a body unit times `unit` (body units in a metre: the
 * figure's own scale's inverse).
 */
import * as THREE from "three";
import { BOWED, bowedTop, stringsOver, stringX, type HeldDecl } from "./music-instruments.js";
import type { HandPlace } from "./music-hands.js";
import type { Note, Performer } from "./music-performance.js";

/** A body, in its own space: where its joints are now, as it sits. */
export interface HeldBody {
  /** The root of its neck, between its shoulders. */
  neck: THREE.Vector3;
  /** Its eyes. */
  eye: THREE.Vector3;
  shoulder: { left: THREE.Vector3; right: THREE.Vector3 };
  knee: { left: THREE.Vector3; right: THREE.Vector3 };
  /** How far its arm reaches, shoulder to hand. */
  reach: number;
  /** The floor under it. */
  floor: number;
  /** Body units in a metre. */
  unit: number;
}

/** Where a thing is, in the body's space: its origin and its turn. */
export interface HeldPlace {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
}

export interface HeldPose {
  /** The instrument, by its own frame (`HeldDecl`). */
  instrument: HeldPlace;
  /** Its bow, by its own frame (origin at the frog, +y to the tip, hair on its -z), or null for none. */
  bow: HeldPlace | null;
  left: HandPlace;
  right: HandPlace;
  /** How full its chest is, 0 to 1: a wind's breath before a phrase. */
  breath: number;
  /** Where it looks: yaw (+ to its left) and pitch (+ up), in degrees. */
  gaze: { yaw: number; pitch: number };
  /** What it is doing: playing a note, between notes with its instrument up, or resting it. */
  doing: "playing" | "up" | "resting";
  /** The string a bowed note is on (0 the lowest), and its note, while playing; else null. */
  string: number | null;
  key: number | null;
  /** How much of its bow its arm reaches, 0 to 1 (1 for a wind's). */
  bowReach: number;
  /** Where its bow's hair crosses the string, in the body's space; null where it has no bow, or rests it. */
  contact: THREE.Vector3 | null;
}

/** A rest this long, or longer, and the instrument comes down to the knee (seconds). */
export const HELD_REST = 3;
/** A breath before a phrase: this long before its first note (seconds). */
export const HELD_BREATH = 0.6;
/** A gap this long between notes begins a new phrase (seconds). */
export const HELD_PHRASE_GAP = 0.25;

/**
 * Where each is held, against its player's joints: a chin instrument's end this share of the way from the neck to the
 * left shoulder and this far ahead, its length along `along` and its top toward `top`; a floor instrument's spike this
 * far ahead of the knees, its top this far over the left shoulder; the bow this share of a string's body past its
 * bridge. Fitted to the kit's Docent's reach (its arms half a metre, shoulder to palm): a bow drawn where its arm
 * can't reach was left still.
 */
export const HELD_SHAPE = {
  chin: { toShoulder: 0.25, ahead: 0.06, along: [0.4, -0.1, 0.9] as [number, number, number], top: [-0.45, 0.89, 0] as [number, number, number] },
  // A bass before a short arm: nearer the middle, its neck between the head and the left shoulder, bowed higher up.
  floor: { ahead: 0.02, aheadBig: 0.05, left: 0.03, leftBig: -0.12, over: 0.12, overBig: 0.15, topAhead: 0.2, topAheadBig: 0.2, bowPast: 0.12, bowPastBig: 0.27, side: 1, sideBig: 0.75 },
  bowPast: 0.07,
  /** How far past its reach (shoulder to wrist) its palm is, metres. */
  palm: 0.04,
  /** How far up the neck its left hand goes, as a share of its reach: higher, and it stops lower on the neck. */
  leftReach: 1,
  /** Less of its bow than this in reach, and its hand draws a stroke this long (metres) this share of its reach out. */
  strokeLeast: 0.3,
  stroke: 0.3,
  strokeAt: 0.85,
};

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const RIGHT = v(-1, 0, 0);
/**
 * Its bow as its hand holds it: from its palm (`frog`, where the hand really is: a short arm may not get to where it
 * was sent) through where its hair crosses the string, its hair down onto it. Null where the string is further than
 * the bow is long.
 */
export function bowThrough(frog: THREE.Vector3, contact: THREE.Vector3, top: THREE.Vector3, length: number, unit: number): HeldPlace | null {
  const toward = contact.clone().sub(frog);
  if (toward.length() > length * unit || toward.lengthSq() < 1e-9) return null;
  const by = toward.normalize();
  const bz = top.clone().addScaledVector(by, -top.dot(by)).normalize();
  const bx = new THREE.Vector3().crossVectors(by, bz).normalize();
  // The stick 1.4 cm over its hair, its hair on the string.
  const at = frog.clone().addScaledVector(bz, 0.014 * unit);
  return { at, turn: turnOf(bx, by, bz) };
}

/** Turn from three axes, each a unit, as the instrument's own x, y and z. */
const turnOf = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
/** Axes for a thing along `y`, its front as near `front` as it can be. */
function axes(y: THREE.Vector3, front: THREE.Vector3): { x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 } {
  const yy = y.clone().normalize();
  const z = front.clone().addScaledVector(yy, -front.dot(yy)).normalize();
  return { x: new THREE.Vector3().crossVectors(yy, z).normalize(), y: yy, z };
}

/** The string a bowed note is stopped on (the highest open string at or below it), and how many semitones up it. */
export function stringFor(h: HeldDecl, key: number): { string: number; up: number } {
  const open = h.strings ?? [];
  let k = 0;
  open.forEach((o, i) => {
    if (o <= key) k = i;
  });
  return { string: k, up: Math.max(0, key - (open[k] ?? key)) };
}

/** Where along a bowed string (from its origin, metres) a note `up` semitones over its open string is stopped. */
export function stopAlong(h: HeldDecl, up: number): number {
  const e = h.spike ?? 0;
  const B = h.length - e;
  const speaking = (BOWED.nut - BOWED.bridge) * B;
  // The string's speaking length halves at the octave: the finger goes this far down from the nut.
  return e + BOWED.nut * B - speaking * (1 - Math.pow(2, -Math.min(up, 24) / 12));
}

/** What a part is doing on its notes at `t`: the note sounding (its highest), its place in the part, and the gaps. */
export function heldMoment(f: Performer, t: number): { note: Note | null; index: number; since: number; next: number; phraseIn: number; phraseFor: number } {
  const notes = f.notes;
  let i = -1;
  let lo = 0;
  let hi = notes.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (notes[m]![0] <= t) {
      i = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  // The highest of the notes sounding now (chords and double stops: the top one).
  let note: Note | null = null;
  for (let j = i; j >= 0 && notes[j]![0] > t - 8; j--) {
    const n = notes[j]!;
    if (t < n[0] + n[1] && (!note || n[2] > note[2])) note = n;
  }
  const last = i >= 0 ? notes[i]! : null;
  const since = last ? t - (last[0] + last[1]) : Infinity;
  const next = notes[i + 1] ? notes[i + 1]![0] - t : Infinity;
  // A phrase begins where a note follows a gap: when the next one does, and how long since this one's began.
  let phraseIn = Infinity;
  for (let j = i + 1; j < notes.length && notes[j]![0] - t < HELD_BREATH + 1; j++) {
    const prev = notes[j - 1];
    if (!prev || notes[j]![0] - (prev[0] + prev[1]) >= HELD_PHRASE_GAP) {
      phraseIn = notes[j]![0] - t;
      break;
    }
  }
  let phraseFor = Infinity;
  for (let j = i; j >= 0; j--) {
    const prev = notes[j - 1];
    if (!prev || notes[j]![0] - (prev[0] + prev[1]) >= HELD_PHRASE_GAP) {
      phraseFor = t - notes[j]![0];
      break;
    }
  }
  return { note, index: i, since, next, phraseIn, phraseFor };
}

/**
 * Where an instrument held in its player's hands is, its bow, and its hands, at `t` in its part (`f`), or resting
 * (`t` null: waiting, before or between works).
 */
export function heldPose(h: HeldDecl, body: HeldBody, f: Performer | null, t: number | null): HeldPose {
  const u = body.unit;
  const m = f && t !== null ? heldMoment(f, t) : null;
  const up = v(0, 1, 0);
  const ahead = v(0, 0, 1);
  const leftward = v(1, 0, 0);
  const resting = !m || (!m.note && m.since > 0.4 && m.next > HELD_REST) || (!m.note && m.index < 0 && m.next > HELD_BREATH + 0.4);
  /** On top of a thigh, `back` metres short of its knee. */
  const thigh = (side: 1 | -1, back = 0.08) => (side === 1 ? body.knee.left : body.knee.right).clone().addScaledVector(up, 0.07 * u).addScaledVector(ahead, -back * u);

  if (h.on === "mouth") {
    const L = h.length;
    if (resting) {
      // On its right knee, its reed up and leaning away, held by its right hand; its left hand on its left knee.
      const ax = axes(v(0, -1, -0.45), v(0, 0, 1));
      const at = thigh(-1, 0.1).addScaledVector(ax.y, -(L - 0.02) * u);
      const right: HandPlace = { at: at.clone().addScaledVector(ax.y, 0.42 * L * u).addScaledVector(ax.z, -0.03 * u), fingers: RIGHT.clone().negate(), palm: ax.z.clone() };
      const left: HandPlace = { at: thigh(1, 0.1).addScaledVector(up, 0.03 * u), fingers: v(0, -0.2, 1).normalize(), palm: v(0, -1, 0) };
      return { instrument: { at, turn: turnOf(ax.x, ax.y, ax.z) }, bow: null, left, right, breath: 0.3, gaze: { yaw: 0, pitch: 0 }, doing: "resting", string: null, key: null, bowReach: 1, contact: null };
    }
    const [lo, hi] = h.range ?? [58, 91];
    const share = m!.note ? Math.max(0, Math.min(1, (m!.note[2] - lo) / (hi - lo))) : 0.5;
    // Its bell lower for a low note, higher for a high one: 50° below level to 38°.
    const down = ((50 - 12 * share) * Math.PI) / 180;
    const ax = axes(v(0, -Math.sin(down), Math.cos(down)), v(0, Math.cos(down), Math.sin(down)));
    // A breath before a phrase: the chest fills, the reed comes a little from the lips.
    const breath = m!.phraseIn <= HELD_BREATH ? 1 - m!.phraseIn / HELD_BREATH : Math.max(0, 1 - m!.phraseFor / 4) * 0.4;
    const off = m!.phraseIn <= HELD_BREATH && !m!.note ? 0.02 : 0;
    const at = body.eye.clone().addScaledVector(up, -0.075 * u).addScaledVector(ahead, 0.07 * u).addScaledVector(ax.y, -off * u);
    const hand = (along: number, side: 1 | -1): HandPlace => ({
      at: at.clone().addScaledVector(ax.y, along * L * u).addScaledVector(ax.z, -0.028 * u),
      // From its own side, its fingers over the keys across the front.
      fingers: RIGHT.clone().multiplyScalar(side).addScaledVector(ax.z, 0.6).normalize(),
      palm: ax.z.clone(),
    });
    return { instrument: { at, turn: turnOf(ax.x, ax.y, ax.z) }, bow: null, left: hand(0.3, 1), right: hand(0.52, -1), breath, gaze: { yaw: 0, pitch: -6 }, doing: m!.note ? "playing" : "up", string: null, key: m!.note?.[2] ?? null, bowReach: 1, contact: null };
  }

  // A bowed string.
  const e = h.spike ?? 0;
  const B = h.length - e;
  const big = h.length > 1.7;
  const restUp = resting && h.on === "chin";
  let ax: ReturnType<typeof axes>;
  let at: THREE.Vector3;
  if (h.on === "floor") {
    // Its spike on the floor before it, between the knees (a bass's further out and to the left), leaning back past
    // the left shoulder.
    const knees = body.knee.left.clone().add(body.knee.right).multiplyScalar(0.5);
    const F = HELD_SHAPE.floor;
    at = knees.addScaledVector(leftward, (big ? F.leftBig : F.left) * u).addScaledVector(ahead, (big ? F.aheadBig : F.ahead) * u);
    at.y = body.floor;
    const top = body.neck.clone().lerp(body.shoulder.left, big ? F.sideBig : F.side).addScaledVector(up, (big ? F.overBig : F.over) * u).addScaledVector(leftward, 0.06 * u).addScaledVector(ahead, (big ? F.topAheadBig : F.topAhead) * u);
    ax = axes(top.sub(at), v(0, 0, 1));
  } else if (restUp) {
    // Upright on its left knee, its strings to the front.
    at = thigh(1, 0.06);
    ax = axes(v(0, 1, 0.18), v(0, 0, 1));
  } else {
    // Under its chin on the left collarbone, its neck out to the left and forward, a little down; its top turned up and
    // toward its right, to the bow.
    at = body.neck.clone().lerp(body.shoulder.left, HELD_SHAPE.chin.toShoulder).addScaledVector(ahead, HELD_SHAPE.chin.ahead * u);
    ax = axes(v(...HELD_SHAPE.chin.along), v(...HELD_SHAPE.chin.top));
  }
  const toRight = ax.x.dot(RIGHT) >= 0 ? ax.x.clone() : ax.x.clone().negate();
  const local = (x: number, y: number, z: number) => at.clone().addScaledVector(ax.x, x * u).addScaledVector(ax.y, y * u).addScaledVector(ax.z, z * u);
  const top = bowedTop(h) + stringsOver(h);
  const note = m?.note ?? null;
  const pick = note ? stringFor(h, note[2]) : null;
  // Its left hand: behind and to the left of the neck where the note is stopped, its fingers over the board; at the
  // nut where nothing is stopped.
  const wanted = restUp ? e + 0.6 * B : pick ? stopAlong(h, pick.up) : stopAlong(h, 0);
  const leftAt = (y: number) => local(0, y, bowedTop(h) - 0.01).addScaledVector(toRight, -0.035 * u);
  // Where a stop is further up the neck than its arm reaches (a bass's, high over a short arm's shoulder), its hand goes
  // down the neck to where it does: on the neck, a lower position.
  let along = wanted;
  const leftReach = HELD_SHAPE.leftReach * body.reach;
  if (leftAt(along).distanceTo(body.shoulder.left) > leftReach) {
    let lo = e + (BOWED.board + 0.05) * B;
    let hi = along;
    if (leftAt(lo).distanceTo(body.shoulder.left) <= leftReach) {
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (leftAt(mid).distanceTo(body.shoulder.left) <= leftReach) lo = mid;
        else hi = mid;
      }
      along = lo;
    }
  }
  const left: HandPlace = { at: leftAt(along), fingers: ax.z.clone(), palm: toRight.clone() };
  const bowLen = h.bow ?? 0.7;
  if (resting) {
    // Its bow on its right knee, pointing forward and in, its hand round the frog.
    const frog = thigh(-1, 0.12).addScaledVector(up, 0.02 * u);
    const bax = axes(v(0.35, -0.12, 1), v(0, 1, 0));
    const right: HandPlace = { at: frog.clone(), fingers: bax.x.clone(), palm: bax.z.clone().negate() };
    return { instrument: { at, turn: turnOf(ax.x, ax.y, ax.z) }, bow: { at: frog, turn: turnOf(bax.x, bax.y, bax.z) }, left, right, breath: 0, gaze: { yaw: 0, pitch: 0 }, doing: "resting", string: null, key: null, bowReach: 1, contact: null };
  }
  // The bow: across the string the note is on (else the middle two), turned on the bridge's arch to it, just over the
  // bridge toward the fingerboard; lifted off between phrases.
  const n = h.strings?.length ?? 4;
  const k = pick ? pick.string : (n - 1) / 2;
  const sx = pick ? stringX(h, k) : 0;
  const arch = 0.045 * B;
  const tilt = Math.asin(Math.max(-0.9, Math.min(0.9, sx / arch)));
  // The way from where it crosses to the frog: toward its right, down the arch on the side the string is.
  const across = toRight.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(ax.z, -Math.sin(tilt) * Math.sign(ax.x.dot(toRight)));
  const lifted = note ? 0 : 0.025;
  const contact = local(sx, e + (BOWED.bridge + (h.on === "floor" ? (big ? HELD_SHAPE.floor.bowPastBig : HELD_SHAPE.floor.bowPast) : HELD_SHAPE.bowPast)) * B, top + 0.002 + lifted);
  // How far along the bow it crosses: down-bow (from the frog to the tip) on the first note of a pair, up on the next;
  // a longer note draws more of the bow.
  let share = 0.5;
  if (m && m.index >= 0) {
    const cur = f!.notes[m.index]!;
    const span = Math.max(0.25, Math.min(0.75, cur[1] / 1.6));
    const p = Math.max(0, Math.min(1, (t! - cur[0]) / Math.max(0.15, cur[1])));
    const down = m.index % 2 === 0;
    share = down ? 0.5 - span / 2 + span * p : 0.5 + span / 2 - span * p;
  }
  // As much of the bow as its arm reaches: drawn out no further than its right hand goes from its shoulder.
  const most = (() => {
    const within = (sh: number) => contact.clone().addScaledVector(across, (0.08 + 0.8 * sh) * bowLen * u).distanceTo(body.shoulder.right) <= body.reach + HELD_SHAPE.palm * body.unit;
    if (within(1)) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (within(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  })();
  let frog = contact.clone().addScaledVector(across, (0.08 + 0.8 * share * most) * bowLen * u);
  if (most < HELD_SHAPE.strokeLeast) {
    // Where its arm reaches little of the bow (a bass before a short arm), its hand draws a stroke where it does reach,
    // toward the string: the bow, drawn from its palm through the string (`bowThrough`), pivots there.
    const toward = contact.clone().sub(body.shoulder.right).setLength(HELD_SHAPE.strokeAt * body.reach);
    frog = body.shoulder.right.clone().add(toward).addScaledVector(across, (share - 0.5) * HELD_SHAPE.stroke * u);
  }
  // Its stick runs back across the strings to its tip; its hair down onto them (its -z toward the instrument's top).
  const by = across.clone().negate();
  const bz = ax.z.clone().addScaledVector(by, -ax.z.dot(by)).normalize();
  const bx = new THREE.Vector3().crossVectors(by, bz).normalize();
  const bowAt = frog.clone().addScaledVector(bz, 0.014 * u);
  const right: HandPlace = { at: bowAt.clone().addScaledVector(bz, 0.02 * u), fingers: bx.clone(), palm: bz.clone().negate() };
  const gaze = h.on === "chin" ? { yaw: 14, pitch: -12 } : { yaw: 8, pitch: -6 };
  return { instrument: { at, turn: turnOf(ax.x, ax.y, ax.z) }, bow: { at: bowAt, turn: turnOf(bx, by, bz) }, left, right, breath: 0, gaze, doing: note ? "playing" : "up", string: pick?.string ?? null, key: note?.[2] ?? null, bowReach: most, contact };
}
