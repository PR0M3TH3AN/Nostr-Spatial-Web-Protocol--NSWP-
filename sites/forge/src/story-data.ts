// What the characters of a world say, and when (world format 54). Every build reads, keeps and plays it. A scene names a character by the
// number it was placed under (character-level-data.ts). Nothing in here keeps a world from opening: a scene that isn't one, or whose
// character has gone, is kept as it came and stays silent. Whoever writes one makes it whole (`sceneOf`).
import { speechVoice, type SpeechVoice } from "nswp-sdk/three";
import { canonical } from "./voxel/canonical.js";
import type { Studio } from "./voxel/studio.js";
import { checkSpoken } from "./world-director.js";

export const sceneLimit = 8, lineLimit = 12, peopleLimit = 12, nameLimit = 24;
/** One scene as JSON, bytes: so much that a change to it always fits into one message to those who build along. */
export const sceneBytes = 3000;

/** What sets a scene off: somebody comes near, or presses the character; the world opens; a button or an area is switched on. */
export const starts = ["near", "press", "start", "signal"] as const;
export type Start = typeof starts[number];
/**
 * `by` says it, to `to` or, left out, to the player. `clip`: the sha256 of a finished sound of these words, and `clipMs` how long it
 * lasts. Read and kept, and passed over for now: the character's own voice says the line. With other words, or said by somebody else, it goes.
 */
export type Line = { id: number; by: number; to?: number; text: string; clip?: string; clipMs?: number };
/** `at`: the character that one comes near or presses, and at which the maker finds the scene. */
export type Scene = { id: number; at: number; when: Start; channel?: number; lines: Line[] };
/** Who a character is: the name its maker gave it, the voice it has from its first line on, or both. `id` is the character's. */
export type Person = { id: number; name?: string; voice?: SpeechVoice };

/** As it is saved: one of ours, or something that came from outside. */
export type Kept = object;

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
export const sceneFull = "This scene is full. Start a new one.";
/** How many more letters of the kind typed so far this line of the scene can take. A new line has a number the scene doesn't hold. */
export function lettersLeft(scene: Scene, line: Line): number {
  const there = scene.lines.some((l) => l.id === line.id);
  if (!there && scene.lines.length >= lineLimit) return 0;
  const lines = there ? scene.lines.map((l) => (l.id === line.id ? line : l)) : [...scene.lines, line];
  const each = line.text ? (bytes(line.text) - 2) / line.text.length : 1;
  return Math.max(0, Math.min(120 - line.text.length, Math.floor((sceneBytes - bytes({ ...scene, lines })) / each)));
}

const holds = (v: unknown): v is Kept => { try { return !!v && typeof v === "object" && !!canonical(v); } catch { return false; } };
/** The list as it came, without what no world can hold (a fraction, half a letter). */
function kept(value: unknown): Kept[] | undefined {
  if (!Array.isArray(value)) return;
  const list = value.filter(holds);
  return list.length ? structuredClone(list) : undefined;
}
/** Where only a sound is what no world can hold, the scene is kept without it. */
export const readScenes = (value: unknown) => kept(Array.isArray(value) ? value.map((v) => (holds(v) || !v || typeof v !== "object" ? v : sceneOf(v))) : value);
export const readPeople = kept;

