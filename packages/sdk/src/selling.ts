/**
 * A paid thing, to a visitor: what it is to them, and buying it (docs/plans/selling-a-paid-item-and-skin.md, step 1).
 *
 * A thing is for sale where its maker's own note says so, sold through a platform (`readThingForSale`): the note is
 * its listing. To a visitor it is one of five things, the same wherever it is shown:
 * - `free`: its note says nothing of a sale (`saysForSale`);
 * - `not-here`: its note says it is for sale, and this page can't sell it: the kit doesn't sell yet (`SELLING_OPEN`),
 *   or can't read that sale, such as one written by newer rules. It can be looked at, and is held and worn only by
 *   someone who has it;
 * - `not-known`: it is for sale, and whether they have it hasn't been answered yet (or can't be: nobody signed in);
 * - `for-sale`: it is for sale, and they have no receipt for it;
 * - `yours`: they hold a receipt for it that this kit checked itself (BitUnlock's signature, this thing, this
 *   holder, not run out), until when it runs out.
 *
 * Whether they have it is asked of their own sign-in address (`have`), once per thing per visit, and never believed
 * without the receipt. No answer is never taken for "they don't": it is asked again by itself until one comes (`ASK_AGAIN_MS`), and at
 * once when they press for the thing. A receipt once checked is kept on the device (receipts-kept.ts): on their next visit
 * the thing is theirs at once, whether or not anybody answers. Neither silence nor a "none" ends that, since their sign-in
 * address may say "none" of something held until its page has been shown here. What ends it is the receipt itself: its
 * last day, or the selling service's signed list of cancelled receipts (cancelled.ts). Buying is the sign-in address's own panel (`buy`): the world never presses it. Nothing here
 * moves money or holds a key.
 */
import { cancelledMark, readReceipt, readThingForSale, saysForSale, SELLING_OPEN, type NostrEvent, type Receipt, type ReceiptIssuer, type ThingForSale } from "@nswp/core";
import { certain, CHECKING_PAID, closedWord, NO_RECEIPT_YET, NOT_PAID, paymentClosed } from "./pay-answer.js";
import { createCancelled, type CancelledKeeper } from "./cancelled.js";
import { dropReceipt, keepReceipt, readKeptReceipt, receiptStore, type KeptReceipt } from "./receipts-kept.js";
import type { BuyAnswer, HaveAnswer } from "./signer.js";

/**
 * What a visitor's sign-in address answers about purchases: the kit's own signer's `have`, `buy`, `buyAnswer` and
 * `haveAnswer`. One with no `buyAnswer` (a stand-in) can only say bought or not, and a "not" of its is never taken for
 * "nothing was paid". One with no `haveAnswer` says "they don't" by null, and "no answer" by failing.
 */
