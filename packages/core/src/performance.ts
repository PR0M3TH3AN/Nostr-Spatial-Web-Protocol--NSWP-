/**
 * A performance (protocol/18-performances.md, NSWP-18): what agents perform from. Each performer's own line, a
 * singer's words with the vowel each syllable is sung on, where the beats fall, how loud each part is. Times are
 * seconds from the performance's start. This reads one and says, in stable codes, what is wrong with it; a world's
 * performers (nswp-sdk/music) perform only one that reads.
 */
import { Collector, isPlainObject, type Result } from "./result.js";

/** This format's name and version, as a performance file says it. */
export const PERFORMANCE_FORMAT = "nswp-performance/0.1";
/** The name the agents' playground first wrote: read as this one, with a warning to rename it. */
export const PERFORMANCE_FORMAT_FIRST = "nswp-agents/performance/0.1";
/** The longest a performance may be, in seconds. */
export const PERFORMANCE_SECONDS_MOST = 4 * 3600;

/** A note: when it starts, how long it lasts (seconds), and its pitch (MIDI, 0 to 127; 60 is middle C). */
export type PerformanceNote = readonly [start: number, length: number, midi: number];

export interface PerformanceSyllable {
  text: string;
  /** The vowel it is sung on, in IPA. */
  vowel: string;
  start: number;
  end: number;
  wordEnd: boolean;
  phraseEnd: boolean;
  /** 0 none, 1 primary, 2 secondary. */
  stress?: number;
}

export interface PerformancePerformer {
  id: string;
  notes: readonly PerformanceNote[];
  syllables: readonly PerformanceSyllable[];
  seed?: number;
  stem?: { file: string; sha256: string };
  /**
   * The performer rests the whole work, and says so: no notes, and nothing missing. Without it, a performer with no notes
   * (or a singer with notes and no words) is taken for a fault (`unheardPerformers`, `nswp music check`).
   */
  rests?: true;
}

export interface PerformancePart {
  id: string;
  label: string;
  kind: "singer" | "instrument";
  sound: string;
  performers: readonly PerformancePerformer[];
  /** `[second, level]`, the level 0 to 1, 0.8 its usual loudness. */
  dynamics?: readonly (readonly [second: number, level: number])[];
}

export interface PerformanceTimeline {
  /** The beats in every bar, for a metered work; null for one with no fixed bar length, whose `barBeats` say. */
  beatsPerBar: number | null;
  /** Where each bar starts, in seconds from the work's start. */
  barStarts: readonly number[];
  /**
   * The beats in each bar, one to each of `barStarts`: an unmetered work's (plainchant's, a free recitative's), or a
   * metered work's whose bars aren't all as long. Left out, every bar has `beatsPerBar`.
   */
  barBeats?: readonly number[];
  tempo: readonly (readonly [beat: number, second: number, secondsPerBeat: number])[];
}

