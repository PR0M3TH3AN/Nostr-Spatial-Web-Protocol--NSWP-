/**
 * Room on BitRelay for a signed-in person's own records: their saves, and what a page sends for them.
 *
 * BitRelay gives an account that has claimed it more room than anyone else's records get, and counts a record towards
 * it only on a connection signed in as its author. A world never makes that sign-in. It hands the signed record to
 * the sign-in address, which sends it on as them (`relayPublish`, protocol/10-identity.md).
 *
 * - BitRelay is asked directly first. Once it has answered "auth-required:" in this visit, what follows is handed over
 *   at once.
 * - Only for BitRelay, only for records of whoever is signed in, and only where the sign-in address says it can.
 *   Anywhere else everything is as `publishEvent` does it.
 * - "Full" and "no more today" are told apart, in the words relays use, so that a page which makes room does it for the
 *   first only. Full counts for that record: one that replaces an older one may still go. No more today is not asked
 *   again before midnight UTC, BitRelay's own day.
 * - One record at a time. Nothing waits for it where another relay has the record: what comes later goes to `onLate`.
 * - A save that BitRelay hasn't said it has is remembered on the device, by its id, until it has. Where the page was
 *   closed halfway, the next visit finds it on the person's other relays and hands it over, a while after the world has
 *   loaded, saying nothing to anyone (`finishSaves`). `savesOwed` says which those are.
 * - A page that stays open doesn't wait for a next visit: while something is owed, BitRelay is asked again (`AGAIN`).
 * - What was saved before any of this stands in no such note. A page that knows which records those are gives their ids
 *   (`handOverSaves`), and says before each whether it may go now.
 */
import { BITRELAY, cleanRelayUrl, DEFAULT_RELAYS, getTagValue, isHex64, publishEvent, queryRelays, RELAY_PICK, SAVE_KIND, verifyEvent, WRAP_KIND, type NostrEvent, type RelayPublished } from "@nswp/core";
import { relaysOf, surelyNone } from "./relay-book.js";
import type { WorldSigner } from "./signer.js";

/** How long one handed-over record holds up the next (and the answer, where nothing else took it). A later answer still counts. */
export const HAND_OVER_MS = 10_000;
/** BitRelay's ask for a sign-in, until it has been heard in its own words (`HandedOver.words`). */
const ASKED = "rejected: auth-required: sign in as the author";
const FULL = "rejected: restricted: your storage on BitRelay is full";
const NO_MORE_TODAY = "rejected: rate-limited: no more records today on BitRelay; more after 00:00 UTC";
/** One record is handed over this often at most. The sign-in address refuses a fourth, in the word it has for the day's end too. */
const SAME_MOST = 3;
/** The sign-in address says nothing for a minute at most (signer.ts, `relayPublish`): after this long there is no answer to come. */
const ANSWER_MS = 90_000;
/** How many records' answers are remembered. */
const REMEMBERED = 200;
const DAY_MS = 24 * 3600 * 1000;

interface HandedOver {
  /** Whose records BitRelay has asked a sign-in for, in this visit. */
  asked: string | null;
  /**
   * What it said then, whole. It is still its answer where a record couldn't be handed over: a page may read more in it
   * than "auth-required:" (the Forge reads "allowance").
   */
  words: string;
  /** Who has no larger room there: not asked again until they sign in afresh. */
  unclaimed: string | null;
  /** Whose records go no more today, and until when (ms). */
  spent: { who: string; until: number } | null;
  /** Records handed over: how often, what was last heard of each, and until when its answer may still come (ms; 0: it has). */
  records: Map<string, { times: number; said: string; open: number }>;
  /** The record before this one, once it has been answered or given up on. */
  last: Promise<unknown>;
  /** Whose saves of an earlier visit have been looked after in this one. */
  finished: string | null;
  /** The list a page gave before this one (`handOverSaves`), once it is through. */
  given: Promise<unknown>;
  /** So many saves of this visit are on their way just now. */
  sending: number;
  /** The next look at what is still owed: its timer, how long it waits, and when the last one was. Null until something was. */
  again: { timer: ReturnType<typeof setTimeout> | null; waitMs: number; at: number; running: boolean; arm: () => void } | null;
}
/** One row for each signer, whoever sends: saves and a page's own records take turns in it. */
const handing = new WeakMap<WorldSigner, HandedOver>();
const handedBy = (signer: WorldSigner): HandedOver => {
  let mine = handing.get(signer);
  if (!mine) {
    const made: HandedOver = { asked: null, words: ASKED, unclaimed: null, spent: null, records: new Map(), last: Promise.resolve(), finished: null, given: Promise.resolve(), sending: 0, again: null };
    handing.set(signer, (mine = made));
    // Signed out, or someone else: what was learned was theirs.
    signer.onChange(() => {
      if (made.asked !== signer.pubkey) made.asked = null;
      if (made.unclaimed !== signer.pubkey) made.unclaimed = null;
      if (made.spent?.who !== signer.pubkey) made.spent = null;
    });
  }
  return mine;
};
const pause = (ms: number) => new Promise<null>((done) => setTimeout(() => done(null), ms));

