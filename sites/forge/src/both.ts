import { clock } from "./standing.js";
import { title, type Entry } from "./library.js";
import { isHex64 } from "@nswp/core";

// One world, changed on two devices: both versions are kept, and nobody has to choose. What this browser remembers of it, and the words.

export type Which = "here" | "there";
export interface Pair {
  world: string;
  /** The version made on this device, once it isn't on screen any more, and the one from the account. */
  here?: string;
  there: string;
  /** Which of the two is on screen, or what was built on it since. */
  on: Which;
  /** They have looked at the other one. */
  looked?: boolean;
  /** It was said once that there are two. */
  said?: boolean;
  /** They go on with this one. The other stays among the world's versions. */
  chose?: Which;
  /** The version in the account that the chosen one goes over with its next save. */
  over?: string;
  /** The other one is kept in the account under its day, like any version named by hand. */
  named?: boolean;
  /** `there` is a version, and `here` one that this device put together: the version before it, and the edits made after that. */
  edits?: boolean;
  /** The other one is a world of its own now. */
  apart?: boolean;
}
const which = (w: unknown): w is Which => w === "here" || w === "there";
export function readPairs(text: string | null): Pair[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    return (Array.isArray(all) ? all : []).filter((p): p is Pair => !!p && typeof p.world === "string" && /^[0-9a-z-]{1,64}$/i.test(p.world) && isHex64(p.there) && which(p.on) &&
      (p.here === undefined || isHex64(p.here)) && (p.chose === undefined || which(p.chose)) && (p.over === undefined || isHex64(p.over))).slice(0, 64);
  } catch {
    return [];
  }
}
/** What a version was made from, step by step, itself first, as far as the list knows. */
export function madeFrom(all: Entry[], world: string, root: string): Set<string> {
  const of = new Map(all.filter((r) => r.world === world).map((r) => [r.root, r.parent])), way = new Set<string>();
  for (let at: string | null | undefined = root; at && !way.has(at); at = of.get(at)) way.add(at);
  return way;
}
/**
 * Whether both have something the other lacks. `mine` is on screen, `sent`: the account has exactly that. Where the list doesn't
 * reach back to a version they share, the other one counts as newer and no more.
 */
export function cameApart(all: Entry[], theirs: Entry, mine: string, sent: boolean): boolean {
  if (!sent) return true;
  const way = madeFrom(all, theirs.world, mine);
  for (const root of madeFrom(all, theirs.world, theirs.root)) if (way.has(root)) return root !== mine;
  return false;
}

/** On a card or a tile, before the world is open. */
export const TWO = "changed on two devices";
export const twoWords = (name: string) => name + " was changed on two devices. Both are kept.";
/** Learned while the world is open. */
export const alsoWords = (name: string) => name + " was also changed on another device. Both are kept.";
/** A save the account didn't take, because it has the other one. */
export const refusedWords = (name: string) => name + " also has changes from another device. Yours are kept here.";
/** `onlyHere`: this device's own version is the one put aside, and the account never had it. */
export const goingOnWords = (name: string, onlyHere = false, mine = onlyHere) =>
  "Going on with this one. " + (mine ? "Yours from this device" : "The other") + " is in My Worlds, " + name + ", Earlier versions" + (onlyHere ? ", on this device only." : ".");
export const splitWords = (name: string, other: string) => "Kept as two worlds: " + name + " and " + other + ".";
export const sideWords = (which: Which, at: number, now = Date.now(), locale?: string) => "saved on " + (which === "here" ? "this" : "another") + " device, " + clock(at, now, locale);
/** Under its picture: which device, and always the day. "Your other device, today 8:15 AM" */
export function deviceWords(which: Which, at: number, now = Date.now(), locale?: string): string {
  const day = (ms: number) => new Date(ms).toDateString(), before = new Date(now);
  before.setDate(before.getDate() - 1);
  const time = clock(at, at, locale), when = day(at) === day(now) ? "today " + time : day(at) === before.toDateString() ? "yesterday " + time : clock(at, now, locale);
  return (which === "here" ? "This" : "Your other") + " device, " + when;
}
/** The same where neither belongs to a device (`edits`). */
export const editsWords = (which: Which) => which === "here" ? "with the changes made beside it" : "the last saved version";
const day = (at: number, month: "long" | "short", locale?: string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month }) + ", " + clock(at, at, locale);
/** Among the versions, where it stands first. */
export const otherWords = (which: Which, at: number, onlyHere = false, locale?: string) =>
  "The other one · " + (onlyHere ? "on this device only" : which === "here" ? "this device" : "another device") + ", " + day(at, "long", locale);
/** "Harbor from 25 December, 20:58": the name stays true tomorrow. A long name gets the short month, and gives way before the day does. */
export function fromName(name: string, at: number, locale?: string): string {
  const all = Array.from(name), room = (tail: string) => 36 - Array.from(tail).length, long = " from " + day(at, "long", locale), short = " from " + day(at, "short", locale);
  if (all.length <= room(long)) return title(name + long);
  return title((all.length <= room(short) ? name : all.slice(0, room(short) - 1).join("").trimEnd() + "…") + short);
}
