/**
 * When the first-time hint for the menu on the wrist (`FIND_ARM_LINE`) is said in a headset: once no board has been read
 * for half a second (board-read.ts). In front of one all the while, it comes after half a minute all the same, by the board
 * and not over it: it is how the menu is found. Somebody who opens the menu first has found it, and never hears it. While a
 * menu is open that came another way (the first-time note brings it up by itself), it waits until that is put away. It
 * follows the owner's rule for everything of this kind: "they should be there when the user needs them and gone when they
 * are not needed or might get in the way".
 *
 * The hint alone waits: everything else that is said comes at once. The console owns it (console.ts).
 */

/** First guesses: seconds with nothing being read before the hint comes, and the longest it waits for that. */
export const ARM_HINT = { clearS: 0.5, waitS: 30 } as const;

export interface ArmHint {
  /**
   * Each frame, at `now` (seconds), until it is `done`: whether to say the hint now. `reading` is whether a board is being
   * read, and `busy` while another line is up, which the hint never takes the place of.
   */
  frame(now: number, reading: boolean, busy: boolean): boolean;
  /** Out of the headset, or a menu is open: the waiting begins again after. */
  away(): void;
  /** The menu was opened, or the hint said on another visit: nothing more to say. */
  stop(): void;
  readonly done: boolean;
}

export function createArmHint(): ArmHint {
  let done = false;
  /** Since when nothing has been read, and since when the hint has waited. */
  let clear: number | null = null;
  let first: number | null = null;
  return {
    get done() {
      return done;
    },
    stop() {
      done = true;
    },
    away() {
      clear = first = null;
    },
    frame(now, reading, busy) {
      if (done) return false;
      first ??= now;
      if (reading) clear = null;
      else clear ??= now;
      const due = (clear !== null && now - clear >= ARM_HINT.clearS) || now - first >= ARM_HINT.waitS;
      if (!due || busy) return false;
      return (done = true);
    },
  };
}
