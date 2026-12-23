/**
 * A game that a slip of the fingers can't close (docs/plans/keys-held-while-playing.md, step 2). With W to walk,
 * Shift to run and Ctrl to crouch, the browser's Ctrl+W (close the tab) and Ctrl+Shift+W (the window) are under one
 * hand, and a page can't turn those off in an ordinary tab. What a page can do, all of it the browser's own:
 *
 * - **Ask before the page is left** while a world says it is being played (`beforeunload`): the browser's "Leave
 *   site?", in its own words. Never through the kit's own ways out (a door, home, the doors), and never when nothing
 *   is being played: a page that always asks teaches people to click past it.
 * - **Hold the game's keys in full screen at a desk** (`navigator.keyboard.lock`, `GAME_KEYS`), so Ctrl+W there is only
 *   W with Ctrl down. Chromium's browsers have it (Chrome, Edge, Brave); Firefox and Safari don't, and there the kit
 *   says so once, the first time Ctrl is pressed in full screen. Escape stays the browser's way out of full screen as
 *   the kit already holds it (ui/fullscreen.ts): one lock, asked for together.
 * - **Refuse what a page may** while the game's keys are in use: Ctrl (or Cmd) with one of `GAME_KEYS`, which would
 *   save, bookmark, reload, find or switch tabs. Never while a box is being typed in, where Ctrl+A, Ctrl+C and the
 *   rest are the visitor's. Ctrl+W, Ctrl+T and Ctrl+N a page isn't allowed to refuse: only full screen answers them.
 *
 * The kit's world page runs it, and a client's page above a world runs the same on the world's word that it is being
 * played (`MenuWorld.playing`): the browser holds keys and asks before leaving only for the top page.
 *
 *   const kept = keepOpen({ playing: () => controls.view().playing, keysInUse: () => padMeanings(controls).meant().length > 0,
 *     atDesk: () => controls.moving() === "intense" || controls.moving() === "casual", say: (w) => controls.say(w) });
 *   controls.onMoving(() => kept.check());
 */
import { leftOnPurpose } from "./leaving.js";
import { canHoldKeys, holdKeys } from "./ui/fullscreen.js";

export { leavingOnPurpose } from "./leaving.js";
export { markReloaded } from "./reloaded.js";

/**
 * The keys held for the page in full screen, and whose Ctrl shortcuts are refused while they are in use: the walking
 * keys and every key of the table at a desk that a browser acts on with Ctrl, and the number row (Ctrl with a digit
 * goes to another tab). Never Escape (the browser's way out of full screen) and never M (the menu's).
 */
export const GAME_KEYS = [
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyQ",
  "KeyE",
  "KeyR",
  "KeyF",
  "KeyC",
  "KeyG",
  "KeyT",
  "KeyN",
  "Tab",
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5",
  "Digit6",
  "Digit7",
  "Digit8",
  "Digit9",
] as const;

/** What the kit says once, where the browser can't hold keys, the first time Ctrl is pressed in full screen. */
export const CANT_HOLD_KEYS = "This browser can't keep Ctrl+W from closing the tab.";

export interface KeepOpenOptions {
  /** A world says it is being played (`controls.setPlaying`): leaving the page is asked about. */
  playing(): boolean;
  /** The game's keys are in use (a world here means something a desk key gives): their Ctrl shortcuts are refused. */
  keysInUse(): boolean;
  /** The visitor plays at a desk, out of a headset: in full screen the game's keys are held. */
  atDesk(): boolean;
  /** Where the browser can't hold keys, the kit's one line about it. */
  say?(words: string): void;
}

export interface KeepOpen {
  /** Look again at whether the keys should be held (the way of playing changed, a headset was put on or off). */
  check(): void;
  /** Whether the game's keys are asked for now: at a desk and the page shown. They are held only in full screen. */
  readonly holding: boolean;
  /** Stop: nothing is asked, held or refused any more. */
  stop(): void;
}

const typing = (e: Event): boolean => {
  const at = (e.composedPath?.()[0] ?? e.target) as HTMLElement | null | undefined;
  return !!at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || at.tagName === "SELECT" || at.isContentEditable === true);
};
const isGameKey = (code: string): boolean => (GAME_KEYS as readonly string[]).includes(code);

/** The test of a press whose browser shortcut is refused: Ctrl or Cmd with a game key, no Alt, not in a box being typed in. */
const refusable = (e: KeyboardEvent): boolean => (e.ctrlKey || e.metaKey) && !e.altKey && isGameKey(e.code) && !typing(e);

/**
 * Only the refusing part of `keepOpen`, for a world's page under a client: there the client's page asks before
 * leaving and holds the keys (the browser does both only for the top page), but a press while the world's frame has
 * the focus reaches the world's page, and Ctrl+R there would reload the client. The same rule: Ctrl (or Cmd) with
 * one of `GAME_KEYS` while `keysInUse()`, never in a box being typed in. Returns what stops it.
 */
export function refuseShortcuts(o: Pick<KeepOpenOptions, "keysInUse">): { stop(): void } {
  const refuse = (e: KeyboardEvent) => {
    if (refusable(e) && o.keysInUse()) e.preventDefault();
  };
  if (typeof addEventListener === "function") addEventListener("keydown", refuse, true);
  return {
    stop() {
      if (typeof removeEventListener === "function") removeEventListener("keydown", refuse, true);
    },
  };
}

/** Keep the page open while a game is played: ask before leaving, hold the keys in full screen, refuse what it may. */
export function keepOpen(o: KeepOpenOptions): KeepOpen {
  let giveBack: (() => void) | null = null;
  let stopped = false;
  let said = false;

  const ask = (e: BeforeUnloadEvent) => {
    if (stopped || !o.playing() || leftOnPurpose()) return;
    // The browser's own question, in its own words.
    e.preventDefault();
    e.returnValue = "";
  };
  const refuse = (e: KeyboardEvent) => {
    if (!stopped && refusable(e) && o.keysInUse()) e.preventDefault();
  };
  const sayOnce = (e: KeyboardEvent) => {
    if (said || stopped || !o.say || canHoldKeys() || (e.code !== "ControlLeft" && e.code !== "ControlRight")) return;
    if (typeof document === "undefined" || !document.fullscreenElement || !o.atDesk() || !o.keysInUse()) return;
    said = true;
    o.say(CANT_HOLD_KEYS);
  };
  const check = () => {
    const want = !stopped && o.atDesk() && (typeof document === "undefined" || document.visibilityState !== "hidden");
    if (want && !giveBack) giveBack = holdKeys(GAME_KEYS);
    else if (!want && giveBack) {
      giveBack();
      giveBack = null;
    }
  };
  if (typeof addEventListener === "function") {
    addEventListener("beforeunload", ask);
    addEventListener("keydown", refuse, true);
    addEventListener("keydown", sayOnce, true);
  }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", check);
  check();
  return {
    check,
    get holding() {
      return !!giveBack;
    },
    stop() {
      if (stopped) return;
      stopped = true;
      check();
      if (typeof removeEventListener === "function") {
        removeEventListener("beforeunload", ask);
        removeEventListener("keydown", refuse, true);
        removeEventListener("keydown", sayOnce, true);
      }
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", check);
    },
  };
}
