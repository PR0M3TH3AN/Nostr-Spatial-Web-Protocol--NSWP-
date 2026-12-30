import type { SpeechLine } from "nswp-sdk/three";
import type { Speaking } from "./story-play.js";

/** The one player of the ranger's radio (ranger-radio.ts), lent to a scene. It stops by itself when something else speaks. */
export interface Player {
  speak(line: SpeechLine, next: SpeechLine | undefined, speaker: { output: AudioNode; speaking(seconds: number): void }): Promise<string>;
  stop(): void;
  readonly speaking: boolean;
}
/** Seconds: a line that began longer ago than this isn't spoken any more, and how far a voice may reach into the next. */
const late = 0.5, over = 0.25;

/**
 * The voices of a scene. Words come on time without them. A voice that isn't ready goes unheard when it no longer fits. Only the first one is waited for (story-play.ts).
 */
export class StoryVoice {
  private now = "";
  /** Asked for ahead, and whether it is there: a voice that can't be made is waited for by nobody. */
  private readonly made = new Map<string, boolean>();
  private busy = false;
  constructor(
    private readonly player: Player,
    /** Where the voice comes from, and an output nobody hears. */
    private readonly outputs: { here: AudioNode; nowhere: AudioNode },
    private readonly voiceOf: (character: number) => SpeechLine["voice"] | undefined,
  ) {}
  private line(by: number, text: string): SpeechLine | undefined {
    const voice = this.voiceOf(by);
    return voice && { text, voice, mood: "neutral" };
  }
  /** The first voice takes the longest. It is made while somebody comes nearer, and kept. */
  prepare(by: number, text: string) {
    const line = this.line(by, text), key = by + "\n" + text;
    if (!line || this.now || this.busy || this.player.speaking || this.made.has(key)) return;
    this.made.set(key, false);
    this.busy = true;
    void this.player.speak(line, undefined, { output: this.outputs.nowhere, speaking: (s) => { if (s && this.busy) this.player.stop(); if (s) this.made.set(key, true); } })
      .catch(() => {}).then(() => { this.busy = false; this.made.set(key, true); });
  }
  asked(by: number, text: string) { return this.made.has(by + "\n" + text); }
  /** It can be heard at once, or there is none to wait for. */
  ready(by: number, text: string) { return !this.voiceOf(by) || !!this.made.get(by + "\n" + text); }
  /** What is said now, for how long already, and what comes next. */
  say(s: Speaking | undefined, run: number, next?: { by: number; text: string }) {
    const key = s ? [s.scene, run, s.index].join() : "";
    if (key === this.now) return;
    const spoke = !!this.now;
    this.now = key;
    const line = s && this.line(s.line.by, s.line.text);
    if (!s || !line || s.at > late) { if (spoke) this.player.stop(); return; }
    this.busy = false;
    const from = performance.now() - 1000 * s.at;
    void this.player.speak(line, next && this.line(next.by, next.text), {
      output: this.outputs.here,
      // It is asked as it starts, before anything is heard.
      speaking: (seconds) => { if (seconds && this.now === key && (performance.now() - from) / 1000 + seconds > s.lasts + over) this.player.stop(); },
    }).catch(() => {});
  }
  stop() { this.say(undefined, 0); }
}
