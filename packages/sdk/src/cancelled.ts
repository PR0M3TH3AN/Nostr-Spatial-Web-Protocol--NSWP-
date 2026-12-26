/**
 * The newest list of cancelled receipts, kept on the device (docs/plans/selling-a-paid-item-and-skin.md, "A receipt
 * taken back"; the reading itself is `@nswp/core`'s `readCancelled`).
 *
 * Before a paid thing is drawn on someone else, the kit asks this whether the proof beside it was taken back. The
 * answer comes from one signed list per service, never from a question about that one receipt, so nothing here tells
 * the service who is seen with what. This keeps, for each service, the newest copy whose signature it checked (never
 * an older one, so an old copy can't be replayed to un-cancel something), and fetches a newer one only when it needs
 * one: the first time a paid thing on someone is about to be drawn, and again whenever the copy in hand is more than
 * an hour old (`CANCELLED_FRESH_SECONDS`). One fetch per service every five minutes at most, whatever the size of the
 * room. Two times, then, and apart: how fresh a copy is (an hour), which is how soon a cancel is seen by others while
 * the service answers; and how long it may still be used when no newer one can be had (its own `validUntil`), which is
 * how long the service can be away before paid things stop being drawn on others. A copy handed in from anywhere else
 * (a relay, a test) is taken the same way, since its signature is what counts.
 *
 * Where the service is silent, relays are asked for the same signed note. The newest copies stay on the device until
 * their `validUntil`, so somebody who arrives while nothing answers still sees what others bought. And a receipt on the
 * list is asked about again each hour like any other: one given back counts again without the page being loaded anew.
 *
 * Past about a thousand entries the service splits its list into sixteen parts, by a mark's first hex digit. Then its
 * route answers 409 `cancelled_list_split`, and this reads the part for the mark it is asked about instead, from then
 * on. A copy of the whole list already kept still answers until its `validUntil`, or until a newer part does. Anything else that can't be read is
 * no copy at all, never "nothing cancelled".
 *
 * Its answer for a mark is `cancelled`, `clear`, or `unknown`; only `clear` lets a paid thing be drawn on someone else.
 */
import { CANCELLED_KIND, CANCELLED_NAME, CANCELLED_ROUTE, CANCELLED_SPLIT_CODE, cancelledAnswer, cleanMark, DEFAULT_RELAYS, queryRelays, readCancelled, RECEIPT_ISSUERS, type CancelledList, type ReceiptIssuer } from "@nswp/core";
import { receiptStore } from "./receipts-kept.js";

/**
 * Where copies of a service's list come from. Asked for the whole list (`part` null) or one part (`"0"`…`"f"`), it
 * answers with one note, a few, or nothing; or, asked for the whole list once it is split, `CANCELLED_SPLIT_CODE`.
 */
export type CancelledSource = (issuer: ReceiptIssuer, part: string | null) => Promise<unknown>;

/** Where copies are asked for while the service is silent: the newest notes of these names, signed by it. */
export type CancelledRelays = (issuer: ReceiptIssuer, names: readonly string[]) => Promise<readonly unknown[]>;

export interface CancelledOptions {
  /** The services believed. Left out, the kit's own. */
  issuers?: readonly ReceiptIssuer[];
  /** Where a copy is fetched from. Left out, the service's own routes (`GET <service>/v1/cancelled[/<0-f>]`). */
  source?: CancelledSource;
  /** Asked while the service is silent. Left out, the usual relays (none where a `source` is passed); null, none. */
  relays?: CancelledRelays | null;
  /** Where the newest copies stay between visits. Left out, this device's `localStorage`; null keeps none. */
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  /** Now, in seconds. */
  now?: () => number;
}

export interface CancelledKeeper {
  /** What the newest copy says of one mark, from the service with this key. Fetches a newer copy when it needs one. */
  answer(mark: string, issuer: string): "cancelled" | "clear" | "unknown";
  /** Take a copy from anywhere: kept where it is believed, signed, and newer than the one kept. Says whether it was. */
  take(event: unknown): boolean;
  /**
   * Fetch now, where the last try isn't too recent: the whole list, or, once the service has split it, the part for
   * `mark`. Resolves when it is done.
   */
  refresh(issuer: string, mark?: string): Promise<void>;
  /** Told whenever a kept copy changes. */
  onChange(fn: () => void): () => void;
}

/** How long after one fetch the next may be tried, in seconds: the service caches its answer for five minutes. */
export const CANCELLED_RETRY_SEC = 300;
/**
 * How old a copy may be before a newer one is fetched, in seconds, by its `issuedAt`. Not how long it may be used: a
 * copy is still used, where a newer one can't be had, until its own `validUntil`.
 */
export const CANCELLED_FRESH_SECONDS = 3600;
/** The copies kept on the device: under which name, and how long their text may be. The newest are kept first. */
export const CANCELLED_KEPT = { key: "nswp:cancelled", chars: 600_000, most: 40 } as const;
/** How long the service may take before relays are asked too, in milliseconds. */
const CANCELLED_SLOW_MS = 1500;