export interface Performance {
  format: string;
  work: { id: string; title: string; composer: string; credits: readonly { role: string; title: string; license: string }[] };
  seconds: number;
  timeline: PerformanceTimeline;
  parts: readonly PerformancePart[];
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === "string";
const KNOWN = {
  performance: ["format", "work", "seconds", "timeline", "parts"],
  part: ["id", "label", "kind", "sound", "performers", "dynamics"],
  performer: ["id", "notes", "syllables", "seed", "stem", "rests"],
  syllable: ["text", "vowel", "start", "end", "wordEnd", "phraseEnd", "stress"],
} as const;

/**
 * Reads a performance. Errors (it is not performed): not an object; a format it isn't; no length, or one past four
 * hours; no timeline to beat by (no tempo, or neither beats to a bar nor each bar's beats); no parts; a part that is neither a singer's nor an instrument's, or has no id; a
 * performer's id twice; a note out of order, with no length, or no pitch; a syllable with no words or out of time;
 * an instrument with syllables; a performer that says it rests and has notes. Warnings (it is performed as read): the first format name; a field this version
 * doesn't know; dynamics outside 0 to 1 or out of order (that point dropped); a stress that isn't 0, 1 or 2 (none).
 */
export function parsePerformance(input: unknown): Result<Performance> {
  const c = new Collector();
  if (!isPlainObject(input)) {
    c.error("performance_not_object", "", "A performance is a JSON object.");
    return c.result(null as never);
  }
  const unknown = (o: Record<string, unknown>, known: readonly string[], path: string) => {
    for (const k of Object.keys(o)) if (!known.includes(k)) c.warn("field_unknown", path ? `${path}.${k}` : k, `"${k}" is not a field of a performance this version knows; it is left as it is.`);
  };
  unknown(input, KNOWN.performance, "");
  const format = input.format;
  if (format === PERFORMANCE_FORMAT_FIRST) c.warn("format_first_name", "format", `"${PERFORMANCE_FORMAT_FIRST}" is this format's first name: say "${PERFORMANCE_FORMAT}".`);
  else if (format !== PERFORMANCE_FORMAT) c.error("format_unknown", "format", `A performance says "format": "${PERFORMANCE_FORMAT}".`);
  const seconds = input.seconds;
  if (!num(seconds) || seconds <= 0 || seconds > PERFORMANCE_SECONDS_MOST) c.error("seconds_invalid", "seconds", "Its length is a number of seconds, more than 0 and at most four hours.");
  const w = isPlainObject(input.work) ? input.work : {};
  const credits = Array.isArray(w.credits) ? w.credits.filter(isPlainObject).map((x) => ({ role: str(x.role) ? x.role : "", title: str(x.title) ? x.title : "", license: str(x.license) ? x.license : "" })) : [];
  const work = { id: str(w.id) ? w.id : "", title: str(w.title) ? w.title : "", composer: str(w.composer) ? w.composer : "", credits };
  const tl = isPlainObject(input.timeline) ? input.timeline : null;
  const tempo = tl && Array.isArray(tl.tempo) ? tl.tempo.filter((x): x is [number, number, number] => Array.isArray(x) && x.length === 3 && x.every(num) && x[2] > 0) : [];
  const barStarts = tl && Array.isArray(tl.barStarts) ? tl.barStarts.filter(num) : [];
  // Each bar's beats, where given: one to each bar, each more than 0, the bars' starts in order.
  const beatsIn = tl && Array.isArray(tl.barBeats) ? tl.barBeats : null;
  const barBeats = beatsIn && beatsIn.length === barStarts.length && beatsIn.every((b) => num(b) && b > 0) && barStarts.every((x, i) => i === 0 || x > barStarts[i - 1]!) ? (beatsIn as number[]) : null;
  const metered = tl !== null && num(tl.beatsPerBar) && tl.beatsPerBar > 0;
  if (!tl || !tempo.length || (beatsIn !== null && !barBeats) || (!metered && !(tl.beatsPerBar === null && barBeats)))
    c.error("timeline_invalid", "timeline", "A timeline gives its bars' starts, at least one tempo: [beat, second, secondsPerBeat], and beatsPerBar; or, with no fixed bar length, beatsPerBar null and barBeats, the beats in each bar, one to each start, each more than 0.");
  const timeline: PerformanceTimeline = { beatsPerBar: metered ? (tl.beatsPerBar as number) : tl?.beatsPerBar === null ? null : 0, barStarts, ...(barBeats ? { barBeats } : {}), tempo };
  const partsIn = Array.isArray(input.parts) ? input.parts : [];
  if (!partsIn.length) c.error("parts_missing", "parts", "A performance has at least one part.");
  const ids = new Set<string>();
  const parts: PerformancePart[] = partsIn.map((p, i) => {
    const pp = `parts.${i}`;
    const o = isPlainObject(p) ? p : {};
    unknown(o, KNOWN.part, pp);
    if (!str(o.id) || !o.id) c.error("part_id_missing", `${pp}.id`, "Each part has an id.");
    const kind = o.kind === "singer" || o.kind === "instrument" ? o.kind : null;
    if (!kind) c.error("part_kind_invalid", `${pp}.kind`, 'A part\'s kind is "singer" or "instrument".');
    const performers = (Array.isArray(o.performers) ? o.performers : []).map((f, j) => {
      const fp = `${pp}.performers.${j}`;
      const fo = isPlainObject(f) ? f : {};
      unknown(fo, KNOWN.performer, fp);
      const id = str(fo.id) ? fo.id : "";
      if (ids.has(id)) c.error("performer_id_duplicate", `${fp}.id`, `"${id}" performs twice: each performer's id is its own in the work.`);
      ids.add(id);
      const notes: PerformanceNote[] = [];
      let last = -Infinity;
      for (const [k, n] of (Array.isArray(fo.notes) ? fo.notes : []).entries()) {
        const ok = Array.isArray(n) && n.length === 3 && num(n[0]) && num(n[1]) && num(n[2]) && n[1] > 0 && Number.isInteger(n[2]) && n[2] >= 0 && n[2] <= 127 && n[0] >= last - 1e-6;
        if (!ok) {
          c.error("note_invalid", `${fp}.notes.${k}`, "A note is [start, length, pitch]: in order of start, a length more than 0, a pitch 0 to 127 (a singer's notes one after another).");
          break;
        }
        notes.push([n[0], n[1], n[2]]);
        // A singer sings one note at a time; an instrument may sound several at once (a chord).
        last = kind === "singer" ? n[0] + n[1] : n[0];
      }
      const syllables: PerformanceSyllable[] = [];
      const sylIn = Array.isArray(fo.syllables) ? fo.syllables : [];
      if (kind === "instrument" && sylIn.length) c.error("instrument_syllables", `${fp}.syllables`, "An instrument sings no words: its syllables are empty.");
      let sylLast = -Infinity;
      for (const [k, s] of sylIn.entries()) {
        const sp = `${fp}.syllables.${k}`;
        const so = isPlainObject(s) ? s : {};
        unknown(so, KNOWN.syllable, sp);
        if (!str(so.text) || !str(so.vowel) || !num(so.start) || !num(so.end) || so.end < so.start || so.start < sylLast - 1e-6) {
          c.error("syllable_invalid", sp, "A syllable has its text and vowel, and a start and an end in order, each after the last.");
          break;
        }
        sylLast = so.start;
        const stress = so.stress === undefined ? undefined : so.stress === 0 || so.stress === 1 || so.stress === 2 ? so.stress : (c.warn("stress_invalid", `${sp}.stress`, "A stress is 0, 1 or 2: read as none."), 0);
        syllables.push({ text: so.text, vowel: so.vowel, start: so.start, end: so.end, wordEnd: so.wordEnd === true, phraseEnd: so.phraseEnd === true, ...(stress !== undefined ? { stress } : {}) });
      }
      const seed = num(fo.seed) ? fo.seed : undefined;
      const stem = isPlainObject(fo.stem) && str(fo.stem.file) && str(fo.stem.sha256) ? { file: fo.stem.file, sha256: fo.stem.sha256 } : undefined;
      // Resting the whole work is said as `true`, and only by a performer with no notes.
      if (fo.rests !== undefined && fo.rests !== true) c.warn("rests_invalid", `${fp}.rests`, "A performer that rests the whole work says \"rests\": true: read as not resting.");
      const rests = fo.rests === true;
      if (rests && Array.isArray(fo.notes) && fo.notes.length) c.error("rests_with_notes", `${fp}.rests`, "A performer that rests the whole work has no notes.");
      return { id, notes, syllables, ...(seed !== undefined ? { seed } : {}), ...(stem ? { stem } : {}), ...(rests ? { rests: true as const } : {}) };
    });
    let dynamics: [number, number][] | undefined;
    if (o.dynamics !== undefined) {
      dynamics = [];
      let t = -Infinity;
      for (const [k, d] of (Array.isArray(o.dynamics) ? o.dynamics : []).entries()) {
        if (!Array.isArray(d) || d.length !== 2 || !num(d[0]) || !num(d[1]) || d[1] < 0 || d[1] > 1 || d[0] < t) {
          c.warn("dynamics_invalid", `${pp}.dynamics.${k}`, "A dynamics point is [second, level], in order, the level 0 to 1: this one is dropped.");
          continue;
        }
        t = d[0];
        dynamics.push([d[0], d[1]]);
      }
    }
    return { id: str(o.id) ? o.id : "", label: str(o.label) ? o.label : "", kind: kind ?? "singer", sound: str(o.sound) ? o.sound : "", performers, ...(dynamics ? { dynamics } : {}) };
  });
  return c.result({ format: PERFORMANCE_FORMAT, work, seconds: num(seconds) ? seconds : 0, timeline, parts });
}

/**
 * The performers of a performance nobody would hear or see perform, where nothing says they rest
 * (docs/backlog/music-check-refuses-silent-singers.md: three of the Cathedral's carols went live with every singer at no
 * notes and no syllables; they sang from their served parts, and no face ever moved): a performer with no notes, and a
 * singer with notes and no words. A performer that rests the whole work says `"rests": true`, and isn't one.
 */
export function unheardPerformers(perf: Performance): { part: string; performer: string; why: "no_notes" | "no_syllables" }[] {
  const out: { part: string; performer: string; why: "no_notes" | "no_syllables" }[] = [];
  for (const part of perf.parts) {
    for (const f of part.performers) {
      if (f.rests) continue;
      if (!f.notes.length) out.push({ part: part.id, performer: f.id, why: "no_notes" });
      else if (part.kind === "singer" && !f.syllables.length) out.push({ part: part.id, performer: f.id, why: "no_syllables" });
    }
  }
  return out;
}
