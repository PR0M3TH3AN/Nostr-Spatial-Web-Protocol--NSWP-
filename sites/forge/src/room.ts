import type { Entry } from "./library.js";

/**
 * How full a person's room for worlds at BitRelay is, as the Forge can tell from its own saves, and when it says so by itself.
 * Other apps of theirs may keep things there too, and the Forge doesn't know of those: then it says it late, never too early.
 */
/** The room somebody claimed with BitLogin, and what BitLogin leaves free there for its own records. */
const CLAIMED = 10_000_000, LEFT_FREE = 1_000_000;
/** The room anybody has there. */
const OPEN = 2_000_000;
export const roomFor = (claimed: boolean) => (claimed ? CLAIMED - LEFT_FREE : OPEN);
/** It is said at so many percent. A no holds until the next of them, and after the last one until the room is full. */
export const SAID_AT = [70, 85] as const;
export const levelOf = (share: number) => SAID_AT.filter((n) => share >= n).at(-1) ?? 0;
/** In steps of five and never more than is there. "100 %" would be full, and that is for BitRelay to say. */
export const about = (share: number) => Math.min(95, Math.floor(share / 5) * 5);
export const ROOM_IS = "Your room for worlds on BitRelay is ", ROOM_FULL = ROOM_IS + "full.";
export const shareWords = (share: number) => ROOM_IS + "about " + about(share) + " % full." + (levelOf(share) === SAID_AT[1] ? " Soon new saves won't fit." : "");
/** Where somebody sees and changes what they have there. */
export const ROOM_PAGE = "https://relay.bitblocks.network/account";

/** How long so many bytes are once encrypted: NIP-44 fills them up to a round length, and writes them as base64. */
function sealed(bytes: number) {
  const next = 2 ** (Math.floor(Math.log2(Math.max(2, bytes) - 1)) + 1), step = next <= 256 ? 32 : next / 8;
  return Math.ceil((Math.max(32, step * (Math.floor((bytes - 1) / step) + 1)) + 67) / 3) * 4;
}
/** What stands around a piece: inside, whose save it is; outside, the record with its address, its author and its signature. */
const INSIDE = 112, OUTSIDE = 455, FIRST = 60, EACH = 70;
/** How many bytes a version takes there, by how long its pieces are. */
export const savedBytes = (pieces: readonly number[]) =>
  pieces.reduce((all, chars, i) => all + OUTSIDE + sealed(chars + INSIDE + (i ? 0 : FIRST + EACH * (pieces.length - 1))), 0);
/** The same where only the first piece was read: the last one is half as long as the others, as far as anybody can guess. */
export const guessedBytes = (first: number, more: number, chars: number) =>
  savedBytes([first, ...Array.from({ length: more }, (_, i) => (i === more - 1 ? Math.round(chars / 2) : chars))]);

/** What this device knows of how large the versions in the account are, by their save. */
export type Sizes = Map<string, number>;

/** A refresh may exchange two revisions without changing the count on the button. */
export function roomOffer(rows: readonly Entry[], full: boolean, earlier: readonly Entry[] = []) {
  const revisions = (list: readonly Entry[]) => list.map(r => r.event).sort();
  return JSON.stringify([full, revisions(rows), revisions(earlier)]);
}
const short = (event: string) => event.slice(0, 12);
export function readSizes(text: string | null): Sizes {
  try {
    const all: unknown = JSON.parse(text ?? "{}");
    return new Map(Object.entries(all && typeof all === "object" ? all : {}).filter((e): e is [string, number] => /^[0-9a-f]{12}$/.test(e[0]) && Number.isSafeInteger(e[1]) && (e[1] as number) > 0));
  } catch {
    return new Map();
  }
}
/** Only of versions that are still there. */
export const writeSizes = (sizes: Sizes, rows: readonly Entry[]) => {
  const there = new Set(rows.map((r) => r.event && short(r.event)));
  return JSON.stringify(Object.fromEntries([...sizes].filter(([e]) => there.has(e))));
};
export const noteSize = (sizes: Sizes, event: string, bytes: number) => void sizes.set(short(event), Math.round(bytes));
const byWorld = (rows: readonly Entry[]) => {
  const all = new Map<string, Entry[]>();
  for (const r of rows) if (r.event) all.set(r.world, [...(all.get(r.world) ?? []), r]);
  return [...all.values()].map((of) => of.sort((a, b) => b.date - a.date));
};
/** The versions to look at before anything can be said: of a world whose versions this device knows nothing of, the newest and the oldest. */
export const toWeigh = (rows: readonly Entry[], sizes: Sizes): Entry[] =>
  byWorld(rows).flatMap((of) => of.some((r) => sizes.has(short(r.event!))) ? [] : of.length > 2 ? [of[0]!, of.at(-1)!] : [of[0]!]);
/** How full the room is, in percent. A version nobody weighed counts like the one saved nearest to it; a world nobody knows anything of, as nothing. */
export function shareOf(rows: readonly Entry[], sizes: Sizes, room: number): number {
  let all = 0;
  for (const of of byWorld(rows)) {
    const known = of.filter((r) => sizes.has(short(r.event!)));
    if (!known.length) continue;
    for (const r of of) all += sizes.get(short(r.event!)) ?? sizes.get(short(known.reduce((a, b) => (Math.abs(b.date - r.date) < Math.abs(a.date - r.date) ? b : a)).event!))!;
  }
  return (all / room) * 100;
}
