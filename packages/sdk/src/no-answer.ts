/**
 * A question to the relays that got no answer, remembered: held a while, longer each time it gets none again, so that
 * whatever asks it again (a menu drawn every 400 ms, a list rebuilt each time something changes) is answered from what
 * is known and starts no query of its own. One shape for every such question in the kit: an item's description
 * (item-store.ts) and people's names (profiles.ts). Before it, each forgot a "no answer" at once, and the owner's
 * Cyberspace asked the relays again and again for as long as the page was open (2026-12-03).
 */

/** How long a "no answer" is held, in seconds: `first` the first time, twice as long each time after, `most` at the most. */
export const NO_ANSWER_HOLD = { first: 30, most: 600 } as const;

export interface NoAnswer {
  /** Whether it is being asked now, or got no answer a while ago and is held: then it isn't asked again. */
  held(key: string): boolean;
  /** Whether it got no answer and its hold has run out: the next asking may go. */
  due(key: string): boolean;
  /** Whether a "no answer" is kept for it at all (held, being asked again, or run out). */
  has(key: string): boolean;
  /** Whether it is being asked just now. */
  asking(key: string): boolean;
  /** It is asked now: until its answer comes, it is held, so nothing asks it twice at once. */
  ask(key: string): void;
  /** No answer came: held for the next hold, twice the last (or `first`), at the most `most`. */
  noAnswer(key: string): void;
  /** An answer came, or the visitor asked afresh: forgotten. */
  forget(key: string): void;
}

export function createNoAnswer(now: () => number, hold: { first: number; most: number } = NO_ANSWER_HOLD): NoAnswer {
  const kept = new Map<string, { until: number; hold: number }>();
  return {
    held: (key) => {
      const k = kept.get(key);
      return !!k && now() < k.until;
    },
    due: (key) => {
      const k = kept.get(key);
      return !!k && now() >= k.until;
    },
    has: (key) => kept.has(key),
    asking: (key) => kept.get(key)?.until === Number.POSITIVE_INFINITY,
    ask(key) {
      const k = kept.get(key);
      kept.set(key, { until: Number.POSITIVE_INFINITY, hold: k?.hold ?? 0 });
    },
    noAnswer(key) {
      const last = kept.get(key)?.hold ?? 0;
      const next = last ? Math.min(hold.most, last * 2) : hold.first;
      kept.set(key, { until: now() + next * 1000, hold: next });
    },
    forget: (key) => void kept.delete(key),
  };
}
