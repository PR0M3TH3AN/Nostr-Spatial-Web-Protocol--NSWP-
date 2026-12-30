/**
 * Whether a character's replies are up on this page now, where a click says one (talk.ts): at a desk, moving the
 * intense way. While they are, a click is for them: it says a reply, or does nothing, and never also uses, shoots or
 * takes what is behind it. The kit's own presses ask this (fps.ts, item-controls.ts), and so does a world that listens
 * for presses of its own. Elsewhere (the casual way, a touch screen, a headset) a reply is pressed where it is, and
 * every other press stays whoever's it was: there this is false.
 */
const talksWithReplies = new Map<object, () => boolean>();

/** @internal A talk's replies came up, with whether a click says one just now; or went (null). */
export function tellReplies(talk: object, byClick: (() => boolean) | null): void {
  if (byClick) talksWithReplies.set(talk, byClick);
  else talksWithReplies.delete(talk);
}

/** Whether replies are up at all, however one is said: F says one at a desk, moving either way. */
export const repliesShown = (): boolean => talksWithReplies.size > 0;

/** Whether replies are up that a click says. A press of your own listener's does nothing while they are. */
export const repliesUp = (): boolean => {
  for (const byClick of talksWithReplies.values()) if (byClick()) return true;
  return false;
};
