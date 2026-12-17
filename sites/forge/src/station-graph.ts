import { checkLine, type SpeechVoice } from "../../../packages/sdk/src/chimera-profile.js";
import type { Ranger, StationActor } from "./ranger.js";

export const phaseNames = { return: "Returning", ready: "After refill", marked: "Trail marked" };
export type Phase = keyof typeof phaseNames;
export const maxLines = 12,
  maxReplies = 4;
export type Reply = {
  say: string;
  to: string;
  when?: Phase;
  require?: number;
  cue?: number;
  mark?: true;
};
export type Beat = {
  id: string;
  text?: string;
  variants?: Partial<Record<Phase, string>>;
  replies: Reply[];
};

// Leave old recipes byte-for-byte alone until the first dialogue edit.
// The greeting and directions still live in their original voice fields.
const offer = "Your tank is full. Shall I mark the ridge trail?";
export function stationGraph(): Beat[] {
  const back = () => [{ say: "Another question.", to: "hello" }];
  return [
    {
      id: "hello",
      variants: {
        marked: "You can switch the marker in your journal. Need directions?",
        ready: offer,
        return: "Welcome back. How can I help?",
      },
      replies: [
        { say: "Show the ridge trail.", when: "ready", mark: true, to: "trail" },
        { say: "Which way is the ridge?", to: "directions" },
        { say: "How do I refill?", to: "air" },
      ],
    },
    { id: "directions", replies: back() },
    { id: "air", text: "After your dive, surface beside this station. Each refill takes one filter.", replies: back() },
    { id: "trail", text: "Come back to the station after a refill.", replies: back() },
  ];
}
export function spoken(greeting: string, a: StationActor, beat: Beat, phase?: Phase) {
  if (!a.trail && beat.id === "hello" && phase === "ready" && beat.variants?.ready === offer)
    return beat.variants.return ?? greeting;
  if (phase && beat.variants?.[phase]) return beat.variants[phase]!;
  if (beat.id === "trail" && phase === "marked") return a.directions;
  return beat.text ?? (beat.id === "hello" ? greeting : a.directions);
}
export function editLine(profile: Ranger, beat: Beat, text: string, phase?: Phase) {
  if ((beat.id === "trail" && phase === "marked") || (beat.id === "directions" && !phase))
    profile.actor!.directions = text;
  else if (phase) (beat.variants ??= {})[phase] = text;
  else if (beat.id === "hello") profile.greeting = text;
  else beat.text = text;
}
export function connectedBeats(lines: Beat[]) {
  const seen = new Set(["hello"]);
  for (const key of seen)
    for (const r of lines.find((b) => b.id === key)?.replies ?? []) if (r.to !== "end") seen.add(r.to);
  return lines.filter((b) => seen.has(b.id));
}
function shape(v: unknown, keys: string[]) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some((k) => !keys.includes(k)))
    throw Error("Invalid station dialogue fields.");
}
const port = (value: number) => Number.isInteger(value) && value >= 1 && value <= 16;
export function readGraph(lines: Beat[], voice: SpeechVoice): Beat[] {
  if (!Array.isArray(lines) || !lines.length || lines.length > maxLines) throw Error("Use 1 to 12 dialogue lines.");
  const names = new Set<string>();
  const line = (text: string) => checkLine({ text, voice, mood: "neutral" }).text;
  const result = Array.from(lines, (b): Beat => {
    shape(b, ["id", "text", "variants", "replies"]);
    if (typeof b.id !== "string" || !/^(hello|directions|air|trail|line-[1-9][0-9]?)$/.test(b.id) || names.has(b.id))
      throw Error("Invalid or repeated dialogue ID.");
    names.add(b.id);
    const bound = b.id === "hello" || b.id === "directions";
    if (bound && b.text !== undefined) throw Error("Edit the greeting or directions on the actor.");
    const variants: Beat["variants"] = {};
    if (b.variants !== undefined) {
      shape(b.variants, Object.keys(phaseNames));
      for (const k of Object.keys(b.variants) as Phase[]) {
        if (b.id === "trail" && k === "marked") throw Error("The marked trail uses the ranger directions.");
        variants[k] = line(b.variants[k]!);
      }
    }
    if (!Array.isArray(b.replies) || b.replies.length > maxReplies) throw Error("Use up to four replies per line.");
    const replies = Array.from(b.replies, (r): Reply => {
      shape(r, ["say", "to", "when", "require", "cue", "mark"]);
      if (
        typeof r.to !== "string" ||
        (r.when !== undefined && (typeof r.when !== "string" || !Object.hasOwn(phaseNames, r.when))) ||
        (r.require !== undefined && !port(r.require)) ||
        (r.cue !== undefined && !port(r.cue)) ||
        (r.mark !== undefined && (r.mark !== true || r.when !== "ready"))
      )
        throw Error("Invalid dialogue condition or action.");
      const say = line(r.say);
      if (say.length > 56) throw Error("Keep each reply under 57 characters.");
      return { ...r, say };
    });
    return {
      id: b.id,
      ...(!bound ? { text: line(b.text!) } : {}),
      ...(Object.keys(variants).length ? { variants } : {}),
      replies,
    };
  });
  if (!names.has("hello") || result.some((b) => b.replies.some((r) => r.to !== "end" && !names.has(r.to))))
    throw Error("A dialogue destination is missing.");
  if (connectedBeats(result).length !== result.length) throw Error("Link every line to the greeting.");
  return result;
}
