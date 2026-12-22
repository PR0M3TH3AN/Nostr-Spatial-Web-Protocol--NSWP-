/**
 * The bar stays a moment when a world takes the screen by itself (ui/hud.ts). The Forge says a game is being played some
 * seconds after its page is up, when it has loaded: the whole bar went in that instant, and a press already on its way
 * to VR fell on the world behind it (the owner's Quest 3S, 2026-12-21; the same on the laptop with nothing touched).
 *
 * So the bar is there `ms` longer, to be pressed as ever, and for as long as the pointer is on it or on its way to it
 * (nearer each frame: `createNearing`), `most` in all. It goes at once, as it always has, where the visitor's own press
 * began the game, or as they press the world.
 *
 * Only where VR can be entered from it (`createVrMay`): anywhere else there is nothing to press for, and it lay over the
 * world's own buttons (the Forge at a desk, 2026-12-22).
 *
 * Counted in frames drawn, none for more than `frame`: a page that stalls as it loads hears a press only after the
 * stall, and the bar must still be there then.
 */
import { hypot } from "@nswp/core";

export const BAR_STAYS = { ms: 1500, most: 8000, frame: 250, pressed: 1000 } as const;

/** Asked once a frame while the bar stays: whether the pointer has come nearer to the box since the frame before. */
export function createNearing(): (at: { x: number; y: number } | null, box: { left: number; right: number; top: number; bottom: number }) => boolean {
  let last: number | null = null;
  return (at, box) => {
    if (!at) return false;
    const far = hypot(Math.max(box.left - at.x, 0, at.x - box.right), Math.max(box.top - at.y, 0, at.y - box.bottom));
    const nearer = last !== null && far < last;
    last = far;
    return nearer;
  };
}

type XrAsked = { isSessionSupported?(mode: "immersive-vr"): Promise<boolean> };

/**
 * Whether VR can be entered here, asked at each drawing: its key is on the bar, or this is a headset's browser that
 * hasn't answered yet (a page still loading as the world takes the screen hears the answer a moment later).
 */
export function createVrMay(headset: boolean, xr: XrAsked | undefined): (keyOnBar: boolean) => boolean {
  let may = headset && typeof xr?.isSessionSupported === "function";
  if (may)
    void Promise.resolve()
      .then(() => xr!.isSessionSupported!("immersive-vr"))
      .then((yes) => void (may = yes), () => void (may = false));
  return (keyOnBar) => keyOnBar || may;
}

export interface BarStays {
  /**
   * At each drawing: whether the world has the bar shown now, how long since the visitor pressed anything, and whether
   * VR can be entered here (`createVrMay`). Returns whether to draw it.
   */
  drawn(shown: boolean, sincePress: number, vrMay: boolean): boolean;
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
    drawn(shown, sincePress, vrMay) {
      if (shown || !vrMay) staying = false;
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
