/**
 * The bar stays a moment when a world takes the screen by itself (ui/hud.ts). The Forge says a game is being played some
 * seconds after its page is up, when it has loaded: the whole bar went in that instant, and a press already on its way
 * to VR fell on the world behind it (the owner's Quest 3S, 2026-12-21; the same on the laptop with nothing touched).
 *
 * So the bar is there `ms` longer, to be pressed as ever, and for as long as the pointer is on it, `most` in all. It
 * goes at once, as it always has, where the visitor's own press began the game, or as they press the world.
 *
 * Counted in frames drawn, none for more than `frame`: a page that stalls as it loads hears a press only after the
 * stall, and the bar must still be there then.
 */
export const BAR_STAYS = { ms: 1500, most: 8000, frame: 250, pressed: 1000 } as const;

export interface BarStays {
  /** At each drawing: whether the world has the bar shown now, and how long since the visitor pressed anything. Returns whether to draw it. */
  drawn(shown: boolean, sincePress: number): boolean;
  /** Each frame while `staying`: whether it is over, and the bar is to be drawn again. */
  frame(ms: number, pointed: boolean): boolean;
  /** They pressed the world: it goes now. Whether it was staying. */
  pressedWorld(): boolean;
  readonly staying: boolean;
}

export function createBarStays(): BarStays {
  let was = false;
  let staying = false;
  let gone = 0;
  let all = 0;
  return {
    drawn(shown, sincePress) {
      if (shown) staying = false;
      else if (was && sincePress > BAR_STAYS.pressed) {
        staying = true;
        gone = all = 0;
      }
      was = shown;
      return shown || staying;
    },
    frame(ms, pointed) {
      if (!staying) return false;
      const counted = Math.min(ms, BAR_STAYS.frame);
      all += counted;
      // On it, the moment begins again as the pointer leaves.
      gone = pointed ? 0 : gone + counted;
      if (gone < BAR_STAYS.ms && all < BAR_STAYS.most) return false;
      staying = false;
      return true;
    },
    pressedWorld() {
      const it = staying;
      staying = false;
      return it;
    },
    get staying() {
      return staying;
    },
  };
}
