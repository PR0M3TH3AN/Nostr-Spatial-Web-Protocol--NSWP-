/**
 * What a visitor is told when their signer said no, where it holds only a headset's own key (protocol/10-identity.md,
 * "A device's own key"): the identity's key is on their phone, so what needs it is done from there. This page's
 * signer says which it is (signer.ts); everything that reports a refusal asks here for the words.
 */

/** What a visitor is told where a headset's own key can't do something. */
export const FROM_YOUR_PHONE = "Do this from your phone.";

let onDevice = false;
let wordsFromSigner = "";

/** @internal The page's signer: whether it holds only a device key now, and what it said with its last no. */
export function tellRefused(o: { device: boolean; words?: string }): void {
  onDevice = o.device;
  if (o.words !== undefined) wordsFromSigner = o.words;
  if (!onDevice) wordsFromSigner = "";
}

/**
 * The words for a no from the signer: where it holds only a headset's own key, what it said to do instead, or
 * "Do this from your phone."; anywhere else, `otherwise`.
 */
export function refusedWords(otherwise: string): string {
  return onDevice ? wordsFromSigner || FROM_YOUR_PHONE : otherwise;
}
