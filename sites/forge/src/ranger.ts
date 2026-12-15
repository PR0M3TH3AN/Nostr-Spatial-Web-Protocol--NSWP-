import { checkLine, speechVoice, voiceRanges, type SpeechVoice } from "../../../packages/sdk/src/chimera-profile.js";

export type Ranger = { voice: SpeechVoice; greeting: string };
export const rangerPresets = {
  feminine: { engine: "chimera-60ae9f9", language: "en", shape: 90, pitch: 175, pace: 96, breath: 8, roughness: 2 },
  masculine: { engine: "chimera-60ae9f9", language: "en", shape: 10, pitch: 117, pace: 98, breath: 6, roughness: 6 },
} satisfies Record<string, SpeechVoice>;
export const newRanger = (): Ranger => ({
  greeting: "Welcome to the spring. Refill your air at the station.",
  voice: { ...rangerPresets.feminine },
});
export function readRanger(v: Ranger): Ranger {
  if (!v || Object.keys(v).some((k) => k !== "voice" && k !== "greeting")) throw Error("Unknown ranger settings");
  const line = checkLine({ voice: v.voice, text: v.greeting, mood: "neutral" });
  return { voice: line.voice, greeting: line.text };
}

export type Dial = keyof typeof voiceRanges;
export const dials: Record<Dial, [string, number, number, number]> = {
  shape: ["Vocal shape", ...voiceRanges.shape, 10],
  pitch: ["Pitch · Hz", ...voiceRanges.pitch, 5],
  pace: ["Pace · %", ...voiceRanges.pace, 5],
  breath: ["Breath", ...voiceRanges.breath, 2],
  roughness: ["Roughness", ...voiceRanges.roughness, 2],
};
export function shuffleVoice(v: SpeechVoice, locked: ReadonlySet<Dial>, random = Math.random) {
  const next = { ...v };
  for (const key of Object.keys(dials) as Dial[]) {
    const [, min, max] = dials[key];
    if (!locked.has(key)) next[key] = min + Math.floor(random() * (max - min + 1));
  }
  return speechVoice(next);
}
export class RangerRadio {
  greeted = false;
  warned = false;
  approach(near: boolean) {
    if (!near || this.greeted) return false;
    this.greeted = true;
    return true;
  }
  low(air: number, diving: boolean) {
    if (!diving || air > 25 || this.warned) return false;
    this.warned = true;
    return true;
  }
  refill(ok: boolean) {
    if (ok) this.warned = false;
    return ok ? "Tank full. Look for the ridge trail." : undefined;
  }
}
