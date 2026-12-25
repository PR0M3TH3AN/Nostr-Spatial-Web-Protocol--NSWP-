/**
 * Out of VR for a moment, and back in one press (docs/backlog/bitlogin-from-a-headset.md, everything-in-vr.md). The
 * owner, 2026-11-25: "just make it as rare and a seemless as possible", and "the only thing that should force us out
 * of VR is the initial phone pairing and the browsers immurrsive VR site to site limitation".
 *
 * A headset draws nothing but the world, so BitLogin's own screens (its panel, its window, its page for signing in
 * from a phone) can't be seen in one. Where a press needs one, `outOfVr` ends the session itself and opens it, in
 * that same press; then "Back into VR" is up over the page, pressable once BitLogin's screen has gone, and one press
 * goes back in where they were (place, facing, what is in hand: ending a session moves nothing).
 *
 * Kept small and replaceable: only the few reasons in `VR_ASIDE` come here, and a test of the kit's own source holds
 * it to them (packages/sdk/test/vr-aside.test.ts). Once BitLogin's screens are drawn in VR for a visitor who chose
 * that, the wallet's, Files', buying's and an Allow's go away from here. Handed on from `nswp-sdk/three` (`outOfVr`,
 * `whenWindowGone`, `Opened`, `VrAsideWhy`), for a world's own presses that need BitLogin's screens.
 */
import { controlsOf, type Controls } from "./model.js";
import { onClientSignIn } from "../client-frame.js";
import { askWindow, watchWindowGone } from "../window-gone.js";

/** Why a press goes out of VR: the few things only BitLogin's own screens can do. */
/**
 * `file`: a file from the headset's own storage, for a row that takes one. No browser lets a page pick one inside
 * immersive VR, the same kind of limit as going from site to site (given 2026-11-25). For a visitor who chose BitLogin's
 * VR way, their BitLogin Files will be offered in VR instead, once BitLogin's half is released.
 */
export const VR_ASIDE = ["sign-in", "phone", "secure", "wallet", "files", "buy", "allow", "file"] as const;
export type VrAsideWhy = (typeof VR_ASIDE)[number];

/**
 * What the press opened. `shown`: whether BitLogin's screen is up (false: the browser refused a window). `gone`: when
 * it has gone again (closed, or answered), and "Back into VR" may be pressed.
 */
export interface Opened {
  shown: boolean;
  gone: Promise<void>;
}

/** What a page with a headset session lends `outOfVr` (three.ts, `addViewControls`). */
export interface VrAsideHost {
  presenting(): boolean;
  /** End the session. Nothing about where they stand or what they hold changes. */
  end(): Promise<void>;
  /** Put up "Back into VR", pressable once `waiting` is done. */
  back(waiting: Promise<void>): void;
  /** Put up one press that opens BitLogin, where the browser refused to from inside VR; then "Back into VR". */
  openFromHere(open: () => Opened): void;
}

const hosts = new WeakMap<Controls, VrAsideHost>();

/** Said by `addViewControls` for the controls of a page that can be in a headset. */
export function hostVrAside(controls: Controls, host: VrAsideHost): void {
  hosts.set(controlsOf(controls), host);
}

/**
 * What each way out says in VR, every time, before it goes (the owner took a session ending into a flat page with no
 * word for a crash, 2026-12-09): why, what to do out there, and that "Back into VR" brings them back.
 */
export const VR_ASIDE_SAYS: Record<VrAsideWhy, string> = {
  // BitLogin's sign-in, as a desk gets it, on this device: its panel over the world where the client draws one
  // (BitPortal), else its window. The line says neither: what they see is BitLogin, to sign in (2026-12-16).
  "sign-in": "Taking you out of VR to sign in with BitLogin. Press Back into VR when you're done.",
  // BitLogin's /headset/ page, pairing a phone (`signInFromPhone`, `createFromPhone`): the visitor finishes on the phone.
  phone: "Taking you out of VR to finish on your phone. You'll come back signed in: press Back into VR.",
  secure: "Taking you out of VR to secure your account on BitLogin's page. Press Back into VR when you're done.",
  wallet: "Taking you out of VR to BitLogin's page for your account. Press Back into VR when you're done.",
  files: "Taking you out of VR to your files on BitLogin's page. Press Back into VR when you're done.",
  buy: "Taking you out of VR to say yes to paying, on BitLogin's page. Press Back into VR when you're done.",
  allow: "Taking you out of VR to answer BitLogin about this world. Press Back into VR when you're done.",
  file: "Taking you out of VR to choose a file on this device. Press Back into VR when you're done.",
};

