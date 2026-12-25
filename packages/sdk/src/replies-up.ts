/**
 * Whether a character's replies are up on this page now (talk.ts). While they are, a click at a desk is for them: it
 * says a reply, or does nothing, and never also uses, shoots or takes what is behind it. The kit's own presses ask
 * this (fps.ts, item-controls.ts), and so does a world that listens for presses of its own.
 */
const talksWithReplies = new Set<object>();

/** @internal A talk's replies came up, or went. */
export function tellReplies(talk: object, open: boolean): void {
  if (open) talksWithReplies.add(talk);
  else talksWithReplies.delete(talk);
}

/** Whether replies are up, for a click to say one of. A press of your own listener's does nothing while they are. */
export const repliesUp = (): boolean => talksWithReplies.size > 0;
