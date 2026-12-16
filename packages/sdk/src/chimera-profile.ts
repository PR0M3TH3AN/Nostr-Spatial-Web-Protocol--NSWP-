export type SpeechVoice = {
  engine: "chimera-60ae9f9";
  language: "en";
  pitch: number;
  pace: number;
  shape: number;
  breath: number;
  roughness: number;
};
export type SpeechLine = { text: string; voice: SpeechVoice; mood: "neutral" | "urgent" };
export const voiceRanges = {
  pitch: [85, 240],
  pace: [80, 125],
  shape: [0, 100],
  breath: [0, 35],
  roughness: [0, 25],
} as const;
export function speechVoice(value: unknown): SpeechVoice {
  const v = value as SpeechVoice;
  if (
    v?.engine !== "chimera-60ae9f9" ||
    v.language !== "en" ||
    Object.keys(v).some((k) => k !== "engine" && k !== "language" && !Object.hasOwn(voiceRanges, k))
  )
    throw Error("Unknown voice profile");
  for (const k of Object.keys(voiceRanges) as (keyof typeof voiceRanges)[]) {
    const [min, max] = voiceRanges[k];
    if (!Number.isInteger(v[k]) || v[k] < min || v[k] > max) throw Error("Invalid voice " + k);
  }
  return {
    engine: v.engine,
    language: v.language,
    pitch: v.pitch,
    pace: v.pace,
    shape: v.shape,
    breath: v.breath,
    roughness: v.roughness,
  };
}
export function checkLine(line: SpeechLine): SpeechLine {
  if (
    typeof line.text !== "string" ||
    line.text.length > 120 ||
    !/[a-z]/i.test(line.text) ||
    /[\x00-\x1f<>]/.test(line.text) ||
    !["neutral", "urgent"].includes(line.mood)
  )
    throw Error("Invalid voice line");
  return { text: line.text.trim(), voice: speechVoice(line.voice), mood: line.mood };
}
