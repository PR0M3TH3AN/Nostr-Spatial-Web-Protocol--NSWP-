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
 */
export type PayAnswer =
  | { readonly is: "paid"; readonly preimage: string | null; readonly proven: boolean }
  | { readonly is: "declined" }
  | { readonly is: "refused"; readonly words: string | null }
  | { readonly is: "unanswered" };

/** Said of a payment nothing was heard of in time. */
export const PAY_UNHEARD = "We didn't hear whether this was paid. Check your wallet before you send it again.";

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
