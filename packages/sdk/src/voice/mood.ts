/**
 * Feeling in what a character says, one way for every voice (D88; moved from nswp-agents' `src/mood.ts`, its
 * instructions for minds and its list of ElevenLabs models left there).
 *
 * A model writes a cue in square brackets before the words it colours:
 * "[laughs] You found me." The cues are a short list taken from ElevenLabs'
 * own audio tags (Eleven v3 and v4), so a voice that reads them is handed
 * them as they are. Every other voice is handed the words alone, and may
 * take what the cue means as a few dials (faster, higher, softer). A body
 * that speaks in sounds (a dog) takes its sounds from them.
 *
 * Only the cues on the list pass. A bracket a model makes up is dropped, so
 * nothing it writes can ask a voice for a sound effect no one chose
 * ("[explosion]"). The list is fixed here, whatever a model or a world
 * asks: a world's own set of sounds answers these cues and never adds one.
 */

/** How a cue colours what follows it: a feeling, a way of speaking, or a sound made instead of words. */
/** One emoji, as a person sees one: joined sequences, skin tones and flags whole (nswp-agents' designation.ts). */
const EMOJI_SOURCE =
  "(?:\\p{Regional_Indicator}{2}|(?:\\p{Extended_Pictographic}|[#*0-9]\\uFE0F?\\u20E3)(?:\\p{Emoji_Modifier}|\\uFE0F)?(?:\\u200D\\p{Extended_Pictographic}(?:\\p{Emoji_Modifier}|\\uFE0F)?)*)";
const ONE_EMOJI = new RegExp(`^${EMOJI_SOURCE}$`, "u");
/** Whether this is one emoji with emoji presentation: not ©, ™ or a bare digit. */
function isOneEmoji(s: string): boolean {
  if (!ONE_EMOJI.test(s)) return false;
  const first = String.fromCodePoint(s.codePointAt(0)!);
  return /\p{Emoji_Presentation}/u.test(first) || s.includes(String.fromCharCode(0xfe0f)) || /\p{Regional_Indicator}/u.test(first);
}
/** Every emoji in a text, each as a person sees one. */
export function emojiIn(text: string): string[] {
  return [...text.matchAll(new RegExp(EMOJI_SOURCE, "gu"))].map((m) => m[0]).filter(isOneEmoji);
}

export type CueKind = "feeling" | "delivery" | "sound";

/** The cues, each with what it does to a voice that cannot read it. */
export const CUES: Readonly<
  Record<
    string,
    {
      kind: CueKind;
      /** Times the pace. */
      rate: number;
      /** Times the pitch. */
      pitch: number;
      /** Times the loudness. */
      volume: number;
    }
  >
> = {
  // Feelings.
  happy: { kind: "feeling", rate: 1.05, pitch: 1.06, volume: 1 },
  excited: { kind: "feeling", rate: 1.15, pitch: 1.12, volume: 1.1 },
  sad: { kind: "feeling", rate: 0.88, pitch: 0.92, volume: 0.85 },
  angry: { kind: "feeling", rate: 1.08, pitch: 0.95, volume: 1.2 },
  curious: { kind: "feeling", rate: 1, pitch: 1.05, volume: 1 },
  surprised: { kind: "feeling", rate: 1.1, pitch: 1.15, volume: 1.1 },
  thoughtful: { kind: "feeling", rate: 0.9, pitch: 0.98, volume: 0.95 },
  nervous: { kind: "feeling", rate: 1.1, pitch: 1.04, volume: 0.9 },
  annoyed: { kind: "feeling", rate: 1.05, pitch: 0.97, volume: 1.1 },
  sarcastic: { kind: "feeling", rate: 0.95, pitch: 1, volume: 1 },
  mischievously: { kind: "feeling", rate: 1, pitch: 1.04, volume: 0.95 },
  // Ways of speaking.
  whispers: { kind: "delivery", rate: 0.95, pitch: 1, volume: 0.5 },
  shouting: { kind: "delivery", rate: 1.05, pitch: 1.08, volume: 1.4 },
  // Sounds made instead of words.
  laughs: { kind: "sound", rate: 1.05, pitch: 1.05, volume: 1 },
  chuckles: { kind: "sound", rate: 1, pitch: 1.02, volume: 1 },
  giggles: { kind: "sound", rate: 1.05, pitch: 1.1, volume: 1 },
  sighs: { kind: "sound", rate: 0.9, pitch: 0.95, volume: 0.9 },
  gasps: { kind: "sound", rate: 1.1, pitch: 1.1, volume: 1 },
  crying: { kind: "sound", rate: 0.85, pitch: 0.95, volume: 0.9 },
  snorts: { kind: "sound", rate: 1, pitch: 1, volume: 1 },
  pauses: { kind: "sound", rate: 1, pitch: 1, volume: 1 },
};

