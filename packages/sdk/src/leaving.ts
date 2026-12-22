/**
 * The page is being left by one of the kit's own ways out (a door, home, the visitor's doors, the page loaded
 * afresh), which keep-open.ts never questions. Kept apart so every entry can say it without loading the rest.
 */
let onPurposeUntil = 0;

/** How long a way out waits, at most, for what is still to be sent (a save): the scene is covered by then. */
export const LAST_WORDS_MS = 1000;
const lastWords = new Set<() => Promise<unknown>>();

/** Something to send before the page is left: called as a way out is taken. Returns how to stop. */
export function beforeLeaving(send: () => Promise<unknown>): () => void {
  lastWords.add(send);
  return () => void lastWords.delete(send);
}

/** A way out was taken: have it all sent. Null where there is nothing, so nothing is waited for. */
export function sendLastWords(): Promise<void> | null {
  if (!lastWords.size) return null;
  return new Promise((done) => {
    const timer = setTimeout(done, LAST_WORDS_MS);
    void Promise.allSettled([...lastWords].map(async (send) => send())).then(() => {
      clearTimeout(timer);
      done();
    });
  });
}

/** The kit is sending the visitor on by a way they chose: the page's going is not asked about. Called just before. */
export function leavingOnPurpose(): void {
  onPurposeUntil = Date.now() + 5000;
}

/** Whether the page is being left by one of the kit's own ways out just now. */
export const leftOnPurpose = (): boolean => Date.now() < onPurposeUntil;
