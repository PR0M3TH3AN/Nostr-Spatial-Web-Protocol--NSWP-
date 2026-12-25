import type { NostrEvent } from "@nswp/core";
import type { BlossomTiles } from "./blossom-tiles.js";
import { inspectPost } from "./cloud.js";
import { device } from "./device.js";
import { localPrefix } from "./library.js";
import { dayOf } from "./offer.js";
import { type From, readFrom } from "./taken-down.js";
import { sha256Hex } from "./voxel/canonical.js";

// What somebody built in a shared world before signing in. It stands under the guest's place on this device, and stays
// there as it is: somebody else may have built it. Whoever is signed in sees whose it is, and it becomes theirs with
// their first stroke on it, never with a look.

/** On screen now. `opened`: from its row; otherwise it stood there while somebody signed in. */
export interface Before {
  /** Which strokes, as they were written down. */
  mark: string;
  /** The account has strokes of its own in this world: the two are never written over each other. */
  both: boolean;
  opened: boolean;
}
export interface Row extends From {
  mark: string;
  /** When the last of it was built. Strokes from an older Forge don't say. */
  at?: number;
  /** Looked at and put back. */
  aside: boolean;
  thumb: string;
}
type Open = Pick<BlossomTiles, "draftKey"> & { before?: Before };
type Drawn = Open & { overlay: unknown[]; post?: NostrEvent; postKept: string; index: { info: { name: string } } };

export const GUEST = localPrefix(null);
export const FROM_BEFORE = "Built in this browser before you signed in";
export const BOTH = "You've built here too, and the two can't be joined. Save this one as a world of its own.";
export const rowWords = (r: Row, now = Date.now(), locale?: string) => "Built in " + r.name + " before you signed in" + (r.at ? " · " + dayOf(r.at, now, locale) : "");

/** Where the strokes on screen were read. */
export const readAt = (s: Open, prefix: string) => s.draftKey(s.before ? GUEST : prefix);
/** Where the next one is written: opened from their row they become the account's, unless it has its own there. */
export const writeAt = (s: Open, prefix: string) => s.draftKey(s.before && !(s.before.opened && !s.before.both) ? GUEST : prefix);
/** Nothing is drawn on these: there is no place for it that isn't taken. */
export const locked = (s: Open | undefined) => !!s?.before?.opened && s.before.both;

export async function strokesAt(key: string): Promise<unknown[]> {
  await device.prepare(key);
  try {
    const strokes: unknown = JSON.parse(device.getItem(key + "last") ?? "[]");
    return Array.isArray(strokes) ? strokes : [];
  } catch {
    return [];
  }
}
export const markOf = (strokes: unknown[]) => sha256Hex(JSON.stringify(strokes));

/** Beside a guest's strokes: when the last one was built, and how large that world is, for the picture. */
export const whenText = (at: number, bounds: readonly number[]) => JSON.stringify([at, bounds]);
export function readWhen(text: string | null): { at: number; bounds: number[] } | undefined {
  try {
    const [at, bounds] = JSON.parse(text ?? "[]") as [unknown, unknown];
    if (Number.isSafeInteger(at) && (at as number) > 0 && (at as number) <= 8640000000000000 && Array.isArray(bounds) && bounds.length === 6 && bounds.every(Number.isSafeInteger) && bounds[3] > bounds[0] && bounds[5] > bounds[2]) return { at: at as number, bounds };
  } catch {
    /* Damaged. */
  }
}

/** The world's own small picture, with what was built on it in color. */
export function markedThumb(thumb: string, strokes: unknown[], [west, , north, east, , south]: readonly number[]): string {
  const pixels = Uint8Array.from(atob(thumb), (c) => c.charCodeAt(0)), tile = (v: number, from: number, to: number) => Math.max(0, Math.min(11, Math.floor(((v - from) * 12) / (to - from))));
  for (const s of strokes as { pointsMm?: number[][] }[]) for (const [x, , z] of s.pointsMm ?? []) pixels[tile(z!, north!, south!) * 12 + tile(x!, west!, east!)] = 255;
  return btoa(String.fromCharCode(...pixels));
}

/** The post stands beside the strokes: its maker may take it down, and they are of no use without it. */
const postBeside = (s: Drawn, key: string): [string, string][] => (s.post && s.postKept !== key ? [[key + "from", JSON.stringify({ name: s.index.info.name, post: s.post })]] : []);
/** With every stroke on a shared world. True: My Worlds has something new to show. */
export async function writeStrokes(s: Drawn, prefix: string, bounds: readonly number[]): Promise<boolean> {
  const key = writeAt(s, prefix), guest = key === s.draftKey(GUEST), was = guest ? undefined : s.before, post = postBeside(s, key);
  // A guest's say when they were built. A guest's that are the account's from here on don't come up again.
  await device.write(key, [[key + "last", JSON.stringify(s.overlay)], ...post, ...(guest ? [[key + "at", whenText(Date.now(), bounds)] as [string, string]] : was ? [[key + "took", was.mark] as [string, string]] : [])]);
  if (was && s.before === was) s.before = undefined;
  if (post.length) s.postKept = key;
  return !!post.length || !!was;
}

/** Those the account hasn't taken over yet, the latest first. Taken or put back counts only for these very strokes: built on by a guest since, they come up again. */
export async function findBefore(who: string): Promise<Row[]> {
  const found: Row[] = [];
  for (const root of await device.regions(GUEST).catch(() => [])) {
    const at = GUEST + "regions:" + root + ":", own = localPrefix(who) + "regions:" + root + ":";
    const from = readFrom(root, await device.body(at + "from").catch(() => null)), strokes = from ? await strokesAt(at) : [];
    if (!from || !strokes.length) continue;
    const mark = await markOf(strokes);
    if ((await device.body(own + "took").catch(() => null)) === mark) continue;
    const when = readWhen(await device.body(at + "at").catch(() => null)), thumb = await inspectPost(from.post).then((p) => p.info.thumb, () => "");
    found.push({ ...from, mark, aside: (await device.body(own + "aside").catch(() => null)) === mark, at: when?.at, thumb: when && thumb ? markedThumb(thumb, strokes, when.bounds) : thumb });
  }
  return found.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}

/**
 * Somebody signed in with their strokes on screen: they go on building, and it is theirs from here on. Until it is
 * written down, and where the account has strokes of its own there, the next ones go where these stand.
 */
export async function takeAlong(s: Drawn, who: string, current: () => boolean): Promise<void> {
  const before: Before = s.before = { mark: "", both: false, opened: false }, own = s.draftKey(localPrefix(who));
  if ((await strokesAt(own)).length) {
    if (current()) before.both = true;
    return;
  }
  // A stroke may land in between: then all of it is written once more.
  for (let written: unknown[] | undefined; current() && written !== s.overlay;) {
    written = s.overlay;
    if (!written.length) continue;
    const text = JSON.stringify(written);
    await device.write(own, [[own + "last", text], [own + "took", await sha256Hex(text)], ...postBeside(s, own)]);
  }
  if (!current()) return;
  if (s.post && s.overlay.length) s.postKept = own;
  s.before = undefined;
}
