// What the characters of a world say, and when (world format 54). Every build reads, keeps and plays it. A scene names a character by the
// number it was placed under (character-level-data.ts). One whose character has gone is kept, and passed over when it plays: two devices
// can change a world without knowing of each other, and it must open afterwards.
import { speechVoice, type SpeechVoice } from "nswp-sdk/three";
import { checkSpoken } from "./world-director.js";

export const sceneLimit = 8, lineLimit = 12, speakerLimit = 12, nameLimit = 24;
/** One scene as JSON, bytes: so much that a change to it always fits into one message to those who build along. */
export const sceneBytes = 3000;

/** What sets a scene off: somebody comes near, or presses the character; the world opens; a button or an area is switched on. */
export const starts = ["near", "press", "start", "signal"] as const;
export type Start = typeof starts[number];
/** `by` says it, to `to` or, left out, to the player. */
export type Line = { id: number; by: number; to?: number; text: string };
/** `at`: the character that one comes near or presses, and at which the maker finds the scene. */
export type Scene = { id: number; at: number; when: Start; channel?: number; lines: Line[] };
/** A character's voice, and its name where the maker gave it one. `id` is the character's. */
export type Speaker = { id: number; name?: string; voice: SpeechVoice };

const int = (v: unknown, a: number, b: number): v is number => Number.isSafeInteger(v) && (v as number) >= a && (v as number) <= b;
const number = (v: unknown): v is number => int(v, 1, 2147483647);
const only = (v: unknown, keys: string[]) => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every((k) => keys.includes(k));
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
export const fitsScene = (s: Scene) => s.lines.length <= lineLimit && bytes(s) <= sceneBytes;

/** What is wrong with these words as a line or as a name, for the person who wrote them. */
export function wrongWords(text: unknown, most = 120): string | undefined {
  if (typeof text !== "string" || !text.trim()) return "Write something first.";
  if (text.length > most) return "Use up to " + most + " letters.";
  if (checkSpoken(text).length) return "Use plain words, without links or signs like < > [ ] * #.";
  return text === text.trim() ? undefined : "Take away the space at the beginning or the end.";
}

function list<T extends { id: number }>(value: unknown, most: number, what: string, one: (v: T) => T): T[] {
  if (!Array.isArray(value) || !value.length || value.length > most) throw Error(`Use 1 to ${most} ${what}.`);
  const seen = new Set<number>();
  return value.map((v: T) => {
    if (!v || !number(v.id) || seen.has(v.id)) throw Error(`Give each of the ${what} its own number.`);
    seen.add(v.id);
    return one(v);
  });
}
const readLine = (l: Line): Line => {
  if (!only(l, ["id", "by", "to", "text"]) || !number(l.by) || (l.to !== undefined && (!number(l.to) || l.to === l.by))) throw Error("Choose who says this line, and to whom.");
  const wrong = wrongWords(l.text);
  if (wrong) throw Error(wrong);
  return { id: l.id, by: l.by, ...(l.to !== undefined ? { to: l.to } : {}), text: l.text };
};
export const readScenes = (value: unknown): Scene[] => list<Scene>(value, sceneLimit, "scenes", (s) => {
  if (!only(s, ["id", "at", "when", "channel", "lines"]) || !number(s.at) || !starts.includes(s.when) ||
      (s.when === "signal" ? !int(s.channel, 1, 16) : s.channel !== undefined)) throw Error("Choose when this scene starts.");
  const scene: Scene = { id: s.id, at: s.at, when: s.when, ...(s.channel !== undefined ? { channel: s.channel } : {}), lines: list<Line>(s.lines, lineLimit, "lines", readLine) };
  if (!fitsScene(scene)) throw Error("This scene is full. Take out a line or shorten one.");
  return scene;
});
export const readSpeakers = (value: unknown): Speaker[] => list<Speaker>(value, speakerLimit, "voices", (p) => {
  if (!only(p, ["id", "name", "voice"])) throw Error("Choose a voice.");
  const wrong = p.name === undefined ? undefined : wrongWords(p.name, nameLimit);
  if (wrong) throw Error(wrong);
  return { id: p.id, ...(p.name !== undefined ? { name: p.name } : {}), voice: speechVoice(p.voice) };
});