/**
 * What is said where the browser shows the page's window in the headset (`windowsShownInVr`) and it opened there: the
 * visitor stays in VR, so nothing about leaving, and only the phone's says to finish elsewhere. A file from the device
 * is never such a window.
 */
export const VR_WINDOW_SAYS: Record<Exclude<VrAsideWhy, "file">, string> = {
  "sign-in": "BitLogin is open, here in VR. Sign in there, and you stay where you are.",
  phone: "BitLogin's page is open, here in VR. Finish on your phone, then press Back into VR on it.",
  secure: "BitLogin's page is open, here in VR, to secure your account. Close it when you're done.",
  wallet: "BitLogin's page for your account is open, here in VR. Close it when you're done.",
  files: "Your files on BitLogin's page are open, here in VR. Close it when you're done.",
  buy: "BitLogin's page is open, here in VR, to say yes to paying. Close it when you're done.",
  allow: "BitLogin's page is open, here in VR, to answer about this world. Close it when you're done.",
};

/**
 * How long the line is up in VR before the session ends: long enough to read the first time on a device, shorter
 * after. Both well inside the few seconds a browser lets a press open a window.
 */
export const VR_ASIDE_HOLD = { firstMs: 2500, laterMs: 1500 } as const;

const TOLD_KEY = "nswp:vr-aside-told";
const toldBefore = (): boolean => {
  try {
    if (globalThis.localStorage?.getItem(TOLD_KEY)) return true;
    globalThis.localStorage?.setItem(TOLD_KEY, "1");
  } catch {
    /* a private window: the longer hold each time, which is no harm */
  }
  return false;
};
/**
 * Whether the browser shows a window this page opens where the visitor is, a headset included (browser/spec.md,
 * section 4, `nswp.can("windows")`: BitBrowser draws it as a panel over the world). Found by asking, never by which
 * browser it is; a browser that doesn't say so is taken not to.
 */
export function windowsShownInVr(): boolean {
  try {
    return (globalThis as { nswp?: { can?: (name: string) => unknown } }).nswp?.can?.("windows") === true;
  } catch {
    return false;
  }
}

/** How often a window shown in VR checks that the session is still on, while the window is up. */
export const OUTSIDE_END_LOOK_MS = 500;

/**
 * A window shown in VR, the session kept (`windowsShownInVr`): VR may still end without the kit ending it while the
 * window is up, when the headset pauses the page or the visitor presses its own button (the owner, signing in from
 * BitBrowser, 2026-12-11). Then "Back into VR" is put up, as where the kit took them out itself, and it can be
 * pressed once the window has gone. It is put up when the window closes too, if VR ended just then. A session given
 * back by the browser (`sessiongranted`) takes it away again.
 */
const backAfterOutsideEnd = (host: VrAsideHost, gone: Promise<void>): void => {
  let offered = false;
  const offer = () => {
    if (offered) return;
    offered = true;
    host.back(gone);
  };
  const look = setInterval(() => {
    if (host.presenting()) return;
    clearInterval(look);
    offer();
  }, OUTSIDE_END_LOOK_MS);
  void gone.then(
    () => {
      clearInterval(look);
      if (!host.presenting()) offer();
    },
    () => clearInterval(look),
  );
};

/** A way out already on its way, for these controls: a second press in the hold goes with it. */
const leaving = new WeakMap<Controls, Opened>();

