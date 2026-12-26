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
 * - What was saved before any of this stands in no such note. A page that knows which records those are gives their ids
 *   (`handOverSaves`), and says before each whether it may go now.
 *
 * The handing over itself is relay-hand.ts, a file of its own (late.ts): it is fetched beside the first record that could
 * need it, which goes to the relays at once and waits for no file, or for what an earlier visit left. Where it can't be
 * fetched, a record goes as `publishEvent` sends it, a save stays noted here, and the next one asks for the file again.
 */
import { BITRELAY, cleanRelayUrl, DEFAULT_RELAYS, getTagValue, isHex64, publishEvent, queryRelays, RELAY_PICK, SAVE_KIND, WRAP_KIND, type NostrEvent } from "@nswp/core";
import { askAgain } from "./late.js";
import type { WorldSigner } from "./signer.js";

/** How long one handed-over record holds up the next (and the answer, where nothing else took it). A later answer still counts. */
export const HAND_OVER_MS = 10_000;
export const DAY_MS = 24 * 3600 * 1000;
export const pause = (ms: number) => new Promise<null>((done) => setTimeout(() => done(null), ms));

type RoomHand = Pick<typeof import("./relay-hand.js"), "finishSaves" | "handOverSaves" | "sendWithRoom">;
const fetchHand = askAgain<RoomHand>(() => import("./relay-hand.js"), import.meta.url);
/** The other half, once it is here; and while it is on its way. */
let roomHand: RoomHand | null = null;
let handComing: Promise<RoomHand> | null = null;
/** The other half: here already, or fetched. */
export const handHere = (load: () => Promise<RoomHand> = fetchHand): Promise<RoomHand> =>
  roomHand ? Promise.resolve(roomHand) : (handComing ??= load().then((h) => (roomHand = h)).finally(() => void (handComing = null)));

