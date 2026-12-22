/**
 * Whether this page is open in a headset's own browser, known at once from what the browser says it is. Such a browser
 * may say its main pointer is a fine one, as a computer's mouse is: it is a hand or a controller pointing at a flat
 * page, with no mouse to look round with and no keys to walk by (the owner's Quest 3S in BitBrowser, 2026-12-21).
 *
 * By name, not by asking whether a headset can be used: that is answered later, and a computer with a headset plugged
 * in says yes too. BitBrowser names no Quest. A browser that says nothing of its headset is taken for what it says.
 */
const HEADSET_BROWSERS = /\b(?:BitBrowser|OculusBrowser|Wolvic|PicoBrowser|Quest|Mobile VR)\b/i;

export function headsetBrowser(agent: string = typeof navigator === "undefined" ? "" : (navigator.userAgent ?? "")): boolean {
  return HEADSET_BROWSERS.test(agent);
}
