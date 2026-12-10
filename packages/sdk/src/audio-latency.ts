import { cleanSoundNudge } from "@nswp/core";

/**
 * How long a sound takes from where it is scheduled (`currentTime`) to the visitor's ears: what the browser says, the
 * graph's own block (`baseLatency`) and the way out to the speakers or headphones (`outputLatency`: Bluetooth's is
 * often 150 to 250 ms), and the visitor's own nudge on top (`soundNudge`). Anything drawn to go with a sound (a
 * singer's mouth, a hand on a key, the word being sung) shows where the sound is by `currentTime` less this, so it is
 * seen as it is heard. 0 where there is no context, never less than 0 and never more than `LATENCY_MOST_S`.
 */
export const LATENCY_MOST_S = 1;

/** What the browser says alone, without the visitor's nudge: for saying the two apart. */
export function saidLatency(ctx: BaseAudioContext | null | undefined): number {
  const c = ctx as (BaseAudioContext & { baseLatency?: number; outputLatency?: number }) | null | undefined;
  if (!c) return 0;
  const part = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
  return Math.min(LATENCY_MOST_S, part(c.baseLatency) + part(c.outputLatency));
}

export function heardLatency(ctx: BaseAudioContext | null | undefined): number {
  if (!ctx) return 0;
  return Math.min(LATENCY_MOST_S, Math.max(0, saidLatency(ctx) + nudgeMs / 1000));
}

/**
 * "Sound comes late? Nudge" (core's `SOUND_NUDGE`): what the visitor says their sound takes beyond what their browser
 * says, in milliseconds, for a browser that says too little (Bluetooth headphones, often). One for the page: the kit's
 * Sound row sets it from the visitor's own setting (`createSounds`), and every performer's figures wait for it.
 */
let nudgeMs = 0;

export function setSoundNudge(ms: number): void {
  nudgeMs = cleanSoundNudge(ms) ?? 0;
}

export function soundNudge(): number {
  return nudgeMs;
}
