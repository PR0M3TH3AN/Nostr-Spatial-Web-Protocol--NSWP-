/**
 * A paid thing, to a visitor: what it is to them, and buying it (docs/plans/selling-a-paid-item-and-skin.md, step 1).
 *
 * A thing is for sale where its maker's own note says so, sold through a platform (`readThingForSale`): the note is
 * its listing. To a visitor it is one of four things, the same wherever it is shown:
 * - `free`: its note doesn't sell it;
 * - `not-known`: it is for sale, and whether they have it hasn't been answered yet (or can't be: nobody signed in);
 * - `for-sale`: it is for sale, and they have no receipt for it;
 * - `yours`: they hold a receipt for it that this kit checked itself (BitUnlock's signature, this thing, this
 *   holder, not run out), until when it runs out.
 *
 * Whether they have it is asked of their own sign-in address (`have`), once per thing per visit, and never believed
 * without the receipt. Buying is the sign-in address's own panel (`buy`): the world never presses it. Nothing here
 * moves money or holds a key.
 */
import { readReceipt, readThingForSale, SELLING_OPEN, type NostrEvent, type Receipt, type ReceiptIssuer, type ThingForSale } from "@nswp/core";
import { certain, CHECKING_PAID, closedWord, NO_RECEIPT_YET, NOT_PAID, paymentClosed } from "./pay-answer.js";
import type { BuyAnswer } from "./signer.js";

/**
 * What a visitor's sign-in address answers about purchases: the kit's own signer's `have`, `buy` and `buyAnswer`. One
 * with no `buyAnswer` (a stand-in) can only say bought or not, and a "not" of its is never taken for "nothing was paid".
 */
export interface SellingSigner {
  have(listing: string): Promise<(Receipt & { event: NostrEvent; proof?: string | null }) | null>;
  buy(listing: string): Promise<(Receipt & { event: NostrEvent; proof?: string | null }) | null>;
  buyAnswer?(listing: string): Promise<BuyAnswer>;
}

/** What came of pressing Buy, in words for them. */
export interface Buying {
  ok: boolean;
  said: string;
  /**
   * Where they paid and the receipt wasn't there yet: what to say once the looking is over (it came, or it didn't).
   * Null where there is nothing left to say, such as when they pressed Buy again meanwhile.
   */
  later?: Promise<string | null>;
}

/** How long after a payment with no receipt it is looked for again, each after the last, in milliseconds. */
export const LOOK_AGAIN_MS: readonly number[] = [4_000, 10_000, 20_000, 40_000, 90_000];

/** For anything but a certain answer: true whether or not they paid, and it says how to find out. */
const UNSURE = "That didn't finish. If you did pay, press Buy again: what you paid is looked for first, and you see what is left to pay before anything goes.";

type Closed = "checking" | "unknown" | "looked";

export type SaleAnswer =
  | { readonly is: "free" }
  | { readonly is: "not-known"; readonly thing: ThingForSale }
  /**
   * `unfinished`: they paid toward it this visit, and no receipt has come yet. `closed`: its page was closed with nothing
   * said. "checking" while their sign-in address may still say how it ended; "unknown" until it has been looked for,
   * which is what the next `buy` does; and then "looked".
   */
  | { readonly is: "for-sale"; readonly thing: ThingForSale; readonly unfinished?: true; readonly closed?: Closed }
  | { readonly is: "yours"; readonly thing: ThingForSale; readonly until: number | null; readonly receipt: NostrEvent; readonly proof: string | null };

export interface SellingOptions {
  /** A thing's signed note, the newest known (the item store's `note`). */
  note(thing: string): NostrEvent | null;
  /** The visitor's sign-in address, where they are signed in. Null for a guest or a page with none. */
  signer(): SellingSigner | null;
  /** Who the visitor is: the key their receipts name. */
  me(): string | null;
  /** The services believed. For a trial against a sandbox; left out, the kit's own. */
  issuers?: readonly ReceiptIssuer[];
  /** The platform this kit sells through, where its note names several. Left out, the first it names. */
  platform?: string;
  /** Now, in seconds. */
  now?: () => number;
  /**
   * Whether this sells at all. Left out, the kit's `SELLING_OPEN`, which is false: then every thing is free here,
   * nothing is asked of their sign-in address, and nothing is bought. Only a trial against a sandbox passes true.
   */
  open?: boolean;
}

export interface Selling {
  /** What a thing is to this visitor now. Asks their sign-in address once, the first time, where it can. */
  answer(thing: string): SaleAnswer;
  /**
   * Buy it, on the sign-in address's own panel. Says what happened, in words for them. Where its page was closed with
   * nothing said (`closed: "unknown"`), this only looks for the receipt: no question is put to them, and nothing is paid.
   * `meanwhile` is told what to say before it is over: that it is being checked whether anything was paid.
   */
  buy(thing: string, meanwhile?: (words: string) => void): Promise<Buying>;
  /** Told whenever an answer changes. */
  onChange(fn: () => void): () => void;
  /**
   * This visitor's own thing, as the room is told of it: null where it is free here; else the proof they show beside
   * it, or null where they have none (not theirs, not known yet, or no proof came with the receipt).
   */
  own(thing: string): { proof: string | null } | null;
}

