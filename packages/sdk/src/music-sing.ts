/**
 * SINGING, as a body shows it: from what a singer is doing at a moment (its note, the vowel it holds, its
 * breath; `doingAt`) and where the music is (`beatAt`), how its body moves. Pure: a pose, not a rig. Any body may take
 * it; the Docent's is in `singer-body.ts`.
 *
 * - Its FACE shows the vowel it holds. The Docent has no mouth, only its eye's screen, and the artist's faces have
 *   none for vowels yet, so the nearest of its faces stands in, by the vowel's shape: open (a), rounded (o, u),
 *   spread (i, e), or neutral (the rest). Between phrases it shows `music`. A world with vowel faces of its own names
 *   them in `VOWEL_FACES`, and nothing else changes.
 * - Its BREATH lifts its chest and shoulders before each phrase (0 to 1, from `doingAt`).
 * - It SWAYS on the beat, a little, more on the bar's first beat, and is still in a long rest.
 */
import { lastAtOrBefore, type Doing, type Performer } from "./music-performance.js";

export type VowelShape = "open" | "rounded" | "spread" | "neutral";

/** The shape of a vowel, from its IPA (its first letter that is a vowel; a diphthong by where it starts). */
export function vowelShape(ipa: string): VowelShape {
  for (const ch of ipa) {
    if ("aɑæɐɒ".includes(ch)) return "open";
    if ("oɔuʊɵøœy".includes(ch)) return "rounded";
    if ("iɪeɛ".includes(ch)) return "spread";
    if ("əʌɜɘɨ".includes(ch)) return "neutral";
  }
  return "neutral";
}

/** The Docent's faces (its artist's, `docent-faces.json`) standing in for each vowel shape, until vowel faces are drawn. */
export const VOWEL_FACES: Record<VowelShape | "rest", string> = {
  open: "shouting",
  rounded: "surprised",
  spread: "happy",
  neutral: "smile",
  rest: "music",
};

export interface SingerPose {
  /** The face to show now. */
  face: string;
  /** How far its chest and shoulders are lifted by breath, 0 to 1. */
  breath: number;
  /** Its sway, in radians, side to side (+ to its right). */
  sway: number;
  /** How far its head nods with the beat, in radians (+ down). */
  nod: number;
}

/** How far a singer sways at most (radians), and nods. */
export const SWAY_MOST = 0.06;
export const NOD_MOST = 0.05;

/**
 * A singer's pose at a moment. `beat` from `beatAt`; `loud` its part's loudness from 0 to 1 (1 when not known).
 * `side` (+1 or −1) alternates neighbours' sway, so a row does not move as one.
 */
export function singerPose(d: Doing, beat: { beat: number; phase: number }, loud = 1, side = 1): SingerPose {
  const singing = d.note !== null;
  const face = singing && d.syllable ? VOWEL_FACES[vowelShape(d.syllable.vowel)] : VOWEL_FACES.rest;
  // Still in a long rest; moving while singing or about to.
  const moving = singing ? 1 : Math.max(0, Math.min(1, 1 - (d.next - 0.5) / 2));
  const swing = Math.sin(Math.PI * (beat.beat - 1 + beat.phase));
  const strong = beat.beat === 1 ? 1 : 0.6;
  const sway = side * SWAY_MOST * moving * (0.5 + 0.5 * loud) * swing;
  const nod = NOD_MOST * moving * strong * Math.max(0, Math.cos(Math.PI * beat.phase)) ** 3;
  return { face, breath: d.breath, sway, nod };
}


/**
 * HOW MUCH THE MUSIC ASKS of a singer at a moment (the owner: "if they are singing a higher or louder note the
 * move in a way that a human would. Also we need some arm movement ... driven by the performance. Not scripted").
 * Read from the score, as a singer feels it:
 * - **height**: where the note sits in this singer's own range (0 its lowest, 1 its highest), not in absolute pitch;
 * - **loud**: the part's dynamics at that moment (0.8 its usual level), where the archive gives a curve;
 * - **stress**: a stressed syllable is leant on;
 * - **climax**: the highest note of its phrase;
 * - **long**: a held note (over half a second) swells and settles through its length.
 * `intensity` (0 to 1) is these together; `swell` (0 to 1) rises and falls through a held note.
 */
export interface Expression {
  height: number;
  loud: number;
  stress: number;
  climax: number;
  long: number;
  intensity: number;
  swell: number;
}