const isLine = (l: Line) => only(l, ["id", "by", "to", "text", "clip", "clipMs"]) && number(l.id) && number(l.by) && (l.to === undefined || (number(l.to) && l.to !== l.by)) && !wrongWords(l.text);
/** The line without a sound that can't be one, and without a length that no sound here can have. */
function sounding(l: Line): Line {
  const clip = typeof l?.clip === "string" && /^[0-9a-f]{64}$/.test(l.clip), long = clip && int(l.clipMs, 1, 30000);
  if (!l || typeof l !== "object" || (clip || !("clip" in l)) && (long || !("clipMs" in l))) return l;
  const { clip: a, clipMs: b, ...rest } = l;
  return { ...rest, ...(clip ? { clip: a } : {}), ...(long ? { clipMs: b } : {}) };
}
/** Asked for again, a scene is the same object, and so are its lines. */
const mended = new WeakMap<Kept, Scene>();
/** It as a scene, if it is one. A sound that can't be read is left out of its line, and the scene plays. */
export function sceneOf(value: Kept): Scene | undefined {
  const as = value as Scene, there = mended.get(value);
  if (there) return there;
  const lines = Array.isArray(as.lines) ? as.lines.map(sounding) : undefined, s = lines?.some((l, i) => l !== as.lines[i]) ? { ...as, lines } : as;
  if (!isScene(s)) return;
  if (s !== as) mended.set(value, s);
  return s;
}
function isScene(s: Scene): boolean {
  return only(s, ["id", "at", "when", "channel", "lines"]) && number(s.id) && number(s.at) && starts.includes(s.when) &&
    (s.when === "signal" ? int(s.channel, 1, 16) : s.channel === undefined) && Array.isArray(s.lines) && !!s.lines.length &&
    s.lines.length <= lineLimit && s.lines.every(isLine) && new Set(s.lines.map((l) => l.id)).size === s.lines.length && fitsScene(s);
}
export function personOf(value: Kept): Person | undefined {
  const p = value as Person;
  try {
    return only(p, ["id", "name", "voice"]) && number(p.id) && (p.name !== undefined || p.voice !== undefined) &&
      (p.name === undefined || !wrongWords(p.name, nameLimit)) && (p.voice === undefined || !!speechVoice(p.voice)) ? p : undefined;
  } catch { return; }
}
/** The numbers of the characters in a scene. */
export const inScene = (s: Scene) => new Set([s.at, ...s.lines.flatMap((l) => (l.to === undefined ? [l.by] : [l.by, l.to]))]);
/** The scenes that can be played: whole ones, all of whose characters stand in the world. */
export function playable({ scenes, cast }: Pick<Studio, "scenes" | "cast">): Scene[] {
  const here = new Set(cast?.map((a) => a.id)), seen = new Set<number>(), out: Scene[] = [];
  for (const v of scenes ?? []) {
    const s = out.length < sceneLimit ? sceneOf(v) : undefined;
    if (!s || seen.has(s.id) || ![...inScene(s)].every((id) => here.has(id))) continue;
    seen.add(s.id);
    out.push(s);
  }
  return out;
}

/** Every number of a character that anything here speaks of, also in what can't be read. A new character gets none of them. */
export function namedHere({ scenes = [], people = [] }: Pick<Studio, "scenes" | "people">): Set<number> {
  const out = new Set<number>(), add = (v: unknown) => { if (number(v)) out.add(v); };
  for (const p of people as Person[]) add(p.id);
  for (const s of scenes as Scene[]) {
    add(s.at);
    if (Array.isArray(s.lines)) for (const l of s.lines) { add(l?.by); add(l?.to); }
  }
  return out;
}
/** The world's scenes and people once this character has gone: without its lines, and what was said to it is said to the player. */
export function withoutPerson<S extends Pick<Studio, "scenes" | "people">>(studio: S, id: number): { studio: S; lines: number } {
  let gone = 0;
  const scenes = studio.scenes?.flatMap((v): Kept[] => {
    const s = sceneOf(v);
    if (!s || !inScene(s).has(id)) return [v];
    const lines = s.lines.filter((l) => l.by !== id).map(({ to, ...l }) => (to === undefined || to === id ? l : { ...l, to }));
    gone += s.lines.length - lines.length;
    return lines.length ? [{ ...s, at: s.at === id ? lines[0]!.by : s.at, lines }] : [];
  }), people = studio.people?.filter((p) => (p as Person).id !== id), next = { ...studio };
  if (scenes?.length) next.scenes = scenes; else delete next.scenes;
  if (people?.length) next.people = people; else delete next.people;
  return { studio: next, lines: gone };
}
