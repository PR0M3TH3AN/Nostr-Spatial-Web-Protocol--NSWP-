/**
 * A performance, as NSWP-18 describes it (protocol/18-performances.md): what agents perform from. Only the shape here,
 * for the parts of `nswp-sdk/music` that read one; a reader that checks a file comes with its schema and vectors.
 * Times are seconds from the performance's start.
 */

/** A note: when it starts, how long it lasts (seconds), and its pitch (MIDI; 60 is middle C). */
export type Note = readonly [start: number, length: number, midi: number];

/** A sung syllable: its letters, the vowel it is sung on (IPA), when, and where words and phrases end. */
export interface Syllable {
  text: string;
  vowel: string;
  start: number;
  end: number;
  wordEnd: boolean;
  /** The last syllable of a phrase: a breath may come after it, and the words on screen begin a new line. */
  phraseEnd: boolean;
  /** 0 none, 1 primary, 2 secondary. */
  stress?: number;
}

export interface Performer {
  id: string;
  notes: readonly Note[];
  /** A singer's words; empty for an instrument. */
  syllables: readonly Syllable[];
  seed?: number;
  stem?: { file: string; sha256: string };
}

export interface Part {
  id: string;
  label: string;
  kind: "singer" | "instrument";
  sound: string;
  performers: readonly Performer[];
  /** `[second, level]`, the level 0 to 1, 0.8 its usual loudness. */
  dynamics?: readonly (readonly [second: number, level: number])[];
}

export interface Timeline {
  beatsPerBar: number;
  barStarts: readonly number[];
  tempo: readonly (readonly [beat: number, second: number, secondsPerBeat: number])[];
}

export interface Performance {
  format: string;
  work: { id: string; title: string; composer: string; credits: readonly { role: string; title: string; license: string }[] };
  seconds: number;
  timeline: Timeline;
  parts: readonly Part[];
}

// ------------------------------------------------------------------ reading a performer at a moment

/** The index of the last item whose start is at or before `t` (items in order of start), or -1. */
export function lastAtOrBefore<T>(items: readonly T[], start: (x: T) => number, t: number): number {
  let lo = 0;
  let hi = items.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (start(items[mid]) <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Where the music is at `t`: the bar (from 1), the beat in it (from 1), and how far through that beat (0 to 1). */
export function beatAt(tl: Timeline, t: number): { bar: number; beat: number; phase: number } {
  const b = Math.max(0, lastAtOrBefore(tl.barStarts, (x) => x, t));
  const seg = tl.tempo[Math.max(0, lastAtOrBefore(tl.tempo, (x) => x[1], t))];
  const spb = seg[2];
  const since = Math.max(0, t - (tl.barStarts[b] ?? 0));
  const beats = since / spb;
  return { bar: b + 1, beat: Math.min(tl.beatsPerBar, Math.floor(beats) + 1), phase: beats - Math.floor(beats) };
}

/** What a performer is doing at `t`: the note sounding (or none), its syllable and vowel, and its breath. */
export interface Doing {
  /** The note sounding, or null in a rest. */
  note: Note | null;
  /** How far through it (0 to 1). */
  through: number;
  syllable: Syllable | null;
  /**
   * The breath before the next phrase, 0 to 1: rising through the last BREATH_S seconds of a rest that comes before a
   * note (a singer's chest and shoulders lift; a wind player's too), 0 while it sounds.
   */
  breath: number;
  /** Seconds to the next note's start, or Infinity after the last. */
  next: number;
}

/** How long before a note a breath is taken, at most (seconds). */
export const BREATH_S = 0.6;

export function doingAt(f: Performer, t: number): Doing {
  const i = lastAtOrBefore(f.notes, (n) => n[0], t);
  const n = i >= 0 ? f.notes[i] : null;
  const sounding = n && t < n[0] + n[1] ? n : null;
  const nextNote = f.notes[i + 1];
  const next = nextNote ? nextNote[0] - t : Infinity;
  const s = lastAtOrBefore(f.syllables, (x) => x.start, t);
  const syl = s >= 0 && t < f.syllables[s].end ? f.syllables[s] : null;
  const restLeft = sounding ? 0 : next;
  const breath = sounding || !Number.isFinite(restLeft) ? 0 : Math.max(0, Math.min(1, 1 - restLeft / BREATH_S));
  return { note: sounding, through: sounding ? (t - sounding[0]) / sounding[1] : 0, syllable: syl, breath, next };
}

/** Every note sounding at `t` (an instrument may hold several: a chord), looking back at most `within` seconds. */
export function soundingAt(f: Performer, t: number, within = 8): Note[] {
  const out: Note[] = [];
  for (let i = lastAtOrBefore(f.notes, (n) => n[0], t); i >= 0; i--) {
    const n = f.notes[i];
    if (n[0] < t - within) break;
    if (t < n[0] + n[1]) out.push(n);
  }
  return out;
}
