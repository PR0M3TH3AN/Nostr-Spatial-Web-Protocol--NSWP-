/**
 * A performance, as NSWP-18 describes it (protocol/18-performances.md): what agents perform from. Its shape and its
 * reader are @nswp/core's (`parsePerformance`); here, reading a performer at a moment.
 * Times are seconds from the performance's start.
 */

import type { Performance, PerformanceNote, PerformancePart, PerformancePerformer, PerformanceSyllable, PerformanceTimeline } from "@nswp/core";

// The shape is core's (`parsePerformance`, its schema and vectors): one for the reader and the performers.
export type { Performance };
export type Note = PerformanceNote;
export type Syllable = PerformanceSyllable;
export type Performer = PerformancePerformer;
export type Part = PerformancePart;
export type Timeline = PerformanceTimeline;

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

/**
 * Where the music is at `t`: the bar (from 1), the beat in it (from 1), and how far through that beat (0 to 1). A bar
 * has its own beats where the timeline gives each bar's (`barBeats`: an unmetered work's), else `beatsPerBar`.
 */
export function beatAt(tl: Timeline, t: number): { bar: number; beat: number; phase: number } {
  const seg = tl.tempo[Math.max(0, lastAtOrBefore(tl.tempo, (x) => x[1], t))];
  const spb = seg[2];
  // A timeline with no bars' starts (some of the archive's Messiah numbers give only a count of bars and the tempo
  // map): its bars counted from the tempo map's own beats, `beatsPerBar` to each. Counted from a single bar instead,
  // the beat stopped at the bar's last, and every singer swayed to one side on each beat for the whole work.
  if (!tl.barStarts.length && tl.beatsPerBar) {
    const at = seg[0] + Math.max(0, t - seg[1]) / spb;
    const whole = Math.floor(at + 1e-9);
    return { bar: Math.floor(whole / tl.beatsPerBar) + 1, beat: (whole % tl.beatsPerBar) + 1, phase: at - Math.floor(at) };
  }
  const b = Math.max(0, lastAtOrBefore(tl.barStarts, (x) => x, t));
  const since = Math.max(0, t - (tl.barStarts[b] ?? 0));
  const beats = since / spb;
  const own = tl.barBeats?.[b];
  // A bar of its own length counts its beats to the last begun in it (2.5 beats: 1, 2, 3); a metered bar as it always has.
  const beat = own !== undefined ? Math.min(Math.ceil(own), Math.floor(beats) + 1) : Math.min(tl.beatsPerBar ?? 1, Math.floor(beats) + 1);
  return { bar: b + 1, beat, phase: beats - Math.floor(beats) };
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