/** The usual relays, asked for the service's own signed notes. */
export const cancelledOnRelays: CancelledRelays = async (issuer, names) =>
  (await queryRelays([...DEFAULT_RELAYS], { kinds: [CANCELLED_KIND], authors: [issuer.pubkey], "#d": [...names], limit: names.length })).events;

/**
 * The service's own routes, asked as anyone: the whole list, or one part. Its answer is the signed note itself. A 409
 * whose code is `cancelled_list_split` says the list is split, and is answered as `CANCELLED_SPLIT_CODE`; any other
 * answer that isn't a note is nothing.
 */
export async function fetchCancelled(issuer: ReceiptIssuer, part: string | null = null): Promise<unknown> {
  if (typeof fetch !== "function") return null;
  if (part !== null && !/^[0-9a-f]$/.test(part)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(`${issuer.service}${CANCELLED_ROUTE}${part === null ? "" : `/${part}`}`, { credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", signal: ctl.signal });
    if (res.status === 409 && part === null) {
      const said = (await res.json().catch(() => null)) as { error?: { code?: unknown } } | null;
      return said?.error?.code === CANCELLED_SPLIT_CODE ? CANCELLED_SPLIT_CODE : null;
    }
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function createCancelled(o: CancelledOptions = {}): CancelledKeeper {
  const issuers = o.issuers ?? RECEIPT_ISSUERS;
  const source = o.source ?? fetchCancelled;
  const relays = o.relays === undefined ? (o.source ? null : cancelledOnRelays) : o.relays;
  const store = o.storage === undefined ? receiptStore() : o.storage;
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  /** The newest copy for each service and part: `<key> *` for a whole list, `<key> <digit>` for one part. */
  const kept = new Map<string, CancelledList>();
  /**
   * For each service and part asked for (keyed as `kept` is), when a fetch may next be tried, and the one under way.
   * Five minutes apart for each: at most sixteen parts and the whole list per service, whatever the size of the room.
   */
  const nextTry = new Map<string, number>();
  const fetching = new Map<string, Promise<"split" | void>>();
  const asking = new Map<string, Promise<void>>();
  /** The services whose route said their list is split: asked for parts from then on. */
  const split = new Set<string>();
  /** The services whose last fetch brought nothing that could be read: relays are asked instead. */
  const silent = new Set<string>();
  /** For each receipt found on a list: when the list is asked for again. */
  const again = new Map<string, ReturnType<typeof setTimeout>>();
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        /* one listener's fault stops no other */
      }
    }
  };
  /**
   * What the copies kept for a service say of a mark: its whole list and the part for that mark, either of which may
   * be the newer once the service splits or joins its list. The newer decides, so that one given back counts again;
   * of two signed in the same second, a cancellation. Also when the newer was issued, to tell how fresh it is.
   */
  const said = (mark: string, issuer: string, at: number): { said: "cancelled" | "clear" | "unknown"; issued: number | null } => {
    const copies = [kept.get(`${issuer} *`), kept.get(`${issuer} ${mark[0]}`)].filter((c): c is CancelledList => !!c);
    const newest = Math.max(...copies.map((c) => c.signedAt));
    const answers = copies.filter((c) => c.signedAt === newest).map((c) => cancelledAnswer(c, mark, at));
    const issued = copies.length ? Math.max(...copies.map((c) => c.issuedAt)) : null;
    return { said: answers.includes("cancelled") ? "cancelled" : answers.includes("clear") ? "clear" : "unknown", issued };
  };
  /** Whether a copy is newer than what is kept: null where it isn't one at all. */
  const take = (event: unknown): boolean | null => {
    const read = readCancelled(event, { issuers });
    if (!read.ok) return null;
    const k = `${read.list.issuer.pubkey} ${read.list.part ?? "*"}`;
    const had = kept.get(k);
    // Never an older copy, nor another of the same moment: only a newer one can say more.
    if (had && had.signedAt >= read.list.signedAt) return false;
    kept.set(k, read.list);
    return true;
  };
  /** What the device keeps, each copy checked as if it had just come, and only while it is in date. */
  const readStored = () => {
    try {
      const text = store?.getItem(CANCELLED_KEPT.key);
      const notes: unknown = text && text.length <= CANCELLED_KEPT.chars ? JSON.parse(text) : null;
      if (!Array.isArray(notes)) return;
      for (const note of notes.slice(0, CANCELLED_KEPT.most)) {
        const read = readCancelled(note, { issuers });
        if (read.ok && now() < read.list.validUntil) take(note);
      }
    } catch {
      /* nothing readable is kept: it is fetched */
    }
  };
  let looked = false;
  const load = () => {
    if (looked) return;
    looked = true;
    readStored();
  };
  const save = () => {
    if (!store) return;
    readStored(); // another tab may have kept a newer one meanwhile
    const notes: string[] = [];
    let room = CANCELLED_KEPT.chars - 2;
    for (const c of [...kept.values()].filter((l) => now() < l.validUntil).sort((a, b) => b.signedAt - a.signedAt).slice(0, CANCELLED_KEPT.most)) {
      const note = JSON.stringify(c.event);
      if (note.length + 1 > room) continue;
      room -= note.length + 1;
      notes.push(note);
    }
    try {
      store.setItem(CANCELLED_KEPT.key, `[${notes.join(",")}]`);
    } catch {
      /* no room: it is fetched again next time */
    }
  };
  /** Take what was brought: whether any of it could be read. */
  const takeAll = (got: unknown): boolean => {
    const took = (Array.isArray(got) ? got.slice(0, CANCELLED_KEPT.most) : [got]).map(take);
    if (took.includes(true)) {
      save();
      changed();
    }
    return took.some((t) => t !== null);
  };
  /** Ask the source once for one list or part, where its last try isn't too recent. Says whether the list is split. */
  const fetchOne = (issuer: ReceiptIssuer, part: string | null): Promise<"split" | void> => {
    const key = `${issuer.pubkey} ${part ?? "*"}`;
    const under = fetching.get(key);
    if (under) return under;
    if (now() < (nextTry.get(key) ?? 0)) return Promise.resolve();
    nextTry.set(key, now() + CANCELLED_RETRY_SEC);
    const going = (async (): Promise<"split" | void> => {
      let got: unknown = null;
      try {
        got = await source(issuer, part);
      } catch {
        got = null;
      }
      if (part === null && got === CANCELLED_SPLIT_CODE) {
        silent.delete(issuer.pubkey);
        return "split";
      }
      const any = takeAll(got);
      if (any) silent.delete(issuer.pubkey);
      else silent.add(issuer.pubkey);
      // A part that answers nothing readable may mean the service has joined its list again: the whole list is asked
      // for next time. Either way nothing is taken from it, so nothing is "clear" for it.
      if (part !== null && !any) split.delete(issuer.pubkey);
    })().finally(() => fetching.delete(key));
    fetching.set(key, going);
    return going;
  };
  /** Ask relays for the whole list and the part for a mark, whichever they hold: a silent service can't say which it is. */
  const fromRelays = (issuer: ReceiptIssuer, digit: string): Promise<void> => {
    const key = `${issuer.pubkey} relays ${digit}`;
    const under = asking.get(key);
    if (under) return under;
    if (!relays || now() < (nextTry.get(key) ?? 0)) return Promise.resolve();
    nextTry.set(key, now() + CANCELLED_RETRY_SEC);
    const going = (async () => {
      try {
        takeAll([...(await relays(issuer, [CANCELLED_NAME, ...(digit ? [`${CANCELLED_NAME}:${digit}`] : [])]))]);
      } catch {
        /* nothing from them either: the copy in hand goes on */
      }
    })().finally(() => asking.delete(key));
    asking.set(key, going);
    return going;
  };
  const refresh = async (key: string, mark?: string): Promise<void> => {
    const issuer = issuers.find((i) => i.pubkey === key);
    if (!issuer) return;
    load();
    const m = mark === undefined ? "" : cleanMark(mark);
    const service = fromService(issuer, m);
    if (relays) {
      let slow: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<boolean>((done) => (slow = setTimeout(() => done(true), CANCELLED_SLOW_MS)));
      const waited = silent.has(key) || (await Promise.race([service.then(() => false), late]));
      clearTimeout(slow);
      if (waited || silent.has(key)) await fromRelays(issuer, m.slice(0, 1));
    }
    await service;
  };
  const fromService = async (issuer: ReceiptIssuer, m: string): Promise<void> => {
    const key = issuer.pubkey;
    if (!split.has(key)) {
      if ((await fetchOne(issuer, null)) !== "split") return;
      split.add(key);
    }
    // Split: the part for the mark asked about, and only where one was.
    if (m) await fetchOne(issuer, m[0]!);
  };
  const answer = (mark: string, issuer: string): "cancelled" | "clear" | "unknown" => {
    const m = cleanMark(mark);
    if (!m || !issuers.some((i) => i.pubkey === issuer)) return "unknown";
    load();
    const at = now();
    const known = said(m, issuer, at);
    // Fetched when there is none, when what is kept is out of date or doesn't cover the mark, or is more than an hour old.
    if (known.said === "unknown" || known.issued === null || at - known.issued >= CANCELLED_FRESH_SECONDS) void refresh(issuer, m);
    // On the list, nothing draws it, so nothing would ask again: asked here, each hour, for as long as it is on it.
    const k = `${issuer} ${m}`;
    if (known.said === "cancelled" && !again.has(k)) {
      const left = known.issued === null ? 0 : known.issued + CANCELLED_FRESH_SECONDS - at;
      again.set(
        k,
        setTimeout(() => {
          again.delete(k);
          if (said(m, issuer, now()).said === "cancelled") answer(m, issuer);
        }, Math.min(CANCELLED_FRESH_SECONDS, left > 0 ? left : CANCELLED_FRESH_SECONDS) * 1000),
      );
    }
    return known.said;
  };
  return {
    answer,
    take(event) {
      load();
      const took = take(event) === true;
      if (took) {
        save();
        changed();
      }
      return took;
    },
    refresh,
    onChange(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
