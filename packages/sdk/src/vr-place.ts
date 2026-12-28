/**
 * VR's place on the bar, before the browser has said whether a headset can be used here (three.ts, `addViewControls`).
 * The answer can come a second or more after the bar is up, and VR stands before Chat and Jump
 * (`STANDARD_ORDER`): coming then, it would move the whole bar and change their numbers. So where a yes is to be expected its
 * place is held from the start, faint. It is expected where this device said yes last time, and in a headset's own
 * browser, which hasn't been asked before. Anywhere else no place is held: a computer without a headset never sees a key
 * that then goes. Kept on this device alone, and only whether it was yes.
 */
import { headsetBrowser } from "./headset-browser.js";

export const VR_HERE_KEY = "nswp:vr-here";

export function vrExpected(xr: unknown, headset = headsetBrowser()): boolean {
  if (typeof (xr as { isSessionSupported?: unknown } | null | undefined)?.isSessionSupported !== "function") return false;
  try {
    const last = localStorage.getItem(VR_HERE_KEY);
    return last === null ? headset : last === "yes";
  } catch {
    return headset;
  }
}

export function keepVrAnswer(yes: boolean): void {
  try {
    localStorage.setItem(VR_HERE_KEY, yes ? "yes" : "no");
  } catch {
    /* nothing kept: the next visit goes by the browser's name */
  }
}