/** Words a model may write for a cue on the list: "whisper" is "whispers". */
const SAME: Readonly<Record<string, string>> = {
  whisper: "whispers",
  whispering: "whispers",
  shouts: "shouting",
  laugh: "laughs",
  laughing: "laughs",
  chuckle: "chuckles",
  giggle: "giggles",
  sigh: "sighs",
  gasp: "gasps",
  cries: "crying",
  snort: "snorts",
  pause: "pauses",
  "short pause": "pauses",
  "long pause": "pauses",
};

const BRACKET = /\[([a-zA-Z][a-zA-Z '-]{0,30})\](?!\()/g;

/** The cue a bracket names, if it is on the list. */
export function cueOf(word: string): string | null {
  const w = word.trim().toLowerCase();
  const name = SAME[w] ?? w;
  return name in CUES ? name : null;
}

/** A line as a model wrote it, in the order its cues and words come. */
export interface Colored {
  /** The words alone, cues taken out. */
  words: string;
  /** The cues on the list, in order. */
  cues: string[];
  /** The text with only listed cues kept, each as "[name]": for a voice that reads them. */
  tagged: string;
  /** The emoji it wrote, in order, at most one a sentence: shown on a face screen, never said (D129). */
  faces: string[];
}

/** Reads a line's cues: those on the list kept, the rest dropped. */
export function colorOf(text: string): Colored {
  const cues: string[] = [];
  // Emoji are taken out first, at most one kept a sentence: no voice reads
  // them aloud (D129).
  const faces: string[] = [];
  let unfaced = "";
  for (const part of text.split(/(?<=[.!?])\s+/)) {
    const found = emojiIn(part);
    if (found[0]) faces.push(found[0]);
    let rest = part;
    for (const e of found) rest = rest.replace(e, "");
    unfaced += (unfaced ? " " : "") + rest;
  }
  const tagged = unfaced.replace(BRACKET, (_, word: string) => {
    const cue = cueOf(word);
    if (!cue) return "";
    cues.push(cue);
    return `[${cue}]`;
  });
  const words = tagged
    .replace(BRACKET, "")
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return {
    words,
    cues,
    tagged: tagged
      .replace(/\s+([,.!?;:])/g, "$1")
      .replace(/\s+/g, " ")
      .trim(),
    faces,
  };
}

/**
 * The face a line shows (D129): the first emoji it wrote, else its last
 * feeling or sound cue (the face ids are the cue names), else none. A
 * pause shows no face of its own.
 */
export function faceOf(c: Pick<Colored, "faces" | "cues">): string | null {
  if (c.faces[0]) return c.faces[0];
  const cue = [...c.cues]
    .reverse()
    .find((x) => CUES[x]?.kind !== "delivery" && x !== "pauses");
  return cue ?? c.cues.find((x) => CUES[x]?.kind === "delivery") ?? null;
}

/** The dials a line's cues set for a voice that cannot read them: each a product, kept modest. */
export function moodDials(cues: readonly string[]): {
  rate: number;
  pitch: number;
  volume: number;
} {
  let rate = 1;
  let pitch = 1;
  let volume = 1;
  for (const c of cues) {
    const d = CUES[c];
    if (!d) continue;
    rate *= d.rate;
    pitch *= d.pitch;
    volume *= d.volume;
  }
  const keep = (v: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, v));
  return {
    rate: keep(rate, 0.75, 1.35),
    pitch: keep(pitch, 0.8, 1.3),
    volume: keep(volume, 0.4, 1.5),
  };
}
