/**
 * The newest list of cancelled receipts, kept for a visit (docs/plans/selling-a-paid-item-and-skin.md, "A receipt
 * taken back"; the reading itself is `@nswp/core`'s `readCancelled`).
 *
 * Before a paid thing is drawn on someone else, the kit asks this whether the proof beside it was taken back. The
 * answer comes from one signed list per service, never from a question about that one receipt, so nothing here tells
 * the service who is seen with what. This keeps, for each service, the newest copy whose signature it checked (never
 * an older one, so an old copy can't be replayed to un-cancel something), and fetches a newer one only when it needs
 * one: the first time a paid thing on someone is about to be drawn, and again whenever the copy in hand is more than
 * an hour old (`CANCELLED_FRESH_SECONDS`). One fetch per service every five minutes at most, whatever the size of the
 * room. Two times, then, and apart: how fresh a copy is (an hour), which is how soon a cancel is seen by others while
 * the service answers; and how long it may still be used when no newer one can be had (its `validUntil`, a day), which
 * is how long the service can be away before paid things stop being drawn on others. A copy handed in from anywhere else
 * (a relay, a test) is taken the same way, since its signature is what counts.
 *
 * Its answer for a mark is `cancelled`, `clear`, or `unknown`; only `clear` lets a paid thing be drawn on someone else.
 */
import { CANCELLED_ROUTE, cancelledAnswer, cleanMark, readCancelled, RECEIPT_ISSUERS, type CancelledList, type ReceiptIssuer } from "@nswp/core";

/** Where copies of a service's list come from: one note, a few (the parts of a split list), or nothing. */
export type CancelledSource = (issuer: ReceiptIssuer) => Promise<unknown>;

export interface CancelledOptions {
  /** The services believed. Left out, the kit's own. */
  issuers?: readonly ReceiptIssuer[];
  /** Where a copy is fetched from. Left out, the service's own route (`GET <service>/v1/cancelled`). */
  source?: CancelledSource;
  /** Now, in seconds. */
  now?: () => number;
}

export interface CancelledKeeper {
  /** What the newest copy says of one mark, from the service with this key. Fetches a newer copy when it needs one. */
  answer(mark: string, issuer: string): "cancelled" | "clear" | "unknown";
  /** Take a copy from anywhere: kept where it is believed, signed, and newer than the one kept. Says whether it was. */
  take(event: unknown): boolean;
  /** Fetch now, where the last try isn't too recent. Resolves when it is done. */
  refresh(issuer: string): Promise<void>;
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

/** The service's own route, asked as anyone. Its answer is the signed note itself. */
export async function fetchCancelled(issuer: ReceiptIssuer): Promise<unknown> {
  if (typeof fetch !== "function") return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(`${issuer.service}${CANCELLED_ROUTE}`, { credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", signal: ctl.signal });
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
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  /** The newest copy for each service and part: `<key> *` for a whole list, `<key> <digit>` for one part. */
  const kept = new Map<string, CancelledList>();
  /** For each service, when a fetch may next be tried, and the one under way. */
  const nextTry = new Map<string, number>();
  const fetching = new Map<string, Promise<void>>();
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
   * be the newer once the service splits or joins its list. A cancellation on either counts; otherwise either one
   * in date that covers the mark makes it clear. Also when the newer of them was issued, to tell how fresh it is.
   */
  const said = (mark: string, issuer: string, at: number): { said: "cancelled" | "clear" | "unknown"; issued: number | null } => {
    const copies = [kept.get(`${issuer} *`), kept.get(`${issuer} ${mark[0]}`)].filter((c): c is CancelledList => !!c);
    const answers = copies.map((c) => cancelledAnswer(c, mark, at));
    const issued = copies.length ? Math.max(...copies.map((c) => c.issuedAt)) : null;
    return { said: answers.includes("cancelled") ? "cancelled" : answers.includes("clear") ? "clear" : "unknown", issued };
  };
  const take = (event: unknown): boolean => {
    const read = readCancelled(event, { issuers });
    if (!read.ok) return false;
    const k = `${read.list.issuer.pubkey} ${read.list.part ?? "*"}`;
    const had = kept.get(k);
    // Never an older copy, nor another of the same moment: only a newer one can say more.
    if (had && had.signedAt >= read.list.signedAt) return false;
    kept.set(k, read.list);
    return true;
  };
  const refresh = (key: string): Promise<void> => {
    const issuer = issuers.find((i) => i.pubkey === key);
    if (!issuer) return Promise.resolve();
    const under = fetching.get(key);
    if (under) return under;
    if (now() < (nextTry.get(key) ?? 0)) return Promise.resolve();
    nextTry.set(key, now() + CANCELLED_RETRY_SEC);
    const going = (async () => {
      let got: unknown = null;
      try {
        got = await source(issuer);
      } catch {
        got = null;
      }
      let any = false;
      for (const copy of Array.isArray(got) ? got.slice(0, 16) : [got]) any = take(copy) || any;
      if (any) changed();
    })().finally(() => fetching.delete(key));
    fetching.set(key, going);
    return going;
  };
  return {
    answer(mark, issuer) {
      const m = cleanMark(mark);
      if (!m || !issuers.some((i) => i.pubkey === issuer)) return "unknown";
      const at = now();
      const known = said(m, issuer, at);
      // Fetched when there is none, when what is kept is out of date or doesn't cover the mark, or is more than an hour
      // old. A cancellation once seen is never un-seen, so it needs no newer copy.
      if (known.said !== "cancelled" && (known.said === "unknown" || known.issued === null || at - known.issued >= CANCELLED_FRESH_SECONDS)) void refresh(issuer);
      return known.said;
    },
    take(event) {
      const took = take(event);
      if (took) changed();
      return took;
    },
    refresh,
    onChange(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
