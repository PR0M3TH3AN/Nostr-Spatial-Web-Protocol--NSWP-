/** The words over the doors while an arrival waits: it takes longer than usual, or the world can't be opened. */
export type WaitWords = "waiting" | "lost";
const WAITING_MS = 5000, LOST_MS = 60_000;
/**
 * How the doors of an arrival wait for what is behind them (`ArriveOptions.hold`). They open the moment the world can be seen,
 * however late that is, and never before. Until 2026-12-29 they stayed shut for good after 5 s, which a slow headset could need.
 * `ask`: whether it can be seen now. It throws where the world failed.
 */
export function arrivalWait(ask: () => boolean, say: (words: WaitWords) => void, now = () => performance.now()) {
  let started: number | undefined, told: WaitWords | undefined, failed = false;
  return {
    hold(): boolean {
      started ??= now();
      try {
        if (ask()) return false;
      } catch (error) {
        if (!failed) console.error("[nswp] This world could not prepare its entrance:", error);
        failed = true;
      }
      const waited = now() - started, words = failed || waited >= LOST_MS ? "lost" : waited >= WAITING_MS ? "waiting" : undefined;
      if (words && words !== told) say((told = words));
      return true;
    },
    /** Something else keeps the doors shut, such as the way back into VR being offered. That time isn't the world's. */
    rest() { started = undefined; },
    /** Whether its words are up. Then whoever waits needs their controls, to go back. */
    get late() { return told !== undefined; },
  };
}