// ---- The saves BitRelay hasn't said it has, on this device: by person, and by the save's address, the newest there.
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** One owed: its id, its own time (s), and when it was noted (ms). */
type Owed = [id: string, at: number, noted: number];
const OWED_KEY = "nswp:bitrelay-owed";
/** The most that are remembered for a person, the latest noted; and for how long. */
const OWED = { most: 300, forMs: 30 * DAY_MS } as const;
const deviceStore = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};
const readOwed = (store: Store | null): Record<string, Record<string, Owed>> => {
  const all: Record<string, Record<string, Owed>> = {};
  try {
    const kept = JSON.parse(store?.getItem(OWED_KEY) ?? "null") as unknown;
    for (const [who, theirs] of Object.entries(kept && typeof kept === "object" ? kept : {})) {
      if (!isHex64(who) || !theirs || typeof theirs !== "object") continue;
      const good = Object.entries(theirs as Record<string, unknown>).filter((e): e is [string, Owed] => Array.isArray(e[1]) && isHex64(e[1][0]) && Number.isFinite(e[1][1]) && Number.isFinite(e[1][2]));
      if (good.length) all[who] = Object.fromEntries(good);
    }
  } catch {
    /* none that can be read */
  }
  return all;
};
/** Read afresh each time: another tab of this world writes here too. */
const changeOwed = (store: Store | null, who: string, change: (theirs: Record<string, Owed>) => boolean): void => {
  const all = readOwed(store);
  const theirs = all[who] ?? {};
  if (!store || !change(theirs)) return;
  const left = Object.entries(theirs)
    .filter(([, o]) => Date.now() - o[2] < OWED.forMs)
    .sort((a, b) => b[1][2] - a[1][2])
    .slice(0, OWED.most);
  if (left.length) all[who] = Object.fromEntries(left);
  else delete all[who];
  try {
    if (Object.keys(all).length) store.setItem(OWED_KEY, JSON.stringify(all));
    else store.removeItem(OWED_KEY);
  } catch {
    /* no room to note it in: the other relays have it */
  }
};
const owe = (store: Store | null, e: NostrEvent) =>
  changeOwed(store, e.pubkey, (theirs) => {
    const d = getTagValue(e, "d") ?? "";
    const had = theirs[d];
    if (had && (had[0] === e.id || had[1] > e.created_at)) return false;
    theirs[d] = [e.id, e.created_at, Date.now()];
    return true;
  });
const paid = (store: Store | null, who: string, id: string) =>
  changeOwed(store, who, (theirs) => {
    const d = Object.keys(theirs).find((k) => theirs[k]![0] === id);
    if (d === undefined) return false;
    delete theirs[d];
    return true;
  });
// ---- Those that were handed over and got no clear answer: tried last, so that a few of them hold up none behind them.
const TRIED_KEY = "nswp:bitrelay-tried";
/** Last after so many times: once can be the network. The most that are remembered, the latest; and for how long. */
const TRIED = { times: 2, most: 100, forMs: 30 * DAY_MS } as const;
const readTried = (store: Store | null): Record<string, [times: number, at: number]> => {
  try {
    const kept = JSON.parse(store?.getItem(TRIED_KEY) ?? "null") as unknown;
    return Object.fromEntries(Object.entries(kept && typeof kept === "object" ? kept : {}).filter((e): e is [string, [number, number]] => isHex64(e[0]) && Array.isArray(e[1]) && Number.isFinite(e[1][0]) && Number.isFinite(e[1][1])));
  } catch {
    return {};
  }
};
const noteTried = (store: Store | null, id: string, vainly: boolean): void => {
  const all = readTried(store);
  if (!store || (!vainly && !all[id])) return;
  if (vainly) all[id] = [(all[id]?.[0] ?? 0) + 1, Date.now()];
  else delete all[id];
  const left = Object.entries(all)
    .filter(([, t]) => Date.now() - t[1] < TRIED.forMs)
    .sort((a, b) => b[1][1] - a[1][1])
    .slice(0, TRIED.most);
  try {
    if (left.length) store.setItem(TRIED_KEY, JSON.stringify(Object.fromEntries(left)));
    else store.removeItem(TRIED_KEY);
  } catch {
    /* no room to note it in */
  }
};
/** In the order given, but those tried in vain last, the least tried of them first. */
const triedLast = (store: Store | null, ids: readonly string[]): string[] => {
  const all = readTried(store);
  const times = (id: string) => ((all[id]?.[0] ?? 0) < TRIED.times ? 0 : all[id]![0]);
  return [...ids].sort((a, b) => times(a) - times(b));
};