/**
 * Open BitLogin's screen for `why`, from the visitor's press. Out of a headset it just opens, and in one where the
 * browser shows a page's window in the headset (`windowsShownInVr`) it opens there, the session kept, and says so
 * (`VR_WINDOW_SAYS`); should VR end there without the kit (the headset paused), "Back into VR" is put up, pressable once
 * the window has gone. In one elsewhere, it says why in VR (`VR_ASIDE_SAYS`) and holds that line up (`VR_ASIDE_HOLD`); then the screen is
 * opened, still from the press, the session ended, and "Back into VR" put up. Where a window was refused, one press on the flat page opens it. In a
 * headset what comes back says `shown: true` at once (it is on its way), and `gone` when the screen opened has gone.
 */
export function outOfVr(controls: Controls, open: () => Opened, why: VrAsideWhy): Opened {
  if (!(VR_ASIDE as readonly string[]).includes(why)) throw new Error(`outOfVr: ${why} is not one of VR_ASIDE`);
  const host = hosts.get(controlsOf(controls));
  if (!host || !host.presenting()) return open();
  const already = leaving.get(controlsOf(controls));
  if (already) return already;
  // A browser that shows the window where the visitor is (BitBrowser): opened at the press, and the session left
  // running, the world drawn behind it. Ending it there took the visitor out of VR and the window with it (BitBrowser's
  // headset log, 2026-12-09: "Finish on your phone" for a second, then a flat page, signed out). A file from the
  // device is no window: it still goes out. Where even this browser refused the window, the way out as anywhere else.
  if (why !== "file" && windowsShownInVr()) {
    const opened = open();
    if (opened.shown) {
      // Said a moment after the press, as the line for going out is: the window's own words, not leaving's.
      setTimeout(() => controls.say(VR_WINDOW_SAYS[why]), 0);
      backAfterOutsideEnd(host, opened.gone);
      return opened;
    }
    setTimeout(() => controls.say(VR_ASIDE_SAYS[why]), 0);
    void host.end().then(() => host.openFromHere(open));
    return opened;
  }
  const hold = toldBefore() ? VR_ASIDE_HOLD.laterMs : VR_ASIDE_HOLD.firstMs;
  let gone = (): void => {};
  const going: Opened = { shown: true, gone: new Promise<void>((done) => (gone = done)) };
  leaving.set(controlsOf(controls), going);
  // Said a moment after the press, so that whatever the press itself says doesn't take its place.
  setTimeout(() => controls.say(VR_ASIDE_SAYS[why]), 0);
  setTimeout(() => {
    leaving.delete(controlsOf(controls));
    // Opened first, while the press is still a press: a window is let open only from one.
    const opened = open();
    void opened.gone.then(gone, gone);
    void (host.presenting() ? host.end() : Promise.resolve()).then(() => (opened.shown ? host.back(opened.gone) : host.openFromHere(open)));
  }, hold);
  return going;
}

/** A window of BitLogin's: gone once it is closed. Watched, since a closed window says nothing. */
export function whenWindowGone(win: Window | null): Promise<void> {
  if (!win) return Promise.resolve();
  return new Promise((done) => {
    const look = setInterval(() => {
      if (!win.closed) return;
      clearInterval(look);
      done();
    }, 400);
  });
}

/**
 * BitLogin's screen opened by the signer or the client, which could be the client's panel or a window: gone when
 * the client says its panel has closed, or, for a window, when it is seen closed or this page has the focus back.
 */
export function whenScreenGone(panel: boolean): Promise<void> {
  return new Promise((done) => {
    if (panel) {
      let seen = false;
      const finish = () => {
        stop();
        clearTimeout(cap);
        done();
      };
      const stop = onClientSignIn((open) => {
        if (open) seen = true;
        else if (seen) finish();
      });
      // A panel that never came up, or is left open: this stops watching after a while all the same.
      const cap = setTimeout(finish, 600_000);
      return;
    }
    const win = askWindow();
    const stop = win && watchWindowGone(win, () => back());
    const back = () => {
      stop?.();
      removeEventListener("focus", back);
      done();
    };
    // A window takes the focus as it opens: this page has it back only once it has gone, or been put aside.
    setTimeout(() => addEventListener("focus", back), 300);
  });
}
