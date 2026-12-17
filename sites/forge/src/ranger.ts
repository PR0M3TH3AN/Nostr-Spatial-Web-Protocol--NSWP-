import { checkLine, speechVoice, voiceRanges, type SpeechVoice } from "../../../packages/sdk/src/chimera-profile.js";

import { readGraph, type Beat } from "./station-graph.js";

export type StationActor = {
  dialogue?: Beat[];
  id: string;
  name: string;
  station: string;
  trail?: number;
  directions: string;
};
export const stationLines = {
  low: "Low air. Surface now!",
  filled: "Tank full. Look for the ridge trail.",
  far: "Move within three meters of an air station",
  submerged: "Surface to refill",
  full: "Tank full",
  empty: "No filters left",
};
export type StationLine = keyof typeof stationLines;
export type Ranger = {
  responses?: Partial<Record<StationLine, string>>;
  voice: SpeechVoice;
  greeting: string;
  actor?: StationActor;
};
export function stationActor(id: string, station: string): StationActor {
  return { id, station, name: "Mira", directions: "Follow the stone path up the bank. The ridge is on your left." };
}
export const rangerPresets = {
  feminine: { engine: "chimera-60ae9f9", language: "en", shape: 90, pitch: 175, pace: 96, breath: 8, roughness: 2 },
  masculine: { engine: "chimera-60ae9f9", language: "en", shape: 10, pitch: 117, pace: 98, breath: 6, roughness: 6 },
} satisfies Record<string, SpeechVoice>;
export const newRanger = (): Ranger => ({
  greeting: "Welcome to the spring. Refill your air at the station.",
  voice: { ...rangerPresets.feminine },
});
export function readRanger(v: Ranger): Ranger {
  if (!v || Object.keys(v).some((k) => k !== "voice" && k !== "greeting" && k !== "actor" && k !== "responses"))
    throw Error("Unknown ranger settings");
  const line = checkLine({ voice: v.voice, text: v.greeting, mood: "neutral" });
  const r: Ranger = { voice: line.voice, greeting: line.text };
  if (v.responses !== undefined) {
    if (!v.responses || typeof v.responses !== "object" || Array.isArray(v.responses))
      throw Error("Invalid station responses.");
    for (const k of Object.keys(v.responses) as StationLine[]) {
      if (!Object.hasOwn(stationLines, k)) throw Error("Unknown station response.");
      (r.responses ??= {})[k] = checkLine({ ...line, text: v.responses[k]! }).text;
    }
  }
  if (v.actor !== undefined) {
    const a = v.actor;
    const validId = (id: unknown) => typeof id === "string" && /^[0-9a-f]{12}$/.test(id);
    if (
      !a ||
      Object.keys(a).some((k) => !["id", "name", "station", "trail", "directions", "dialogue"].includes(k)) ||
      !validId(a.id) ||
      !validId(a.station) ||
      typeof a.name !== "string" ||
      !a.name.trim() ||
      a.name.length > 24 ||
      /[\x00-\x1f<>]/.test(a.name) ||
      (a.trail !== undefined && (!Number.isInteger(a.trail) || a.trail < 1 || a.trail > 16))
    )
      throw Error("Invalid station actor");
    const directions = checkLine({ ...line, text: a.directions }).text;
    r.actor = {
      id: a.id,
      name: a.name.trim(),
      station: a.station,
      directions,
      ...(a.dialogue === undefined ? {} : { dialogue: readGraph(a.dialogue, line.voice) }),
      ...(a.trail === undefined ? {} : { trail: a.trail }),
    };
  }
  return r;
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
  refill(ok: boolean, profile?: Ranger, reason?: StationLine) {
    if (ok) this.warned = false;
    const id = ok ? "filled" : reason;
    return id ? (profile?.responses?.[id] ?? stationLines[id]) : undefined;
  }
}
