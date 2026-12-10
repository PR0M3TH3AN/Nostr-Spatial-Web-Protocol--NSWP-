/**
 * A STAND-IN VOICE for each singer (the owner: "stems now, live later"): until a work's stems are rendered by
 * the archive's own Chimera, each singer is heard through a small formant voice in the page's Web Audio, singing its
 * own notes on its own vowels, from where it stands. It is cheap (an oscillator, three filters, a gain and a panner a
 * singer) and plainly a stand-in: a stem, when there is one, takes its place with nothing else changing.
 *
 * The schedule (which pitch and vowel, when) is pure and tested; `StandInVoice` only plays it.
 */
import type { Performer } from "./music-performance.js";
import { ACOUSTICS, placeInRoom, type Acoustics } from "./music-acoustics.js";

/** A vowel's first three formants (Hz), for an adult male voice; a higher voice scales them (`FORMANT_SCALE`). */
export const FORMANTS: Record<string, readonly [number, number, number]> = {
  i: [270, 2290, 3010],
  ɪ: [390, 1990, 2550],
  e: [400, 2000, 2600],
  ɛ: [530, 1840, 2480],
  æ: [660, 1720, 2410],
  a: [730, 1090, 2440],
  ɑ: [730, 1090, 2440],
  ɒ: [600, 900, 2400],
  ɔ: [570, 840, 2410],
  o: [450, 800, 2600],
  ʊ: [440, 1020, 2240],
  u: [300, 870, 2240],
  ʌ: [640, 1190, 2390],
  ə: [500, 1500, 2500],
  ɜ: [490, 1350, 1690],
};
/** By part: sopranos and altos' formants sit higher than tenors' and basses'. */
export const FORMANT_SCALE: Record<string, number> = { S: 1.2, A: 1.12, T: 1.04, B: 1 };

/** A vowel's formants: its first letter that has some; ə where none does. */
export function formantsOf(ipa: string, scale = 1): [number, number, number] {
  for (const ch of ipa) {
    const f = FORMANTS[ch];
    if (f) return [f[0] * scale, f[1] * scale, f[2] * scale];
  }
  const f = FORMANTS.ə;
  return [f[0] * scale, f[1] * scale, f[2] * scale];
}

export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export interface SungNote {
  start: number;
  end: number;
  hz: number;
  formants: [number, number, number];
}

/** What a singer sings, from `from` seconds on: each note with its pitch and the formants of the vowel it is on. */
export function sungNotes(f: Performer, scale = 1, from = 0): SungNote[] {
  const out: SungNote[] = [];
  let s = 0;
  for (const [start, len, midi] of f.notes) {
    if (start + len <= from) continue;
    while (s + 1 < f.syllables.length && f.syllables[s + 1].start <= start + 1e-6) s++;
    const syl = f.syllables[s];
    out.push({ start, end: start + len, hz: midiHz(midi), formants: formantsOf(syl?.vowel ?? "ə", scale) });
  }
  return out;
}

/** How fast a note comes in and goes (seconds), and how loud a stand-in voice is at most. */
const ATTACK = 0.06;
const RELEASE = 0.12;
const LEVEL = 0.07;

/**
 * One singer's stand-in, in the page's audio: plays `notes` from `startAt` (the audio clock's time the performance's
 * second 0 falls at), at the position given, heard from the listener's place (a headset's in VR).
 */
export class StandInVoice {
  readonly panner: PannerNode;
  private readonly osc: OscillatorNode;
  private readonly gain: GainNode;
  private readonly bands: BiquadFilterNode[];

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, o: { hrtf?: boolean; room?: Acoustics } = {}) {
    this.osc = ctx.createOscillator();
    this.osc.type = "sawtooth";
    // A little vibrato, as a singer has.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5 + Math.random() * 0.6;
    const depth = ctx.createGain();
    depth.gain.value = 3;
    lfo.connect(depth).connect(this.osc.detune);
    lfo.start();
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.panner = ctx.createPanner();
    this.panner.panningModel = o.hrtf === false ? "equalpower" : "HRTF";
    // As far as the room carries a voice (`acoustics.ts`).
    placeInRoom(this.panner, o.room ?? ACOUSTICS.open);
    this.bands = [0, 1, 2].map((i) => {
      const b = ctx.createBiquadFilter();
      b.type = "bandpass";
      b.Q.value = [6, 9, 12][i];
      this.osc.connect(b);
      const g = ctx.createGain();
      g.gain.value = [1, 0.5, 0.25][i];
      b.connect(g).connect(this.gain);
      return b;
    });
    this.gain.connect(this.panner).connect(out);
    this.osc.start();
  }

  at(x: number, y: number, z: number): void {
    this.panner.positionX.value = x;
    this.panner.positionY.value = y;
    this.panner.positionZ.value = z;
  }

  /** Schedules each note: its pitch, its vowel's formants, its gain in and out. Notes already past are left out. */
  play(notes: readonly SungNote[], startAt: number): void {
    const now = this.ctx.currentTime;
    for (const n of notes) {
      const t0 = startAt + n.start;
      const t1 = startAt + n.end;
      if (t1 <= now) continue;
      const s = Math.max(now, t0);
      this.osc.frequency.setValueAtTime(n.hz, s);
      n.formants.forEach((f, i) => this.bands[i].frequency.setValueAtTime(f, s));
      this.gain.gain.setValueAtTime(0, s);
      this.gain.gain.linearRampToValueAtTime(LEVEL, Math.min(t1, s + ATTACK));
      this.gain.gain.setValueAtTime(LEVEL, Math.max(s + ATTACK, t1 - RELEASE));
      this.gain.gain.linearRampToValueAtTime(0, t1);
    }
  }

  /** Silent at once, and every scheduled note dropped. */
  stop(): void {
    const t = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(0, t);
    this.osc.frequency.cancelScheduledValues(t);
    for (const b of this.bands) b.frequency.cancelScheduledValues(t);
  }

  dispose(): void {
    this.stop();
    this.osc.stop();
    this.panner.disconnect();
  }
}