/** The person's own room there is full ("restricted: your 10 MB on BitRelay is full."), not BitRelay as a whole. */
const ownRoomFull = (said: string): boolean => /^restricted: (your\b.*\bfull\b|storage-full\b)/i.test(said);
/**
 * Whether what BitRelay said of a save settles it. It has it, or it never will as it is: deleted by its author, or not
 * well made. The person's own room being full settles it too: the page is told, and making room is the page's to do. What
 * was handed over later by itself would take the room it made for the next save. Every other "restricted:" passes by itself
 * (BitRelay is full or busy, or too many are connected from their network): the save stays owed.
 */
const settles = (said: string): boolean => {
  const words = said.replace(/^rejected: /, "");
  return said === "ok" || ownRoomFull(words) || (/^(blocked|invalid):/.test(words) && !/\btoday\b/i.test(words));
};

/**
 * The person's saves of this world that BitRelay hasn't said it has, by id: for a page that tells them where a save is.
 * As this device knows it: one left halfway in an earlier visit is among them until it has been handed over.
 */
export function savesOwed(who: string, store: Pick<Storage, "getItem"> | null = deviceStore()): Set<string> {
  return new Set(Object.values(readOwed(store as Store | null)[who] ?? {}).map((o) => o[0]));
}

export interface RoomOptions {
  /** For tests: how relays are asked, which the usual ones are, and where the device's note is kept. */
  query?: typeof queryRelays;
  usual?: () => string[];
  storage?: Store | null;
}

/** So long after the page began to save, or after they signed in, before an earlier visit's saves are looked after. */
export const FINISH_AFTER_MS = 15_000;
/**
 * While a save is still owed and the page stays open: so long until BitRelay is asked again, twice as long after each time in
 * vain, up to `mostMs`. Back in sight or online it is asked `soonMs` after that, though no sooner than `apartMs` after the last
 * time. With a save on its way, or another tab at it, the look waits `apartMs` more.
 */
export const AGAIN = { firstMs: 5 * 60_000, mostMs: 30 * 60_000, soonMs: 5000, apartMs: 60_000 } as const;
/** So many saves are fetched at once, from so many relays first: one can be 45 KB. */
const FETCH = { saves: 6, relays: 4, most: 12, ms: 8000 } as const;

interface Asks {
  query: typeof queryRelays;
  usual: () => string[];
}
/** Where a person's saves are looked for, beside BitRelay: their own relays, then the usual ones. */
const savesFrom = async (who: string, publish: typeof publishEvent, o: Asks): Promise<string[]> => {
  const own = await relaysOf(who, { usual: o.usual(), mine: true, query: o.query, publish }).catch(() => []);
  return [...new Set([...own, ...o.usual()].map((r) => cleanRelayUrl(r)).filter((r): r is string => !!r && r !== BITRELAY))].slice(0, FETCH.most);
};
/** These saves of theirs, as far as those relays have them, and what each relay said. */
const fetchSaves = async (ids: readonly string[], from: readonly string[], who: string, query: typeof queryRelays, goOn: () => boolean): Promise<{ found: Map<string, NostrEvent>; said: Record<string, string> }> => {
  const found = new Map<string, NostrEvent>();
  const said: Record<string, string> = {};
  for (const urls of [from.slice(0, FETCH.relays), from.slice(FETCH.relays)]) {
    const left = ids.filter((id) => !found.has(id));
    if (!left.length || !urls.length || !goOn()) continue;
    const got: Awaited<ReturnType<typeof queryRelays>> | null = await query(urls, { ids: left, authors: [who], kinds: [SAVE_KIND], limit: left.length }, FETCH.ms).catch(() => null);
    for (const e of got?.events ?? []) if (left.includes(e.id) && e.pubkey === who && e.kind === SAVE_KIND && verifyEvent(e)) found.set(e.id, e);
    Object.assign(said, got?.relays);
  }
  return { found, said };
};
/** So long after "not ours" until it counts: the page may only then hear that someone else is signed in. */
const SWITCH_MS = 1000;
/**
 * One save of an earlier time, in the same line as what the person saves now, and holding that up no longer than another
 * would. `may` is asked as its turn comes. `elsewhere`: handed over meanwhile, by a page that read it: its answer comes there.
 * `not-now` also where someone else is signed in by the time of a no: that says nothing of this save.
 */
