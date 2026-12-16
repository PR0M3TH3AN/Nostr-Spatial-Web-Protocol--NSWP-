/**
 * A VOICE FOR EVERY AGENT, MADE AS IT IS NEEDED (D197). The owner: "what
 * would be the most flexable and dynamic way to do the voices? ... as
 * worlds get more complex and diolauge lines get multiplied by thousands
 * this Chimera generated voice will scale better".
 *
 * It does. The engine is about two megabytes whether a world has ten lines
 * or ten thousand; sound made ahead and shipped grows with lines times
 * voices, and a line a mind writes cannot be made ahead at all. So lines
 * are made in the tab, as they are needed, and everything else here is to
 * make that feel like no wait:
 *
 * - `say(who, text)`: the line is made a sentence at a time and said as
 *   soon as its first sentence is ready; made once, it is kept in the
 *   browser for the next time.
 * - `expect(who, lines)`: lines an agent is about to be able to say (the
 *   answers a conversation leads to, the steps of a scripted scene, a
 *   greeting as a visitor comes near) are made before they are wanted,
 *   behind whatever is being said now.
 * - A voice is data: a few numbers (pitch, pace, throat, roughness,
 *   breath). An agent's is the one a world gives it, else one drawn from
 *   its name, the same every time and unlike its neighbours'. Nothing is
 *   recorded for a new voice.
 * - Where the voice cannot speak (no engine in this page, no press yet),
 *   `fallback` is given the line: a beep, a caption, nothing.
 *
 * It keeps how long each listener waited for the first sound, so a world's
 * maker can see whether the foreseeing is working.
 *
 * It knows nothing of any world or game: who an agent is, is a string.
 *
 * Moved from nswp-agents' `src/embed/agent-voice.ts`. Changed on the way in: a line's mood cues ("[whispers] Over
 * here.") are taken out of what is said and shade how it is said (`mood.ts`, `moodDials`), and `hush` stops what is
 * being said (a conversation closed).
 */
import { colorOf, moodDials } from "./mood.js";
import { LOOKS, lookFor, type VoiceLook } from "./speaker.js";

/** What `say` and `expect` need of a speaker: `chimeraSpeaker` is one. */
export interface LineSpeaker {
  line(
    text: string,
    look: VoiceLook,
    where?: { pan: number; gain: number },
    on?: { started?: () => void },
  ): Promise<boolean>;
  ahead(texts: readonly string[], look: VoiceLook): void;
  /** Stops what is being said, and the rest of its line. */
  stop?(): void;
}

/** A voice as a world may give it: one of the named ones, or the numbers that differ from the one its name would draw. */
export type VoiceSpec = keyof typeof LOOKS | Partial<Omit<VoiceLook, "name">>;

/**
 * A voice drawn from a name (D197): one of the named bodies, moved a
 * little in pitch, pace and roughness by the name itself, so that a
 * hundred agents are a hundred voices and not five. The same name, the
 * same voice, on every visit and every visitor's machine.
 */
export function voiceByName(name: string): VoiceLook {
  const base = lookFor(name);
  // Three small numbers from the name, each between -1 and 1.
  const bit = (salt: number) => {
    let h = 2166136261 ^ salt;
    for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (((h >>> 0) % 2001) - 1000) / 1000;
  };
  return {
    ...base,
    name: `${base.name}~${name}`,
    pitch: Math.round(base.pitch * (1 + bit(1) * 0.08)),
    rate: +(base.rate * (1 + bit(2) * 0.05)).toFixed(3),
    roughness: +Math.max(0, Math.min(0.3, base.roughness + bit(3) * 0.04)).toFixed(3),
  };
}

/** The voice a spec means, for an agent of this name. */
export function voiceFrom(name: string, spec?: VoiceSpec): VoiceLook {
  if (!spec) return voiceByName(name);
  if (typeof spec === "string") return LOOKS[spec];
  return { ...voiceByName(name), ...spec, name: `custom~${name}` };
}

