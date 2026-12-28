/**
 * When a world that saves by itself sends something, and what. Drawing is on this device at every stroke; what goes out is
 * gathered: relays keep a place for everybody only while nobody sends a record for each stroke.
 *
 *   record    the edits since the last version, in one place of the account that is written over each time
 *   version   all of it, as one file in the person's own folder; without one, as a save of the kind there always was
 *
 * Nothing here knows a clock or a store: `Stand` says how it is, `due` says what is next and when.
 */
const MINUTE = 60_000;
export const PACE = {
  /** Between two records: with the larger storage, and without. */
  record: 2 * MINUTE, recordSmall: 10 * MINUTE,
  /** Between two versions: where the record's place is nearly full, and where it isn't. */
  version: 10 * MINUTE, versionQuiet: 30 * MINUTE,
  /** So long after a first change, that what belongs together goes together. */
  gather: 30_000,
  /** A world nobody has saved yet, once they allow the folder: not every scribble is one. */
  first: 5 * MINUTE,
  /** A hand that rests so long: the newest goes at once, for the first few in a while. Whoever changes devices does it in a pause. */
  pause: 10_000, pauses: 3,
  /** At most so many by itself in so long, whatever else says that it is time. The last one is kept for leaving. */
  most: 6, within: 10 * MINUTE,
  /** Of the day's files, so many go by themselves. The rest is for a press. */
  share: .8,
  /**
   * So many records a day from this device, of whatever kind, and nothing by itself writes another: with the larger storage,
   * and without. BitRelay takes 1,000 new records a day from an account, or 200, for all its apps and devices together. Of the
   * 1,000 BitLogin itself keeps the last fifth free, by BitRelay's own count. Nobody does that for the 200: so three devices
   * of theirs together stay below it.
   */
  daily: 400, dailySmall: 60,
  /** Without the folder each version is many records: from half the day's on they go this far apart, so that they last. */
  versionRecords: 60 * MINUTE,
} as const;
/** Characters a record may have, and from where on a version is made early. */
export const RECORD_MOST = 32_768, RECORD_FULL = 24_576;

export type Stand = {
  /** Now, in ms. */
  now: number;
  /** Their own folder is there, and allowed. */
  folder: boolean;
  /** They have the larger storage. */
  large: boolean;
  /** Since when there is something the account hasn't got, neither in a version nor in the record. */
  waits?: number;
  /** Since when there is something that no version has, in the record or not. */
  since?: number;
  /** The last stroke of this visit. */
  last?: number;
  /** The version that edits stand on is in the account. Without it nobody could put them onto anything. */
  based: boolean;
  /** No version of this world was ever in the account. */
  unsaved: boolean;
  /** Somebody walks in it, in a headset above all: packing a version could be felt, so only one that has to be made is. */
  walked?: boolean;
  /** How long the last record was, and whether everything fitted into it. */
  length: number;
  fits: boolean;
  /** When each was last tried. */
  record?: number;
  version?: number;
  /** The records this device wrote to the account today, by themselves or not. */
  wrote?: number;
  /** How many of them this world's last version took, where that was counted here. */
  cost?: number;
  /** What went out by itself, the latest last. */
  sent: readonly number[];
  /** The day's files, and until when they stand. */
  today?: { used: number; of: number; until: number };
  /** Not before then: somebody said so, or it failed. */
  rest?: number;
};
export type Due = { what: "record" | "version"; at: number };
/** The day's files that go by themselves are used up. The rest is for a press. */
export const spent = (today: Stand["today"], now: number) => !!today && now < today.until && today.used >= Math.floor(today.of * PACE.share);
/** No more records by themselves today. What waits goes into the folder as a version, or waits until midnight UTC where there is none. */
export const dayFull = (s: Pick<Stand, "wrote" | "large">, share = 1) => (s.wrote ?? 0) >= (s.large ? PACE.daily : PACE.dailySmall) * share;
/** Without the folder a version is up to fifty records: one that would go past the day's waits for the next. Not counted yet: half a day's. */
export const versionFits = (s: Pick<Stand, "wrote" | "large" | "cost">) => { const most = s.large ? PACE.daily : PACE.dailySmall; return (s.wrote ?? 0) + (s.cost ?? most / 2) <= most; };
/** What goes next by itself, and when. A press on Save never comes here: it waits for nothing. */
export function due(s: Stand): Due | undefined {
  if (s.waits === undefined && s.since === undefined && s.based) return;
  // Without the folder a first save is theirs to press: it may be many records, and only they know whether they want it.
  if (s.unsaved && !s.folder) return;
  const begun = s.since ?? s.waits ?? s.now, early = !s.based || !s.fits || s.length >= RECORD_FULL, out = dayFull(s);
  let version = Infinity;
  if (early) version = Math.max(begun + (s.unsaved || !s.folder ? PACE.first : PACE.gather), s.version === undefined ? 0 : s.version + (!s.folder && dayFull(s, .5) ? PACE.versionRecords : PACE.version));
  // All of it is in the record or on its way there. A version now and then makes the next opening quick, and is one to go back to.
  // With no more records today, versions are all that goes: then whoever walks has them, too.
  else if (s.folder && (!s.walked || (out && s.waits !== undefined))) version = Math.max(begun + PACE.version, (s.version ?? 0) + PACE.versionQuiet);
  if (s.folder && spent(s.today, s.now)) version = Math.max(version, s.today!.until);
  // Without the folder a version is records as well.
  if (!s.folder && !versionFits(s)) version = Math.max(version, dayEnds(s.now));
  const lately = s.sent.filter((t) => s.now - t < PACE.within), most = PACE.most - 1, free = lately.length >= most ? lately[lately.length - most]! + PACE.within : 0;
  const rests = s.last !== undefined && lately.length < PACE.pauses && !dayFull(s, .5) ? s.last + PACE.pause : Infinity;
  let record = s.based && s.fits && s.waits !== undefined ? Math.min(rests, Math.max(s.waits + PACE.gather, s.record === undefined ? 0 : s.record + (s.large ? PACE.record : PACE.recordSmall))) : Infinity;
  if (out) record = Math.max(record, dayEnds(s.now));
  const at = Math.min(version, record);
  if (at === Infinity) return;
  return { what: version <= record ? "version" : "record", at: Math.max(at, s.rest ?? 0, free) };
}
/** The page is hidden, or the headset comes off: what goes now, if anything may. It may be the last moment, and is under the same most. */
export function leaving(s: Stand): Due["what"] | undefined {
  if (s.waits === undefined || (s.rest ?? 0) > s.now || s.sent.filter((t) => s.now - t < PACE.within).length >= PACE.most) return;
  if (s.based && s.fits && !dayFull(s)) return "record";
  if (s.folder && !spent(s.today, s.now) && (s.version === undefined || s.now - s.version >= PACE.version)) return "version";
}
/** After a try that failed, the next one: soon at first, and never more often than every ten minutes in the end. */
export const pause = (fails: number) => [30_000, MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE][Math.min(Math.max(fails, 1), 5) - 1]!;
/** The files' day ends at midnight UTC. */
export const dayEnds = (now: number) => (Math.floor(now / 86_400_000) + 1) * 86_400_000;
