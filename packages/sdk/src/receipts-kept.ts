/**
 * What somebody bought stays in their hand when nobody answers: the receipts this page has checked, kept on the device
 * (selling.ts uses them; docs/plans/selling-a-paid-item-and-skin.md).
 *
 * One account's at a time, whoever is signed in here. Another account's take their place, and they go when that account
 * signs out (signer.ts says when; a page that signs people in its own way calls `forgetReceipts`). Nothing read from here
 * is believed: whoever reads one checks it as if it had just come, its signature too.
 */
import type { NostrEvent } from "@nswp/core";

type ReceiptStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export interface KeptReceipt {
  readonly event: NostrEvent;
  readonly proof: string | null;
}

export const RECEIPTS_KEPT = {
  key: "nswp:receipts",
  /** So many things' receipts at most, the newest. */
  most: 64,
  /** A longer text than this isn't read, and isn't written. */
  chars: 400_000,
} as const;

export const receiptStore = (): ReceiptStore | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // a page that may keep nothing
  }
};

type KeptEntry = [thing: string, event: NostrEvent, proof: string | null];

/** What is kept for this account, oldest first; nothing for any other. */
function receiptsOf(me: string, store: ReceiptStore | null): KeptEntry[] {
  try {
    const text = store?.getItem(RECEIPTS_KEPT.key);
    if (!text || text.length > RECEIPTS_KEPT.chars) return [];
    const kept = JSON.parse(text) as { me?: unknown; things?: unknown } | null;
    if (!me || kept?.me !== me || !Array.isArray(kept.things)) return [];
    return kept.things.filter((e): e is KeptEntry => Array.isArray(e) && typeof e[0] === "string" && !!e[1] && typeof e[1] === "object" && (e[2] === null || typeof e[2] === "string")).slice(-RECEIPTS_KEPT.most);
  } catch {
    return [];
  }
}

const writeReceipts = (me: string, things: KeptEntry[], store: ReceiptStore | null): void => {
  try {
    const text = JSON.stringify({ me, things: things.slice(-RECEIPTS_KEPT.most) });
    if (!things.length) store?.removeItem(RECEIPTS_KEPT.key);
    else if (text.length <= RECEIPTS_KEPT.chars) store?.setItem(RECEIPTS_KEPT.key, text);
  } catch {
    /* no room: it is asked for again next time */
  }
};

/** The receipt kept for this account and thing, unchecked. */
export function readKeptReceipt(me: string, thing: string, store: ReceiptStore | null): KeptReceipt | null {
  const got = receiptsOf(me, store).find((e) => e[0] === thing);
  return got ? { event: got[1], proof: got[2] } : null;
}

/** Keep one that was just checked. */
export function keepReceipt(me: string, thing: string, got: KeptReceipt, store: ReceiptStore | null): void {
  const all = receiptsOf(me, store);
  const had = all.find((e) => e[0] === thing);
  if (had && had[1].id === got.event.id && had[2] === got.proof) return;
  writeReceipts(me, [...all.filter((e) => e !== had), [thing, got.event, got.proof]], store);
}

/** One that was taken back: gone from here too. Only that one: another tab may have kept a newer one for the same thing. */
export function dropReceipt(me: string, thing: string, id: string, store: ReceiptStore | null): void {
  const all = receiptsOf(me, store);
  const left = all.filter((e) => e[0] !== thing || e[1].id !== id);
  if (left.length < all.length) writeReceipts(me, left, store);
}

/**
 * Take every kept receipt off this device but `except`'s: null, or left out, all of them. Called as somebody signs out,
 * or as another account signs in. The kit's own signer calls it; a page with its own way of signing in calls it itself.
 */
export function forgetReceipts(except: string | null = null, store: ReceiptStore | null = receiptStore()): void {
  try {
    if (!except || !receiptsOf(except, store).length) store?.removeItem(RECEIPTS_KEPT.key);
  } catch {
    /* nothing can be kept here */
  }
}
