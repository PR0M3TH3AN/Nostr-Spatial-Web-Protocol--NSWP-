/**
 * Whether a paid thing someone holds or wears is drawn on them, for everyone else (protocol/10-identity.md, "A paid
 * thing held or worn shows its proof"; docs/plans/selling-a-paid-item-and-skin.md, "Shown to others").
 *
 * A thing is paid where its own signed note sells it (`readThingForSale`), read by the kit that draws it, never on the
 * wearer's word. A paid thing is drawn on a member only beside a proof that checks out (`readProof`): signed by a
 * believed service for this thing and the key their checked pass names, not run out, and with that service's list of
 * cancelled receipts in date and not naming it. Anything else, and they are seen holding or wearing nothing, as with
 * an item a world refuses: nobody is told, and nothing is asked again until they show a new proof. A guest (no checked
 * pass) can't show one. A free thing, and every thing while selling is closed (`SELLING_OPEN`), is drawn as always.
 *
 * The work follows who is seen, not how many are in the room: a member's proofs are checked only when one of their
 * things is about to be drawn, each signature once (two at most per member: their word doesn't name its thing, so a
 * thing is tried against each), and then only the end and the list are looked at again. Whoever draws is told when an
 * answer may have changed: a newer cancelled list, a proof running out, and an hour on from a paid thing drawn, so the
 * list is asked again by then and a receipt taken back is put away within the hour.
 */
import { readProof, readThingForSale, SELLING_OPEN, type NostrEvent, type ReceiptIssuer } from "@nswp/core";
import { CANCELLED_FRESH_SECONDS, type CancelledKeeper } from "./cancelled.js";

export interface PaidShownOptions {
  /** A thing's signed note, the newest known (the item store's `note`). */
  note(thing: string): NostrEvent | null;
  /** The cancelled lists, kept for the visit (`createCancelled`). */
  cancelled: CancelledKeeper;
  /** The services believed, for things for sale and proofs. Left out, the kit's own. */
  issuers?: readonly ReceiptIssuer[];
  /** The platform this kit sells through, where a note names several. */
  platform?: string;
  /** Now, in seconds. */
  now?: () => number;
  /** Whether selling is open. Left out, the kit's `SELLING_OPEN`: closed, every thing is drawn as always. */
  open?: boolean;
}

/** Who holds or wears it: the key their checked pass names (none for a guest), and the proofs they showed. */
export interface Shower {
  readonly identity?: string;
  readonly proofs?: readonly string[];
}

export interface PaidShown {
  /** Whether this thing is drawn on this member now. */
  shows(member: Shower, thing: string): boolean;
  /** Whether this thing is paid, to this kit: drawn only beside a proof. */
  paid(thing: string): boolean;
  /** Told whenever an answer may have changed: a newer cancelled list, a proof running out, or an hour on. */
  onChange(fn: () => void): () => void;
}

/** Signatures checked, kept so none is checked twice: at most this many, then the oldest go. */
const CHECKED_MOST = 512;

export function createPaidShown(o: PaidShownOptions): PaidShown {
  const open = o.open ?? SELLING_OPEN;
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  const issuers = o.issuers;
  /** A proof as checked for one thing and one holder: its end, mark and service, or null where it isn't theirs. */
  const checked = new Map<string, { ends: number | null; mark: string; issuer: string } | null>();
  const listeners = new Set<() => void>();
  let wake: ReturnType<typeof setTimeout> | undefined;
  let wakeAt = Infinity;
  const changed = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        /* one listener's fault stops no other */
      }
    }
  };
  o.cancelled.onChange(changed);
  /** Be told again when a proof that holds now runs out, so the thing is put away then. */
  const wakeBy = (ends: number) => {
    if (ends >= wakeAt) return;
    wakeAt = ends;
    clearTimeout(wake);
    wake = setTimeout(() => {
      wakeAt = Infinity;
      changed();
    }, Math.max(0, Math.min(2_147_000_000, (ends - now()) * 1000 + 50)));
  };
  const paid = (thing: string): boolean => {
    if (!open) return false;
    const note = o.note(thing);
    if (!note) return false;
    return readThingForSale(note, thing, { ...(issuers ? { issuers } : {}), ...(o.platform ? { platform: o.platform } : {}) }).ok;
  };
  /** The signature of one proof for one thing and one holder, checked once. */
  const signed = (word: string, thing: string, holder: string) => {
    const k = `${holder}\n${thing}\n${word}`;
    if (checked.has(k)) return checked.get(k)!;
    // The list's answer is asked afresh each time; here it only lets the signature be read.
    const read = readProof(word, { thing, holder, now: 0, cancelled: () => "clear", ...(issuers ? { issuers } : {}) });
    const got = read.ok ? { ends: read.proof.ends, mark: read.proof.mark, issuer: read.proof.issuer.pubkey } : null;
    if (checked.size >= CHECKED_MOST) checked.delete(checked.keys().next().value!);
    checked.set(k, got);
    return got;
  };
  return {
    paid,
    shows(member, thing) {
      if (!paid(thing)) return true;
      const holder = member.identity;
      if (!holder) return false;
      const at = now();
      for (const word of member.proofs ?? []) {
        const proof = signed(word, thing, holder);
        if (!proof || (proof.ends !== null && at >= proof.ends)) continue;
        if (o.cancelled.answer(proof.mark, proof.issuer) !== "clear") continue;
        if (proof.ends !== null) wakeBy(proof.ends);
        // Looked at again within the hour, so a newer list is asked for while it is drawn.
        wakeBy(at + CANCELLED_FRESH_SECONDS);
        return true;
      }
      return false;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