const handOne = (s: WorldSigner, mine: HandedOver, event: NostrEvent, may: () => boolean | Promise<boolean>, store: Store | null, again = false): Promise<RelayPublished | "elsewhere" | "not-now" | null> => {
  const turn = mine.last.then(async () => {
    if (!(await may())) return "not-now" as const;
    const before = mine.records.get(event.id);
    if (before && !(again && goesAgain(before))) return "elsewhere" as const;
    const now = { times: (before?.times ?? 0) + 1, said: mine.words, open: Date.now() + ANSWER_MS };
    mine.records.set(event.id, now);
    const answer = await s.relayPublish(event).catch(() => null);
    now.open = 0;
    if (answer?.ok) now.said = "ok";
    // "Not ours" is also what is said where someone else was signed in by then, and the page can hear of that a moment later.
    if (answer?.why === "not-ours") await pause(SWITCH_MS);
    if (!answer?.ok && s.pubkey !== event.pubkey) return mine.records.delete(event.id), "not-now" as const;
    // BitRelay full or busy as a whole is no fault of this one's.
    if (!answer?.said?.startsWith("restricted:") && unclear(answer)) noteTried(store, event.id, true);
    else if (answer?.ok || answer?.why === "not-ours" || settles(`rejected: ${answer?.said}`)) noteTried(store, event.id, false);
    return answer;
  });
  mine.last = Promise.race([turn, pause(HAND_OVER_MS)]);
  return turn;
};
/** One handed over in this visit that may go once more: it was answered, or given up on, with nothing that settles it. */
const goesAgain = (r: { times: number; said: string; open: number }): boolean => Date.now() >= r.open && r.times < SAME_MOST && !settles(r.said);
/** No answer, or one that says neither yes, nor a no that holds, nor when: it may be the record, or the way there. */
const unclear = (a: RelayPublished | null): boolean => !a || (!a.ok && (a.why === "offline" || ((!a.why || (a.why === "full" && !!a.said)) && !settles(`rejected: ${a.said}`) && !/^rate-limited:|\btoday\b/i.test(a.said ?? ""))));
const noMoreToday = (s: WorldSigner, mine: HandedOver, who: string) => void (s.pubkey === who && (mine.spent = { who, until: (Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS }));

/**
 * Hand over what BitRelay still lacks of an earlier visit's saves. Ends by itself where asking more would be in vain today.
 * `again`: later in the same visit, and what this visit sent is among them, unless its answer is still to come. BitRelay is
 * then asked first which it has: silent, it is given nothing, and one it took without a word isn't given twice.
 */
async function finishSaves(s: WorldSigner, publish: typeof publishEvent, o: { query: typeof queryRelays; usual: () => string[]; store: Store | null }, again = false): Promise<void> {
  const who = s.pubkey;
  if (!who || !s.canRelayPublish) return;
  const mine = handedBy(s);
  if (!again && mine.finished === who) return;
  mine.finished = who;
  const goOn = () => mayGoOn(s, mine, who) && !(again && mine.sending > 0);
  const ids = triedLast(o.store, [...savesOwed(who, o.store)].filter((id) => { const r = mine.records.get(id); return !r || (again && goesAgain(r)); }));
  if (!ids.length || !goOn()) return;
  let from: string[] | null = null;
  let unreached = 0;
  for (let i = 0; i < ids.length; i += FETCH.saves) {
    // Another tab may have brought some of them meanwhile.
    const still = again ? savesOwed(who, o.store) : null;
    const some = ids.slice(i, i + FETCH.saves).filter((id) => !still || still.has(id));
    if (again && some.length) {
      const there = await o.query([BITRELAY], { ids: some, authors: [who], kinds: [SAVE_KIND], limit: some.length }, FETCH.ms).catch(() => null);
      for (const e of there?.events ?? []) {
        const n = some.indexOf(e.id);
        if (n >= 0) paid(o.store, who, some.splice(n, 1)[0]!);
      }
      if (there?.relays[BITRELAY] !== "eose") return;
    }
    if (!some.length) continue;
    from ??= await savesFrom(who, publish, o);
    if (!from.length) return;
    const { found, said } = await fetchSaves(some, from, who, o.query, goOn);
    for (const id of some) {
      if (!goOn()) return;
      const event = found.get(id);
      if (!event) {
        // A newer one stands in its place, or no relay ever had it: then the page that made it sends it again itself.
        if (surelyNone(said, Date.now())) paid(o.store, who, id);
        continue;
      }
      const answer = await handOne(s, mine, event, goOn, o.store, again);
      if (!answer || answer === "not-now") return;
      if (answer === "elsewhere") continue;
      // "full" is BitRelay as a whole where its words say so.
      if (answer.ok || (answer.why === "full" && (!answer.said || ownRoomFull(answer.said))) || answer.why === "not-ours") paid(o.store, who, id);
      else if (answer.why === "unclaimed") return void (s.pubkey === who && (mine.unclaimed = who));
      else if (answer.why === "limited") return noMoreToday(s, mine, who);
      // Another time, then: too many this hour, or BitRelay can't be reached, or is full or busy itself.
      else if (answer.said?.startsWith("rate-limited:")) return;
      else if (answer.why !== "offline" && answer.said && settles(`rejected: ${answer.said}`)) paid(o.store, who, id);
      else if (++unreached > 1) return;
    }
  }
}

/** Whether there is any use in handing over more for this person today. */
const mayGoOn = (s: WorldSigner, mine: HandedOver, who: string): boolean => s.pubkey === who && s.canRelayPublish && mine.unclaimed !== who && !(mine.spent?.who === who && Date.now() < mine.spent.until);

/** One tab of this browser at a time looks after what is owed there. False where another is at it. */
async function aloneAtOwed(run: () => Promise<void>): Promise<boolean> {
  let mineToDo = true;
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return await run(), true;
  let begun = false;
  try {
    await locks.request("nswp:bitrelay-owed", { ifAvailable: true }, async (lock) => {
      mineToDo = !!lock;
      if (lock) (begun = true), await run();
    });
  } catch {
    // A page that isn't given locks looks after it as if it were alone.
    if (!begun) await run().catch(() => {});
  }
  return mineToDo;
}

/** Something is owed still, and the page is open: BitRelay is asked again after a while, until nothing is. */
function askAgainLater(s: WorldSigner, finish: () => Promise<void>, store: Store | null): void {
  const mine = handedBy(s);
  const owed = () => (s.pubkey ? savesOwed(s.pubkey, store).size : 0);
  /** Whether there is one that could go at all: each goes so often in a visit, and those are left to the next. */
  const any = () => !!s.pubkey && mayGoOn(s, mine, s.pubkey) && [...savesOwed(s.pubkey, store)].some((id) => { const r = mine.records.get(id); return !r || Date.now() < r.open || goesAgain(r); });
  if (mine.again) return mine.again.arm();
  const stop = () => {
    if (a.timer) clearTimeout(a.timer);
    a.timer = null;
  };
  const wait = (ms: number) => {
    stop();
    a.timer = setTimeout(() => void look(), ms);
    (a.timer as { unref?: () => void }).unref?.();
  };
  const arm = () => void (!a.timer && !a.running && any() && wait(a.waitMs));
  const a: NonNullable<HandedOver["again"]> = (mine.again = { timer: null, waitMs: AGAIN.firstMs, at: 0, running: false, arm });
  const look = async (): Promise<void> => {
    a.timer = null;
    if (a.running || !any()) return;
    // Said to be kept already, one can still be on its way to BitRelay.
    if (mine.sending || [...mine.records.values()].some((r) => Date.now() < r.open)) return wait(AGAIN.apartMs);
    const before = owed();
    a.running = true;
    a.at = Date.now();
    const alone = await aloneAtOwed(finish).catch(() => true);
    a.running = false;
    if (!any()) return void (a.waitMs = AGAIN.firstMs);
    // Broken off for a save of theirs, or another tab's turn: that says nothing of BitRelay.
    if (!alone || mine.sending) return wait(AGAIN.apartMs);
    a.waitMs = owed() < before ? AGAIN.firstMs : Math.min(a.waitMs * 2, AGAIN.mostMs);
    wait(a.waitMs);
  };
  const soon = () => void (!a.running && any() && wait(Math.max(AGAIN.soonMs, a.at + AGAIN.apartMs - Date.now())));
  if (typeof document !== "undefined") document.addEventListener?.("visibilitychange", () => document.visibilityState === "visible" && soon());
  if (typeof window !== "undefined") window.addEventListener?.("online", soon);
  let known = s.pubkey;
  s.onChange(() => {
    if (s.pubkey === known) return;
    known = s.pubkey;
    stop();
    a.waitMs = AGAIN.firstMs;
    arm();
  });
  arm();
}

/** Before one of a page's older saves goes: now, not now (asked again in a while), or never (deleted meanwhile, say). */
export type MayGo = boolean | "never";
export interface HandedSaves {
  /** So many BitRelay has now, those it had already among them. */
  done: number;
  /** It still lacks these. */
  left: string[];
  /** These never will be there: deleted, not this world's, or on no relay any more. Not to be given again. */
  gone: string[];
  /**
   * Why it ended before the list did, other than at `most`: `full`, their room is; `today`, no more goes before midnight UTC;
   * `hour`, the sign-in address takes no more older ones this hour, which is no refusal; `unclaimed`, no larger room, or
   * a sign-in address that can't; `offline`, BitRelay (or every other relay) was silent, or it is full or busy itself, not their room; `signed-out`, or someone else is in.
   */
  why?: "full" | "today" | "hour" | "unclaimed" | "offline" | "signed-out";
}
/** So long until a page that said "not now" is asked again. */
const NOT_NOW_MS = 5000;
/** So many go at most for one list, unless the page says otherwise: each takes from what the person may save today. */
const OLDER_MOST = 40;

/**
 * Saves of the signed-in person's from before this kit noted what BitRelay lacks: a page that finds them in its own library
 * gives their ids, the ones that matter most first. BitRelay is asked which it has; the others are fetched from the person's
 * other relays and handed over one at a time, in the same line as what they save now.
 *
 * - `may(id)` is asked before anything is fetched, and again as that one's turn comes: false while they play or save. It may take a
 *   moment (a promise), but a save made meanwhile waits for it, ten seconds at most.
 * - It ends at the first "full" and at "no more today". Nothing is cleared for it, nothing said, nothing asked of anyone.
 * - It keeps no list: the page makes it anew at the next visit, without those that were `gone`. One list at a time.
 * - One that got no clear answer in two visits goes last from then on, so that it holds up none behind it.
 */
export function handOverSaves(signer: WorldSigner, ids: readonly string[], o: { may?: (id: string) => MayGo | Promise<MayGo>; most?: number; publish?: typeof publishEvent } & RoomOptions = {}): Promise<HandedSaves> {
  const who = signer.pubkey;
  const mine = handedBy(signer);
  const store = o.storage !== undefined ? o.storage : deviceStore();
  const run = mine.given.then(() => giveSaves(signer, who, triedLast(store, [...new Set(ids)].filter(isHex64)), { store, may: o.may ?? (() => true), most: o.most ?? OLDER_MOST, publish: sendWithRoom(() => signer, o.publish ?? publishEvent), query: o.query ?? queryRelays, usual: o.usual ?? (() => DEFAULT_RELAYS) }));
  mine.given = run.catch(() => {});
  return run;
}

async function giveSaves(s: WorldSigner, who: string | null, ids: string[], o: Asks & { may: (id: string) => MayGo | Promise<MayGo>; most: number; publish: typeof publishEvent; store: Store | null }): Promise<HandedSaves> {
  const mine = handedBy(s);
  const left = new Set(ids);
  const gone: string[] = [];
  let done = 0;
  let sent = 0;
  /** So many in a row got no clear answer: one can be the record's own fault, a second is likelier the way there. */
  let vain = 0;
  const end = (why?: HandedSaves["why"] | null): HandedSaves => ({ done, left: [...left], gone, ...(why ? { why } : {}) });
  const has = (id: string) => void (left.delete(id) && done++);
  const never = (id: string) => void (left.delete(id) && gone.push(id));
  const stop = (): HandedSaves["why"] | null => (!who || s.pubkey !== who ? "signed-out" : !s.canRelayPublish || mine.unclaimed === who ? "unclaimed" : mine.spent?.who === who && Date.now() < mine.spent.until ? "today" : null);
  /** What the page says of it now. Where it can't tell, not now. */
  const mayGo = async (id: string): Promise<MayGo> => {
    try {
      return await o.may(id);
    } catch {
      return false;
    }
  };
  /** Once the page lets it go: whether it is to go at all. */
  const letGo = async (id: string): Promise<boolean> => {
    while (!stop()) {
      const may = await mayGo(id);
      // Theirs to leave out: neither owed nor gone.
      if (may === "never") left.delete(id);
      if (may) return may === true;
      await pause(NOT_NOW_MS);
    }
    return false;
  };
  if (!who || !ids.length || stop()) return end(ids.length ? stop() : null);
  let from: string[] | null = null;
  for (let i = 0; i < ids.length; i += FETCH.saves) {
    const some: string[] = [];
    for (const id of ids.slice(i, i + FETCH.saves)) if (await letGo(id)) some.push(id);
    if (stop()) return end(stop());
    if (!some.length) continue;
    const there = await o.query([BITRELAY], { ids: some, authors: [who], kinds: [SAVE_KIND], limit: some.length }, FETCH.ms).catch(() => null);
    for (const e of there?.events ?? []) if (some.includes(e.id)) has(e.id);
    if (some.every((id) => !left.has(id))) continue;
    // Silent, it may have them all: nothing goes that it could have already.
    if (there?.relays[BITRELAY] !== "eose") return end("offline");
    from ??= await savesFrom(who, o.publish, o);
    const { found, said } = await fetchSaves(some.filter((id) => left.has(id)), from, who, o.query, () => !stop());
    if (stop()) return end(stop());
    if (!Object.values(said).includes("eose") && !found.size) return end("offline");
    for (const id of some) {
      const event = found.get(id);
      if (!left.has(id)) continue;
      if (!event) {
        if (surelyNone(said, Date.now())) never(id);
        continue;
      }
      if (sent >= o.most) return end();
      let answer: Awaited<ReturnType<typeof handOne>> = "not-now";
      // Asked once more as its turn comes: they may have begun to play, or deleted it, while another was on its way.
      while (answer === "not-now" && (await letGo(id))) answer = await handOne(s, mine, event, async () => (await mayGo(id)) === true && !stop(), o.store);
      if (answer === "not-now") {
        if (stop()) return end(stop());
        continue;
      }
      if (answer === "elsewhere") {
        if (mine.records.get(id)?.said === "ok") has(id);
        continue;
      }
      sent++;
      const words = answer?.said ?? "";
      if (!unclear(answer)) vain = 0;
      if (answer?.ok) has(id);
      else if (answer?.why === "not-ours") never(id);
      else if (ownRoomFull(words) || (answer?.why === "full" && !words)) return end("full");
      else if (answer?.why === "limited" || /\b(today|daily)\b/i.test(words)) return noMoreToday(s, mine, who), end("today");
      else if (/^(blocked|invalid):/.test(words)) never(id);
      else if (answer?.why === "unclaimed") return s.pubkey === who && (mine.unclaimed = who), end("unclaimed");
      else if (words.startsWith("rate-limited:")) return end("hour");
      // It couldn't reach BitRelay, which may be full or busy itself, or said nothing: another time.
      else if (stop() || ++vain > 1) return end(stop() ?? "offline");
    }
  }
  return end();
}

/**
 * `publishEvent`, with BitRelay's room for the person signed in: called the same way and answering the same, so it can
 * be given wherever a `publish` is taken (`sendWell`, `createSaves`). A page's own signer is given by `worldPublish()`
 * (ui/identity.ts).
 */
export function publishWithRoom(signer: () => WorldSigner | null | undefined, publish: typeof publishEvent = publishEvent, room: RoomOptions = {}): typeof publishEvent {
  const store = room.storage !== undefined ? room.storage : deviceStore();
  const send = sendWithRoom(signer, publish);
  const asks = { query: room.query ?? queryRelays, usual: room.usual ?? (() => DEFAULT_RELAYS), store };
  /** Outside a browser only with the caller's own way to ask: a test or a script reaches no relay by this. */
  const canAsk = !!room.query || typeof document !== "undefined";
  const askOwed = (s: WorldSigner) => canAsk && askAgainLater(s, () => finishSaves(s, send, asks, true), store);
  // Nothing is begun, and no signer asked for, where this device owes nothing.
  if (canAsk && Object.keys(readOwed(store)).length) {
    const later = (fn: () => void) => void (setTimeout(fn, FINISH_AFTER_MS) as { unref?: () => void }).unref?.();
    later(() => {
      const s = signer();
      if (!s) return;
      const go = () => void finishSaves(s, send, asks).catch(() => {}).then(() => askOwed(s));
      go();
      // They sign in, or change who is signed in, after that.
      let known = s.pubkey;
      s.onChange(() => {
        if (s.pubkey !== known && (known = s.pubkey)) later(go);
      });
    });
  }
  return async (relays, event, timeoutMs, o = {}) => {
    const s = signer();
    const url = relays.find((r) => cleanRelayUrl(r) === BITRELAY);
    if (!url || event.kind !== SAVE_KIND || !s?.canRelayPublish || s.pubkey !== event.pubkey) return send(relays, event, timeoutMs, o);
    // Noted before it goes: the page may be closed at any moment.
    owe(store, event);
    const hear = (said: Record<string, string>) => void (said[url] !== undefined && settles(said[url]!) && paid(store, event.pubkey, event.id));
    const mine = handedBy(s);
    mine.sending++;
    try {
      const sent = await send(relays, event, timeoutMs, { ...o, onLate: (late) => (hear(late), o.onLate?.(late)) });
      hear(sent.relays);
      return sent;
    } finally {
      mine.sending--;
      askOwed(s);
    }
  };
}

function sendWithRoom(signer: () => WorldSigner | null | undefined, publish: typeof publishEvent): typeof publishEvent {
  return async (relays, event, timeoutMs, o = {}) => {
    const url = relays.find((r) => cleanRelayUrl(r) === BITRELAY);
    const s = signer();
    if (!url || !s?.canRelayPublish || s.pubkey !== event.pubkey || event.kind === WRAP_KIND) return publish(relays, event, timeoutMs, o);
    const mine = handedBy(s);
    if (mine.unclaimed === event.pubkey) return publish(relays, event, timeoutMs, o);

    const spent = () => mine.spent?.who === event.pubkey && Date.now() < mine.spent.until;

    /** What BitRelay says once the sign-in address has sent it. `late` is told an answer that came after the wait. */
    const handOver = (late: (said: string) => void): Promise<string> => {
      const read = async (answer: Awaited<ReturnType<WorldSigner["relayPublish"]>>): Promise<string> => {
        if (!answer) return mine.words;
        if (answer.ok) return "ok";
        if (answer.why === "full") return /^restricted: .*\bfull\b/i.test(answer.said ?? "") ? `rejected: ${answer.said}` : FULL;
        if (answer.said) return `rejected: ${answer.said}`;
        if (answer.why === "limited") {
          if (s.pubkey === event.pubkey) mine.spent = { who: event.pubkey, until: (Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS };
          return NO_MORE_TODAY;
        }
        if (answer.why === "unclaimed" && s.pubkey === event.pubkey) mine.unclaimed = event.pubkey;
        // It couldn't reach BitRelay: this page may. One more try, and whatever that says is the answer.
        if (answer.why === "offline") return (await publish([url], event, timeoutMs)).relays[url] ?? "timeout";
        return mine.words;
      };
      const turn = mine.last.then(async () => {
        if (s.pubkey !== event.pubkey || mine.unclaimed === event.pubkey) return mine.words;
        const before = mine.records.get(event.id) ?? { times: 0, said: mine.words, open: 0 };
        if (before.said === "ok" || before.times >= SAME_MOST) return before.said;
        if (spent()) return NO_MORE_TODAY;
        const now = { times: before.times + 1, said: before.said, open: Date.now() + ANSWER_MS };
        mine.records.delete(event.id);
        mine.records.set(event.id, now);
        if (mine.records.size > REMEMBERED) mine.records.delete(mine.records.keys().next().value!);
        const answer = s.relayPublish(event).then(read).catch(() => mine.words).then((said) => ((now.open = 0), (now.said = said)));
        const soon = await Promise.race([answer, pause(HAND_OVER_MS)]);
        if (soon !== null) return soon;
        // A late no counts as well: a page makes room at "full". Not where nothing was learned.
        void answer.then((said) => said !== mine.words && said !== "timeout" && late(said));
        return mine.words;
      });
      mine.last = turn;
      return turn;
    };
    const tellLate = (said: string) => o.onLate?.({ [url]: said });
    /** The others' answers, and BitRelay's where it comes in time: only half a second is given it once another has the record. */
    const together = async (others: Record<string, string>, handed: Promise<string>): Promise<{ relays: Record<string, string> }> => {
      const said = await (Object.values(others).includes("ok") ? Promise.race([handed, pause(RELAY_PICK.oneMoreMs)]) : handed);
      if (said !== null) return { relays: { ...others, [url]: said } };
      void handed.then(tellLate);
      return { relays: others };
    };

    // With no more to go today, BitRelay is asked by the page again: it may still have the room anyone gets.
    if (mine.asked === event.pubkey && !spent()) {
      const handed = handOver(tellLate);
      const rest = relays.filter((r) => r !== url);
      return together(rest.length ? (await publish(rest, event, timeoutMs, o)).relays : {}, handed);
    }
    const wants = (said: string | undefined): boolean => {
      if (!said?.startsWith("rejected: auth-required:")) return false;
      mine.words = said;
      if (s.pubkey === event.pubkey) mine.asked = event.pubkey;
      return true;
    };
    const sent = await publish(relays, event, timeoutMs, {
      ...o,
      onLate: (late) => (wants(late[url]) ? void handOver(tellLate).then(tellLate) : o.onLate?.(late)),
    });
    if (!wants(sent.relays[url])) return sent;
    const { [url]: _refused, ...others } = sent.relays;
    return together(others, handOver(tellLate));
  };
}