export interface VoiceStats {
  /** Lines said aloud, and lines handed to the fallback. */
  said: number;
  fellBack: number;
  /** Lines made before they were wanted. */
  foreseen: number;
  /** How long the last listeners waited for the first sound, milliseconds: the newest last, fifty at most. */
  waits: number[];
  /** The middle and the longest of those. */
  middle: number;
  longest: number;
}

export interface AgentVoice {
  /** Says a line as this agent, from where it is heard. True when it was said aloud. */
  say(who: string, text: string, where?: { pan: number; gain: number }): Promise<boolean>;
  /** Lines this agent may say soon: made ahead. */
  expect(who: string, lines: readonly string[]): void;
  /** Gives an agent its voice; without one it has the voice its name draws. */
  give(who: string, voice: VoiceSpec): void;
  voiceOf(who: string): VoiceLook;
  /** Stops whatever is being said now. */
  hush(): void;
  stats(): VoiceStats;
}

export function agentVoice(
  speaker: LineSpeaker,
  o: {
    voices?: Readonly<Record<string, VoiceSpec>>;
    /** Given a line that could not be said aloud. */
    fallback?: (who: string, text: string) => void;
    now?: () => number;
  } = {},
): AgentVoice {
  const now = o.now ?? (() => performance.now());
  const given = new Map<string, VoiceSpec>(Object.entries(o.voices ?? {}));
  const made = new Map<string, VoiceLook>();
  const waits: number[] = [];
  let said = 0,
    fellBack = 0,
    foreseen = 0;
  /**
   * What is said of a line, and how: its words without cues or emoji (those are shown, never said), in the agent's
   * voice shaded by its cues (a whisper softer, excitement quicker and higher). Its name is kept, so it waits behind
   * the same voice's other lines.
   */
  const colored = (who: string, text: string): { words: string; look: VoiceLook; louder: number } => {
    const c = colorOf(text);
    const base = voiceOf(who);
    if (!c.cues.length) return { words: c.words, look: base, louder: 1 };
    const d = moodDials(c.cues);
    return {
      words: c.words,
      look: { ...base, pitch: Math.round(base.pitch * d.pitch), rate: +Math.max(0.85, Math.min(1.35, base.rate * d.rate)).toFixed(3) },
      louder: d.volume,
    };
  };
  const voiceOf = (who: string) => {
    let v = made.get(who);
    if (!v) made.set(who, (v = voiceFrom(who, given.get(who))));
    return v;
  };
  return {
    voiceOf,
    give(who, voice) {
      given.set(who, voice);
      made.delete(who);
    },
    async say(who, text, where) {
      const asked = now();
      let ok = false;
      const { words, look, louder } = colored(who, text);
      const from = where ?? { pan: 0, gain: 1 };
      try {
        ok =
          !!words &&
          (await speaker.line(words, look, { pan: from.pan, gain: Math.min(1, from.gain * louder) }, {
            started: () => {
              waits.push(Math.round(now() - asked));
              if (waits.length > 50) waits.shift();
            },
          }));
      } catch {
        ok = false;
      }
      if (ok) said++;
      else {
        fellBack++;
        o.fallback?.(who, text);
      }
      return ok;
    },
    expect(who, lines) {
      const wanted = lines.map((l) => colored(who, l)).filter((l) => l.words);
      if (!wanted.length) return;
      foreseen += wanted.length;
      // Made in the voice each will be said in: a line's cues shade it.
      for (const l of wanted) speaker.ahead([l.words], l.look);
    },
    hush() {
      speaker.stop?.();
    },
    stats() {
      const sorted = [...waits].sort((a, b) => a - b);
      return {
        said,
        fellBack,
        foreseen,
        waits: [...waits],
        middle: sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0,
        longest: sorted.length ? sorted[sorted.length - 1] : 0,
      };
    },
  };
}