/** A price in words: "1,000 sats", and how long it lasts where it has a term. */
export function salePrice(thing: Pick<ThingForSale, "sats" | "term">): string {
  const sats = `${thing.sats.toLocaleString("en-US")} sat${thing.sats === 1 ? "" : "s"}`;
  if (thing.term === null) return sats;
  const days = thing.term / 86_400;
  return Number.isInteger(days) ? `${sats} for ${days} day${days === 1 ? "" : "s"}` : `${sats} for ${Math.round(thing.term / 3600)} hours`;
}

/** Ask to buy, and what became of it; of a stand-in that only says bought or not, a "not" is nothing certain. */
const buyFrom = async (signer: SellingSigner, thing: string): Promise<BuyAnswer> => {
  if (signer.buyAnswer) return signer.buyAnswer(thing);
  const got = await signer.buy(thing);
  return got ? { is: "bought", delivery: null, ...got, proof: got.proof ?? null } : { is: "unanswered" };
};

export function createSelling(o: SellingOptions): Selling {
  const open = o.open ?? SELLING_OPEN;
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  /** Their receipt for each thing, as checked, and its proof; null where they were answered "none". Asked once per visit, per key. */
  const answered = new Map<string, { event: NostrEvent; proof: string | null } | null>();
  const asking = new Set<string>();
  /** Paid toward, with no receipt yet, per key: the looking under way for each, so that a newer one ends the older. */
  const unfinished = new Map<string, object>();
  /** Its page was closed with nothing said, per key (`SaleAnswer.closed`). */
  const unsure = new Map<string, Closed>();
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
  const forSale = (thing: string): ThingForSale | null => {
    // Closed, nothing is for sale: every thing is as it always was.
    if (!open) return null;
    const note = o.note(thing);
    if (!note) return null;
    const read = readThingForSale(note, thing, { ...(o.issuers ? { issuers: o.issuers } : {}), ...(o.platform ? { platform: o.platform } : {}) });
    return read.ok ? read.thing : null;
  };
  /** A receipt as this kit believes one: for this thing, this visitor's, from a believed service, not run out. */
  const check = (thing: string, event: NostrEvent | null): { until: number | null } | null => {
    const me = o.me();
    if (!event || !me) return null;
    const r = readReceipt(event, { listing: thing, buyer: me, now: now(), ...(o.issuers ? { issuers: o.issuers } : {}) });
    return r.ok ? { until: r.receipt.expiresAt } : null;
  };
  const key = (thing: string) => `${o.me() ?? ""} ${thing}`;
  const ask = (thing: string) => {
    const signer = o.signer();
    const k = key(thing);
    if (!signer || !o.me() || answered.has(k) || asking.has(k)) return;
    asking.add(k);
    void signer
      .have(thing)
      .then((r) => answered.set(k, r ? { event: r.event, proof: r.proof ?? null } : null), () => answered.set(k, null))
      .finally(() => {
        asking.delete(k);
        changed();
      });
  };
  /**
   * Look for the receipt of something paid for, a few times, by itself. Their sign-in address is asked as `have` asks:
   * no question is put to them and nothing is paid. Stopped by a receipt, a newer purchase of it, or another account.
   */
  const lookAgain = async (thing: string, k: string, name: string): Promise<string | null> => {
    const mine = {};
    unfinished.set(k, mine);
    changed();
    for (const ms of LOOK_AGAIN_MS) {
      await new Promise((ok) => setTimeout(ok, ms));
      if (unfinished.get(k) !== mine || key(thing) !== k) return null;
      const got = (await o.signer()?.have(thing).catch(() => null)) ?? null;
      if (unfinished.get(k) !== mine || key(thing) !== k) return null;
      if (!got || !check(thing, got.event)) continue;
      keep(k, got);
      return `The receipt came: ${name} is yours, in every world.`;
    }
    return `No receipt for ${name} yet. Press Buy again to look for it: what you paid is looked for first, and you see what is left to pay before anything goes.`;
  };
  const keep = (k: string, got: { event: NostrEvent; proof?: string | null }): void => {
    answered.set(k, { event: got.event, proof: got.proof ?? null });
    unfinished.delete(k);
    unsure.delete(k);
    changed();
  };
  /** At their press: whether it is theirs after all. */
  const lookNow = async (thing: string, k: string, name: string): Promise<Buying> => {
    const got = (await o.signer()?.have(thing).catch(() => null)) ?? null;
    const theirs = key(thing) === k ? got : null;
    if (theirs && check(thing, theirs.event)) keep(k, theirs);
    if (check(thing, answered.get(k)?.event ?? null)) return { ok: true, said: `${name} is yours, in every world.` };
    if (unsure.has(k)) unsure.set(k, "looked");
    changed();
    return { ok: false, said: NO_RECEIPT_YET };
  };
  /** Its page was closed with nothing said: looked for by itself a few times, and an answer that comes after all counts. */
  const afterClosed = (thing: string, k: string, name: string, later: Promise<BuyAnswer>): Promise<string | null> => {
    unsure.set(k, "unknown");
    return new Promise((say) => {
      // Nothing found, and no word that they paid: they may only have closed it, so nothing is said minutes later.
      void lookAgain(thing, k, name).then((words) => {
        if (!words || !unsure.has(k)) return say(words);
        unsure.set(k, "looked");
        changed();
        say(null);
      });
      const mine = unfinished.get(k);
      void later.then((a) => {
        // Another purchase of it since, a receipt already, or another account: nothing left to say here.
        if (unfinished.get(k) !== mine || key(thing) !== k) return;
        if (a.is === "bought" && check(thing, a.event)) {
          keep(k, a);
          say(`${name} is yours, in every world.`);
        } else if (a.is === "bought" || a.is === "unconfirmed") {
          // Paid, by their sign-in address's own word: the looking goes on, and says how it ended.
          unsure.delete(k);
          changed();
        } else if (a.is === "declined") {
          unfinished.delete(k);
          unsure.delete(k);
          changed();
          say(NOT_PAID);
        }
      });
    });
  };
  return {
    answer(thing) {
      const sale = forSale(thing);
      if (!sale) return { is: "free" };
      const k = key(thing);
      if (!answered.has(k)) {
        ask(thing);
        return { is: "not-known", thing: sale };
      }
      const got = answered.get(k) ?? null;
      const held = check(thing, got?.event ?? null);
      return held && got ? { is: "yours", thing: sale, until: held.until, receipt: got.event, proof: got.proof } : { is: "for-sale", thing: sale, ...(unfinished.has(k) ? { unfinished: true as const } : {}), ...(unsure.has(k) ? { closed: unsure.get(k)! } : {}) };
    },
    own(thing) {
      const a = this.answer(thing);
      if (a.is === "free") return null;
      return { proof: a.is === "yours" ? a.proof : null };
    },
    async buy(thing, meanwhile) {
      const sale = forSale(thing);
      if (!sale) return { ok: false, said: "That isn't for sale." };
      const signer = o.signer();
      if (!signer || !o.me()) return { ok: false, said: "Sign in to buy it: what you buy goes with you to every world." };
      const k = key(thing);
      if (unsure.get(k) === "checking") return { ok: false, said: CHECKING_PAID };
      if (unsure.get(k) === "unknown") return lookNow(thing, k, sale.name);
      let answer = await buyFrom(signer, thing).catch((): BuyAnswer => ({ is: "unanswered" }));
      const later = answer.is === "unanswered" ? answer.later : undefined;
      if (later) {
        unsure.set(k, "checking");
        changed();
        meanwhile?.(CHECKING_PAID);
        let heard: BuyAnswer | null = null;
        void later.then((a) => (heard = a), () => {});
        answer = (await closedWord(later)) ?? answer;
        if (answer.is === "unanswered" && key(thing) === k) {
          // No word of it: whether they hold it already, before saying that nobody knows. Still "checking" meanwhile, so
          // that nothing offers it again; a word that comes while it is looked for counts too.
          const got = (await signer.have(thing).catch(() => null)) ?? null;
          if (key(thing) === k && got && check(thing, got.event)) {
            keep(k, got);
            return { ok: true, said: `${sale.name} is yours, in every world.` };
          }
          answer = certain(heard as BuyAnswer | null) ?? answer;
        }
        if (answer.is === "declined") {
          unsure.delete(k);
          changed();
          return { ok: false, said: NOT_PAID };
        }
        if (key(thing) !== k) {
          // Another account now: whoever comes back to this one is told that it isn't known, and may look.
          unsure.set(k, "unknown");
          changed();
          return { ok: false, said: UNSURE };
        }
        if (answer.is === "unanswered") return { ok: false, said: paymentClosed(sale.sats), later: afterClosed(thing, k, sale.name, later) };
        // Known now: what follows says which, and draws it.
        unsure.delete(k);
        if (answer.is === "refused") changed();
      }
      if (answer.is === "bought" && check(thing, answer.event)) {
        keep(k, answer);
        return { ok: true, said: `${sale.name} is yours, in every world.` };
      }
      // Paid, by their sign-in address's own word, whether or not what came with it is a receipt this kit believes.
      if (answer.is === "bought" || answer.is === "unconfirmed") return { ok: false, said: "Paid, but the receipt isn't here yet. Don't pay again: it is being looked for.", later: lookAgain(thing, k, sale.name) };
      // Said only of a no that is certain, and before any payment. Of something paid toward before, that nothing more was.
      if (answer.is === "declined") return { ok: false, said: unfinished.has(k) ? `Nothing more was charged for ${sale.name}. Press Buy again when you want to finish it.` : `Not bought: nothing was charged for ${sale.name}.` };
      // Their sign-in address's own words, where it gives any: it knows what was paid, and this page doesn't.
      return { ok: false, said: answer.is === "refused" ? answer.words : UNSURE };
    },
    onChange(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
