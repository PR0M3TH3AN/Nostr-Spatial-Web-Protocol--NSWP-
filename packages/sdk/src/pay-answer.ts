/**
 * What became of asking the visitor to pay (`signer.payAnswer`, `signer.tipAnswer`, `signer.walletSendAnswer`), and what
 * they are told of it. Only the sign-in address knows whether money went, so nothing here says more than was heard: a
 * question that ran out isn't a no, and may have a payment under way (protocol/10-identity.md, "What a world may say of
 * a payment").
 */

/**
 * - `paid`: by their sign-in address's own word; `proven` is whether `preimage` really is the invoice's proof;
 * - `declined`: certain that nothing was paid: the sign-in address said that they said no, they pressed No here or let a
 *   question drawn here go by, or this page never asked. A refusal that doesn't say why is never this;
 * - `refused`: it ended with no payment told of. Not certain. `words` are the sign-in address's own, to show, where it
 *   gave any. Or it was never asked, since another payment is open, and the words say to finish that one first;
 * - `unanswered`: nothing was heard in time, or their sign-in address doesn't know how it ended. It may have been paid: never offer to pay again without saying so.
 *   With `later`, its page was closed with nothing said: said at once, and `later` is what is heard of it after all.
 */
export type PayAnswer =
  | { readonly is: "paid"; readonly preimage: string | null; readonly proven: boolean }
  | { readonly is: "declined" }
  | { readonly is: "refused"; readonly words: string | null }
  | { readonly is: "unanswered"; readonly later?: Promise<PayAnswer> };

/** Said of a payment nothing was heard of in time. */
export const PAY_UNHEARD = "We didn't hear whether this was paid. Check your wallet before you send it again.";

/** Said once it was looked for after its page was closed, and nothing had come. No receipt doesn't say that nothing was paid. */
export const NO_RECEIPT_YET = "No receipt yet. If you did pay, press Buy again: what you paid is looked for first, and you see what is left to pay before anything goes.";

/** Said first where a payment's page was closed: their sign-in address may still say how it ended. */
export const CHECKING_PAID = "Checking whether anything was paid…";
/** Said where their sign-in address then says that nothing was. Never said without its word. */
export const NOT_PAID = "Not paid.";
/** Beside it on a row, where it was never put to them, since this site had asked too often (`BUY_TOO_OFTEN`, whole). */
export const NOT_PAID_SOON = "Your sats are still yours. Try again in a little while.";
/** How long its word is waited for before a visitor is told that nobody knows. It still counts after that. */
export const CLOSED_WORD_MS = 3000;
/** An answer that says how a payment ended; null where it leaves that open. */
export const certain = <A extends { readonly is: string; readonly words?: string | null }>(a: A | null): A | null =>
  !a || a.is === "unanswered" || (a.is === "refused" && !a.words) ? null : a;
/** What their sign-in address says within that time of a payment whose page was closed; null where that is nothing certain. */
export const closedWord = <A extends { readonly is: string; readonly words?: string | null }>(later: Promise<A>): Promise<A | null> =>
  new Promise((done) => {
    setTimeout(() => done(null), CLOSED_WORD_MS);
    void later.then(
      (a) => done(certain(a)),
      () => done(null),
    );
  });

/** Said where no word came of a payment whose page was closed. It may have been paid, and it may not. */
export const paymentClosed = (sats: number): string =>
  `We don't know yet. If you pressed Pay, your ${sats.toLocaleString("en-US")} sat${sats === 1 ? "" : "s"} may have gone. If you didn't, nothing was paid. Press "Look again".`;

/**
 * What a tip's row says once it has ended. A client's own tipper may still answer with only whether it went: its false
 * doesn't say why, so it is no more certain than a plain refusal.
 */
export function tipEnded(answer: PayAnswer | boolean, sats: number, name: string): string {
  const is = answer === true ? "paid" : answer === false ? "refused" : answer.is;
  if (is === "paid") return `${sats} sats went to ${name}.`;
  if (is === "declined") return `The tip to ${name} didn't go.`;
  if (is === "unanswered") return `We didn't hear whether your tip to ${name} was paid. Check your wallet before you send it again.`;
  return (typeof answer === "object" && answer.is === "refused" && answer.words) || `The tip to ${name} wasn't finished.`;
}