interface Shape {
  lo: number;
  hi: number;
  /** For each note, the highest pitch of the phrase it is in. */
  phraseTop: number[];
}
const shapes = new WeakMap<Performer, Shape>();
function shapeOf(f: Performer): Shape {
  let s = shapes.get(f);
  if (s) return s;
  const pitches = f.notes.map((n) => n[2]);
  const lo = Math.min(...pitches);
  const hi = Math.max(...pitches);
  // Phrases end where a syllable says so; each note takes its phrase's top.
  const ends = new Set(f.syllables.filter((x) => x.phraseEnd).map((x) => x.end));
  const phraseTop: number[] = [];
  let start = 0;
  for (let i = 0; i < f.notes.length; i++) {
    const end = f.notes[i][0] + f.notes[i][1];
    if (ends.has(Math.round(end * 1e4) / 1e4) || i === f.notes.length - 1) {
      const top = Math.max(...pitches.slice(start, i + 1));
      for (let k = start; k <= i; k++) phraseTop[k] = top;
      start = i + 1;
    }
  }
  s = { lo, hi, phraseTop };
  shapes.set(f, s);
  return s;
}

/** The part's level at `t` from its dynamics curve (straight between its points); 0.8 where it has none. */
export function loudAt(dynamics: readonly (readonly [number, number])[] | undefined, t: number): number {
  if (!dynamics?.length) return 0.8;
  const i = lastAtOrBefore(dynamics, (x) => x[0], t);
  if (i < 0) return dynamics[0][1];
  if (i >= dynamics.length - 1) return dynamics[dynamics.length - 1][1];
  const [t0, v0] = dynamics[i];
  const [t1, v1] = dynamics[i + 1];
  return t1 > t0 ? v0 + ((v1 - v0) * (t - t0)) / (t1 - t0) : v1;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function expressionAt(f: Performer, d: Doing, t: number, dynamics?: readonly (readonly [number, number])[]): Expression {
  const loud = loudAt(dynamics, t);
  if (!d.note) return { height: 0, loud, stress: 0, climax: 0, long: 0, intensity: 0, swell: 0 };
  const shape = shapeOf(f);
  const i = lastAtOrBefore(f.notes, (n) => n[0], d.note[0] + 1e-6);
  const height = shape.hi > shape.lo ? (d.note[2] - shape.lo) / (shape.hi - shape.lo) : 0.5;
  const stress = d.syllable?.stress === 1 ? 1 : 0;
  const climax = i >= 0 && d.note[2] >= shape.phraseTop[i] ? 1 : 0;
  const long = clamp01((d.note[1] - 0.5) / 1.5);
  const intensity = clamp01((0.4 * height + 0.2 * stress + 0.25 * climax + 0.15 * long) * (0.55 + 0.6 * loud));
  // A held note swells and settles; a short one is all of a piece.
  const swell = long > 0 ? Math.sin(Math.PI * clamp01(d.through)) : 1;
  return { height, loud, stress, climax, long, intensity, swell };
}

/** A singer's own way (from its seed): how much it moves (0.6 to 1.4) and when in the beat (a phase), never the same as its neighbour's. */
export function temperament(seed = 1): { scale: number; phase: number } {
  let s = (seed * 2654435761) >>> 0 || 1;
  const r = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  return { scale: 0.6 + 0.8 * r(), phase: r() * 0.25 };
}

/** The body's part of the expression: chin, lean, and where the hands are (in the body's own metres, +z its front). */
export interface Gesture {
  /** Chin up (radians; negative down): higher notes lift it. */
  lift: number;
  /** Leaning in (radians forward): more as the music asks more. */
  lean: number;
  /** The hands: clasped before the waist at rest; on a climax they rise and open a little. 0 to 1 each. */
  raise: number;
  open: number;
}

export const LIFT_MOST = 0.14;
export const LEAN_MOST = 0.06;

export function gesture(e: Expression, temper: { scale: number }): Gesture {
  const k = temper.scale;
  const lift = LIFT_MOST * (e.height - 0.35) * k * (e.intensity > 0 ? 1 : 0);
  const lean = LEAN_MOST * e.intensity * e.swell * k;
  const raise = clamp01(e.intensity * e.swell * k * 0.9);
  const open = clamp01(clamp01((e.intensity - 0.55) / 0.45) * e.swell * k);
  return { lift, lean, raise, open };
}
