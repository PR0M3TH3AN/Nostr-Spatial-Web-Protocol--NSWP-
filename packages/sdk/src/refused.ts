/**
 * What a visitor is told when their signer said no, where it holds only a headset's own key (protocol/10-identity.md,
 * "A device's own key"): the identity's key is on their phone, so what needs it is done from there. This page's
 * signer says which it is (signer.ts); everything that reports a refusal asks here for the words.
 *
 * And where the signer said no only because this site has asked for much in a short while (`why: "slow"`): that a
 * moment's wait is all it needs.
 */

/** What a visitor is told where a headset's own key can't do something. */
export const FROM_YOUR_PHONE = "Do this from your phone.";

/** What a visitor is told where their signer asked this site to slow down: the same thing works in a moment. */
export const ONE_MOMENT = "One moment, then try again.";

/** What a visitor is told where a payment they were asked for is still open: nothing else is asked until it is done. */
export const PAYMENT_FIRST = "Finish the payment that's open first.";

let onDevice = false;
let askedToWait = false;
let paymentOpen = false;
let wordsFromSigner = "";

/** @internal The page's signer: whether it holds only a device key now, and what it said with its last no. */
export function tellRefused(o: { device: boolean; words?: string }): void {
  onDevice = o.device;
  if (o.words !== undefined) wordsFromSigner = o.words;
  if (!onDevice) wordsFromSigner = "";
}

/** @internal The page's signer: whether its last no was only "not so fast" (`why: "slow"`). False again at the next ask. */
export function tellSlow(slow: boolean): void {
  askedToWait = slow;
}

/** @internal The page's signer: whether its last no was only that a payment is open. False again at the next ask. */
export function tellPaymentFirst(open: boolean): void {
  paymentOpen = open;
}

/** Whether the last no was only that this site asked for much in a short while: the same ask may work in a moment. */
export const refusedForNow = (): boolean => askedToWait;

/**
 * The words for a no from the signer: "One moment, then try again." where it only asked this site to slow down;
 * where it holds only a headset's own key, what it said to do instead, or "Do this from your phone."; anywhere
 * else, `otherwise`.
 * Before any of them, where a payment is open and so nothing was asked: "Finish the payment that's open first."
 */
export function refusedWords(otherwise: string): string {
  if (paymentOpen) return PAYMENT_FIRST;
  if (askedToWait) return ONE_MOMENT;
  return onDevice ? wordsFromSigner || FROM_YOUR_PHONE : otherwise;
}