// ---- The saves BitRelay hasn't said it has, on this device: by person, and by the save's address, the newest there.
export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** One owed: its id, its own time (s), and when it was noted (ms). */
type Owed = [id: string, at: number, noted: number];
const OWED_KEY = "nswp:bitrelay-owed";
/** The most that are remembered for a person, the latest noted; and for how long. */
const OWED = { most: 300, forMs: 30 * DAY_MS } as const;
export const deviceStore = (): Store | null => {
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
export const paid = (store: Store | null, who: string, id: string) =>
  changeOwed(store, who, (theirs) => {
    const d = Object.keys(theirs).find((k) => theirs[k]![0] === id);
    if (d === undefined) return false;
    delete theirs[d];
    return true;
  });

/** The person's own room there is full ("restricted: your 10 MB on BitRelay is full."), not BitRelay as a whole. */
export const ownRoomFull = (said: string): boolean => /^restricted: (your\b.*\bfull\b|storage-full\b)/i.test(said);
/**
 * Whether what BitRelay said of a save settles it. It has it, or it never will as it is: deleted by its author, or not
 * well made. The person's own room being full settles it too: the page is told, and making room is the page's to do. What
 * was handed over later by itself would take the room it made for the next save. Every other "restricted:" passes by itself
 * (BitRelay is full or busy, or too many are connected from their network): the save stays owed.
 */
export const settles = (said: string): boolean => {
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

const wantsSignIn = (said: string | undefined): boolean => !!said?.startsWith("rejected: auth-required:");
/**
 * As the other half sends a record, from the first one on: until that half is here, the record goes to every relay at
 * once, and is handed over as soon as BitRelay has asked for it and the file has come.
 */
function sendRoom(signer: () => WorldSigner | null | undefined, publish: typeof publishEvent): typeof publishEvent {
  return async (relays, event, timeoutMs, o = {}) => {
    if (roomHand) return roomHand.sendWithRoom(signer, publish)(relays, event, timeoutMs, o);
    const url = relays.find((r) => cleanRelayUrl(r) === BITRELAY);
    const s = signer();
    if (!url || !s?.canRelayPublish || s.pubkey !== event.pubkey || event.kind === WRAP_KIND) return publish(relays, event, timeoutMs, o);
    const coming = handHere().catch(() => null);
    /** The other half goes on from what the relays said: it asks `to` afresh nowhere, and BitRelay alone where it needs to once more. */
    const goOn = async (to: string[], said: Record<string, string>): Promise<Record<string, string>> => {
      const hand = await coming;
      if (!hand) return said;
      const heard: typeof publishEvent = async (rs, e, ms, po) => (rs !== to && rs[0] === url ? publish(rs, e, ms, po) : { relays: Object.fromEntries(rs.flatMap((r) => (said[r] === undefined ? [] : [[r, said[r]!]]))) });
      return (await hand.sendWithRoom(signer, heard)(to, event, timeoutMs, o)).relays;
    };
    const sent = await publish(relays, event, timeoutMs, {
      ...o,
      onLate: (late) => (wantsSignIn(late[url]) ? void goOn([url], { [url]: late[url]! }).then((r) => r[url] !== undefined && o.onLate?.(r)) : o.onLate?.(late)),
    });
    if (!wantsSignIn(sent.relays[url])) return sent;
    const { [url]: refused, ...others } = sent.relays;
    // As the other half has it: half a second for BitRelay once another relay has the record, and what comes later is told.
    const has = Object.values(others).includes("ok");
    const whole = goOn(relays, sent.relays);
    const soon = await Promise.race([whole, pause(has ? RELAY_PICK.oneMoreMs : HAND_OVER_MS)]);
    if (soon) return { relays: soon };
    void whole.then((r) => r[url] !== undefined && (has || r[url] !== refused) && o.onLate?.({ [url]: r[url]! }));
    return { relays: has ? others : sent.relays };
  };
}

/** So long after the page began to save, or after they signed in, before an earlier visit's saves are looked after. */
export const FINISH_AFTER_MS = 15_000;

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
export async function handOverSaves(signer: WorldSigner, ids: readonly string[], o: { may?: (id: string) => MayGo | Promise<MayGo>; most?: number; publish?: typeof publishEvent } & RoomOptions = {}): Promise<HandedSaves> {
  const who = signer.pubkey;
  const hand = await handHere().catch(() => null);
  const none = (why: HandedSaves["why"]): HandedSaves => ({ done: 0, left: [...new Set(ids)].filter(isHex64), gone: [], why });
  // The ids are of whoever was signed in as they were given.
  if (signer.pubkey !== who) return none("signed-out");
  return hand ? hand.handOverSaves(signer, ids, o) : none("offline");
}

/**
 * `publishEvent`, with BitRelay's room for the person signed in: called the same way and answering the same, so it can
 * be given wherever a `publish` is taken (`sendWell`, `createSaves`). A page's own signer is given by `worldPublish()`
 * (ui/identity.ts).
 */
export function publishWithRoom(signer: () => WorldSigner | null | undefined, publish: typeof publishEvent = publishEvent, room: RoomOptions = {}): typeof publishEvent {
  const store = room.storage !== undefined ? room.storage : deviceStore();
  const send = sendRoom(signer, publish);
  // Nothing is begun, and no signer asked for, where this device owes nothing. Outside a browser only with the caller's
  // own way to ask: a test or a script reaches no relay by this.
  if (Object.keys(readOwed(store)).length && (room.query || typeof document !== "undefined")) {
    const later = (fn: () => void) => void (setTimeout(fn, FINISH_AFTER_MS) as { unref?: () => void }).unref?.();
    later(() => {
      const s = signer();
      if (!s) return;
      const go = () => {
        if (!s.pubkey || !s.canRelayPublish) return;
        void handHere()
          .then((h) => h.finishSaves(s, send, { query: room.query ?? queryRelays, usual: room.usual ?? (() => DEFAULT_RELAYS), store }))
          .catch(() => {});
      };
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
    const sent = await send(relays, event, timeoutMs, { ...o, onLate: (late) => (hear(late), o.onLate?.(late)) });
    hear(sent.relays);
    return sent;
  };
}