export interface SellingSigner {
  have(listing: string): Promise<(Receipt & { event: NostrEvent; proof?: string | null }) | null>;
  buy(listing: string): Promise<(Receipt & { event: NostrEvent; proof?: string | null }) | null>;
  buyAnswer?(listing: string): Promise<BuyAnswer>;
  haveAnswer?(listing: string): Promise<HaveAnswer>;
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

/**
 * Where no answer came to whether they have a thing, or to who is there: how long until it is asked again, each after the
 * last, in milliseconds. The last goes on for as long as the page is open.
 */
export const ASK_AGAIN_MS: readonly number[] = [5_000, 15_000, 45_000, 120_000, 300_000];
const askAgainAfter = (times: number): number => ASK_AGAIN_MS[Math.min(times, ASK_AGAIN_MS.length) - 1]!;

/** For anything but a certain answer: true whether or not they paid, and it says how to find out. */
const UNSURE = "That didn't finish. If you did pay, press Buy again: what you paid is looked for first, and you see what is left to pay before anything goes.";

/**
 * Why it isn't known whether they have a thing: `sign-in`, nobody is signed in; `again`, no answer came, to that or to who
 * is there, and it is asked again by itself until one does.
 */
export type SaleWaits = "sign-in" | "again";
type Closed = "checking" | "unknown" | "looked";

export type SaleAnswer =
  | { readonly is: "free" }
  /** `asking`: whether they have it is being asked just now. */
  | { readonly is: "not-here"; readonly asking: boolean; readonly waits?: SaleWaits }
  | { readonly is: "not-known"; readonly thing: ThingForSale; readonly waits?: SaleWaits }
  /**
   * `unfinished`: they paid toward it this visit, and no receipt has come yet. `closed`: its page was closed with nothing
   * said. "checking" while their sign-in address may still say how it ended; "unknown" until it has been looked for,
   * which is what the next `buy` does; and then "looked".
   */
  | { readonly is: "for-sale"; readonly thing: ThingForSale; readonly unfinished?: true; readonly closed?: Closed }
  /** `thing` is null where this page can't sell it, and so has read no more of its sale than that there is one. */
  | { readonly is: "yours"; readonly thing: ThingForSale | null; readonly until: number | null; readonly receipt: NostrEvent; readonly proof: string | null };

/** What is said of a thing that is for sale, where this page can't sell it. */
export const NOT_SOLD_HERE = "This world can't sell this yet.";

/** Said at "Look again" where their sign-in address gave no answer: that isn't a no, so it stays to be looked for. */
export const NOT_LOOKED = "Couldn't look for it just now. Press \"Look again\" in a moment.";

/** What is said of a thing for sale while it isn't known whether they have it. */
export const SALE_WAITS: Readonly<Record<SaleWaits, string>> = {
  "sign-in": "This is for sale. Sign in if you have it already.",
  again: "Can't check right now whether this is yours. It tries again by itself.",
};

/** What a page knows of whether anybody is signed in at all, for telling "nobody" from "nothing heard yet". */
export interface SellingWho {
  /** Whether their sign-in address has said who is there, or that nobody is. True on a page with none. */
  heard(): boolean;
  /** Ask it again, where it is silent. Called by itself with growing gaps (`ASK_AGAIN_MS`), and at a press. */
  ask(): void;
  /** Told when that may have changed. */
  onChange?(fn: () => void): () => void;
}

export interface SellingOptions {
  /** A thing's signed note, the newest known (the item store's `note`). */
  note(thing: string): NostrEvent | null;
  /** The visitor's sign-in address, where they are signed in. Null for a guest or a page with none. */
  signer(): SellingSigner | null;
  /** Who the visitor is: the key their receipts name. */
  me(): string | null;
  /**
   * Left out, no `me` means that nobody is signed in. A page whose sign-in address may be silent passes it, so that
   * nobody is told to sign in only because nothing was heard. For the kit's own signer: `signerWho` (`nswp-sdk/three`).
   */
  who?: SellingWho;
  /** The services believed. For a trial against a sandbox; left out, the kit's own. */
  issuers?: readonly ReceiptIssuer[];
  /** The platform this kit sells through, where its note names several. Left out, the first it names. */
  platform?: string;
  /** Now, in seconds. */
  now?: () => number;
  /**
   * Whether this sells at all. Left out, the kit's `SELLING_OPEN`, which is false: then nothing is bought here, and a
   * thing for sale is `not-here`, or `yours` where they have it. Only a trial against a sandbox passes true.
   */
  open?: boolean;
  /** The selling services' lists of receipts taken back. Left out, one of its own, first read when something is theirs. */
  cancelled?: CancelledKeeper;
  /** Where checked receipts are kept for their next visit. Left out, this device's `localStorage`; null keeps none. */
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
}

export interface Selling {
  /** Whether this page sells at all (`SellingOptions.open`). */
  readonly open: boolean;
  /** What a thing is to this visitor now. Asks their sign-in address the first time, where it can, until it has answered. */
  answer(thing: string): SaleAnswer;
  /**
   * Whether what a thing is to them is settled, once any asking is over: false only where it is for sale and they
   * couldn't be asked about it yet (nobody is signed in, or their sign-in address isn't ready or gave no answer).
   * `pressed`: they pressed for it, so it is asked now, whenever it would have been asked again.
   */
  settled(thing: string, pressed?: boolean): Promise<boolean>;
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

/** Ask whether they have it; of a stand-in with `have` alone, null is a no, and a failure is no answer. */
const haveFrom = async (signer: SellingSigner, thing: string): Promise<HaveAnswer> => {
  try {
    if (signer.haveAnswer) return await signer.haveAnswer(thing);
    const got = await signer.have(thing);
    return got ? { is: "yours", ...got, proof: got.proof ?? null } : { is: "none" };
  } catch {
    return { is: "unanswered" };
  }
};

export function createSelling(o: SellingOptions): Selling {
  const open = o.open ?? SELLING_OPEN;
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  /** Their receipt for each thing, as checked, and its proof; null where they were answered "none". Answered once per visit, per key. */
  const answered = new Map<string, { event: NostrEvent; proof: string | null } | null>();
  const asking = new Map<string, Promise<void>>();
  /** Asked with no answer, per key: how often, the timer it is asked again by, and whether there was a signer to ask. */
  const silent = new Map<string, { times: number; timer: ReturnType<typeof setTimeout>; asked: boolean }>();
  /** Paid toward, with no receipt yet, per key: the looking under way for each, so that a newer one ends the older. */
  const unfinished = new Map<string, object>();
  /** Its page was closed with nothing said, per key (`SaleAnswer.closed`). */
  const unsure = new Map<string, Closed>();
  /** Of those under way: which their sign-in address answered "none" to since. With no answer at all it wasn't looked for. */
  const none = new Set<string>();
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
    if (!open) return null;
    const note = o.note(thing);
    if (!note) return null;
    const read = readThingForSale(note, thing, { ...(o.issuers ? { issuers: o.issuers } : {}), ...(o.platform ? { platform: o.platform } : {}) });
    return read.ok ? read.thing : null;
  };
  /** Whether a thing's note says it is for sale at all, whether or not this page can sell it. */
  const sold = (thing: string): boolean => saysForSale(o.note(thing));
  const store = o.storage === undefined ? receiptStore() : o.storage;
  let lists: CancelledKeeper | null = null;
  const cancelledLists = (): CancelledKeeper => {
    if (!lists) {
      lists = o.cancelled ?? createCancelled({ now, ...(o.issuers ? { issuers: o.issuers } : {}) });
      lists.onChange(changed);
    }
    return lists;
  };
  /** A receipt as this kit believes one: for this thing, this visitor's, from a believed service, not run out, and not taken back. */
  const check = (thing: string, event: NostrEvent | null): { until: number | null } | null => {
    const me = o.me();
    if (!event || !me) return null;
    const r = readReceipt(event, { listing: thing, buyer: me, now: now(), ...(o.issuers ? { issuers: o.issuers } : {}) });
    if (!r.ok) return null;
    if (cancelledLists().answer(cancelledMark(r.receipt.fulfillment), r.receipt.issuer.pubkey) !== "cancelled") return { until: r.receipt.expiresAt };
    // Off the device, and nothing remembers it: once a newer list no longer names it, it is theirs and kept again.
    dropReceipt(me, thing, event.id, store);
    takenBack.add(key(thing));
    return null;
  };
  const takenBack = new Set<string>();
  /** What was kept on an earlier visit, per key, as read once: checked each time it counts. */
  const earlier = new Map<string, KeptReceipt | null>();
  /** The receipt that makes it theirs now: this visit's, or one kept before. */
  const theirs = (thing: string, k: string): (KeptReceipt & { until: number | null }) | null => {
    const me = o.me();
    if (!me) return null;
    if (!earlier.has(k)) earlier.set(k, readKeptReceipt(me, thing, store));
    for (const got of [answered.get(k), earlier.get(k)]) {
      const held = got ? check(thing, got.event) : null;
      if (got && held) {
        if (takenBack.delete(k)) keepReceipt(me, thing, got, store);
        return { event: got.event, proof: got.proof, until: held.until };
      }
    }
    return null;
  };
  /** Kept for their next visit, where it is one this kit believes, and still this account's. */
  const keepHere = (thing: string, k: string, got: KeptReceipt): void => {
    const me = o.me();
    if (me && key(thing) === k && check(thing, got.event)) keepReceipt(me, thing, got, store);
  };
  const key = (thing: string) => `${o.me() ?? ""} ${thing}`;
  const waits = (k: string): SaleWaits | null => {
    if (!o.me()) return !unheard() ? "sign-in" : justCome() ? null : "again";
    return silent.has(k) ? "again" : null;
  };
  /** Nothing was heard yet of who is there: which isn't that nobody is. */
  const unheard = (): boolean => !o.me() && !!o.who && !o.who.heard();
  /** While that is so, and something for sale was asked about: how often it was asked again, and the timer for the next. */
  let listening: { times: number; timer: ReturnType<typeof setTimeout> } | null = null;
  /** Too soon to call it silent: a page that has just come is being answered. */
  const justCome = (): boolean => unheard() && (!listening || listening.times < 2);
  let hearing = false;
  const heardNow = () => {
    if (!listening || unheard()) return;
    clearTimeout(listening.timer);
    listening = null;
    changed();
  };
  const listen = (atOnce: boolean) => {
    if (!unheard()) return;
    if (!hearing) {
      hearing = true;
      o.who!.onChange?.(heardNow);
    }
    if (atOnce) o.who!.ask();
    if (listening) return;
    const next = (times: number) => {
      const timer = setTimeout(() => {
        if (!unheard()) return heardNow();
        o.who!.ask();
        next(times + 1);
        if (times === 1) changed(); // silent now, and said so
      }, askAgainAfter(times));
      listening = { times, timer };
    };
    next(1);
  };
  /**
   * Asks, unless it is answered or under way, or no answer came and its time to be asked again hasn't come. `atOnce`: now
   * all the same, and after a "none" too, which their sign-in address may say before its page has been shown here.
   */
  const ask = (thing: string, atOnce = false) => {
    if (!o.me()) return listen(atOnce);
    const signer = o.signer();
    const k = key(thing);
    const before = silent.get(k);
    // Known to be theirs to ask, with nobody to ask yet: as no answer, until there is somebody.
    if (!signer && before) return;
    if (answered.get(k) || asking.has(k) || (!atOnce && (answered.has(k) || (before && before.asked)))) return;
    clearTimeout(before?.timer);
    asking.set(
      k,
      (signer ? haveFrom(signer, thing) : Promise.resolve<HaveAnswer>({ is: "unanswered" })).then((r) => {
        asking.delete(k);
        // Bought meanwhile: that is the answer.
        if (r.is !== "unanswered" && !answered.get(k)) answered.set(k, r.is === "yours" ? { event: r.event, proof: r.proof } : null);
        if (r.is === "yours") keepHere(thing, k, { event: r.event, proof: r.proof });
        if (answered.has(k)) silent.delete(k);
        else {
          const times = (silent.get(k)?.times ?? 0) + 1;
          // Of another account by then, it isn't asked: that account's own asking says what it has.
          const again = () => {
            if (key(thing) !== k) return void silent.delete(k);
            if (o.signer()) return ask(thing, true);
            silent.set(k, { times, timer: setTimeout(again, askAgainAfter(times)), asked: false });
          };
          silent.set(k, { times, timer: setTimeout(again, askAgainAfter(times)), asked: !!signer });
        }
        changed();
      }),
    );
  };
  /**
   * Look for the receipt of something paid for, a few times, by itself. Their sign-in address is asked as `have` asks:
   * no question is put to them and nothing is paid. Stopped by a receipt, a newer purchase of it, or another account.
   */
  const lookAgain = async (thing: string, k: string, name: string): Promise<string | null> => {
    const mine = {};
    unfinished.set(k, mine);
    none.delete(k);
    changed();
    for (const ms of LOOK_AGAIN_MS) {
      await new Promise((ok) => setTimeout(ok, ms));
      if (unfinished.get(k) !== mine || key(thing) !== k) return null;
      const signer = o.signer();
      const got = signer ? await haveFrom(signer, thing) : null;
      if (got?.is === "none") none.add(k);
      if (unfinished.get(k) !== mine || key(thing) !== k) return null;
      if (got?.is !== "yours" || !check(thing, got.event)) continue;
      keep(thing, k, got);
      return `The receipt came: ${name} is yours, in every world.`;
    }
    return `No receipt for ${name} yet. Press Buy again to look for it: what you paid is looked for first, and you see what is left to pay before anything goes.`;
  };
  const keep = (thing: string, k: string, got: { event: NostrEvent; proof?: string | null }): void => {
    answered.set(k, { event: got.event, proof: got.proof ?? null });
    keepHere(thing, k, { event: got.event, proof: got.proof ?? null });
    unfinished.delete(k);
    unsure.delete(k);
    clearTimeout(silent.get(k)?.timer);
    silent.delete(k);
    changed();
  };
  /** At their press: whether it is theirs after all. */
  const lookNow = async (thing: string, k: string, name: string): Promise<Buying> => {
    const signer = o.signer();
    const got: HaveAnswer = signer ? await haveFrom(signer, thing) : { is: "unanswered" };
    if (got.is === "yours" && key(thing) === k && check(thing, got.event)) keep(thing, k, got);
    if (check(thing, answered.get(k)?.event ?? null)) return { ok: true, said: `${name} is yours, in every world.` };
    if (got.is === "unanswered") return { ok: false, said: NOT_LOOKED };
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
        if (none.has(k)) unsure.set(k, "looked");
        changed();
        say(null);
      });
      const mine = unfinished.get(k);
      void later.then((a) => {
        // Another purchase of it since, a receipt already, or another account: nothing left to say here.
        if (unfinished.get(k) !== mine || key(thing) !== k) return;
        if (a.is === "bought" && check(thing, a.event)) {
          keep(thing, k, a);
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
    open,
    async settled(thing, pressed = false) {
      if (!sold(thing)) return true;
      ask(thing, pressed);
      if (theirs(thing, key(thing))) return true;
      await asking.get(key(thing));
      return answered.has(key(thing));
    },
    answer(thing) {
      if (!sold(thing)) return { is: "free" };
      const sale = forSale(thing);
      const k = key(thing);
      if (!answered.has(k)) ask(thing);
      const held = theirs(thing, k);
      if (held) return { is: "yours", thing: sale, until: held.until, receipt: held.event, proof: held.proof };
      // Paid toward, or its page closed, this visit: that is said, also where nobody could say whether they had it before.
      if (!answered.has(k) && !(sale && (unfinished.has(k) || unsure.has(k)))) {
        const why = waits(k);
        return { ...(sale ? { is: "not-known" as const, thing: sale } : { is: "not-here" as const, asking: asking.has(k) || justCome() }), ...(why ? { waits: why } : {}) };
      }
      return sale ? { is: "for-sale", thing: sale, ...(unfinished.has(k) ? { unfinished: true as const } : {}), ...(unsure.has(k) ? { closed: unsure.get(k)! } : {}) } : { is: "not-here", asking: false };
    },
    own(thing) {
      const a = this.answer(thing);
      if (a.is === "free") return null;
      return { proof: a.is === "yours" ? a.proof : null };
    },
    async buy(thing, meanwhile) {
      const sale = forSale(thing);
      if (!sale) return { ok: false, said: sold(thing) ? NOT_SOLD_HERE : "That isn't for sale." };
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
          const got = await haveFrom(signer, thing);
          if (key(thing) === k && got.is === "yours" && check(thing, got.event)) {
            keep(thing, k, got);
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
        keep(thing, k, answer);
        return { ok: true, said: `${sale.name} is yours, in every world.` };
      }
      // Paid, by their sign-in address's own word, whether or not what came with it is a receipt this kit believes.
      if (answer.is === "bought" || answer.is === "unconfirmed") return { ok: false, said: "Paid, but the receipt isn't here yet. Don't pay again: it is being looked for.", later: lookAgain(thing, k, sale.name) };
      // Said only of a no that is certain, and before any payment. Of something paid toward before, that nothing more was.
      if (answer.is === "declined") return { ok: false, said: unfinished.has(k) ? `Nothing more was charged for ${sale.name}. Press Buy again when you want to finish it.` : `Not bought: nothing was charged for ${sale.name}.` };
      // Never put to them, so as certain. Of something paid toward before, their sats aren't all still theirs.
      if (answer.is === "refused" && answer.why === "slow" && unfinished.has(k)) return { ok: false, said: `Nothing more was paid for ${sale.name}. Try again in a little while.` };
      // Their sign-in address's own words, where it gives any: it knows what was paid, and this page doesn't.
      return { ok: false, said: answer.is === "refused" ? answer.words : UNSURE };
    },
    onChange(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
