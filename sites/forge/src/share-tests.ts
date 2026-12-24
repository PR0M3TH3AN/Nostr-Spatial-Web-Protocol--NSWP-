import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";

// Whether a finished test's result goes to BitBlocks by itself. On at first: one switch, kept on this device, and a
// browser that asks not to be tracked is always obeyed, whatever the switch says.
const KEY = "forge:share-tests";
/** Beside every test, before it starts. */
export const goesWhere = "When a test ends, its result goes to BitPulse by itself: the speed figures, your browser, your headset, how wide the headset draws the picture, and the day. No name, no account. BitPulse's operator and the operator's own AI assistants can read it. Deleted after 90 days, and from backups after up to 30 more. The switch turns it off.";
/** What they chose on this page, for a browser that keeps nothing. */
let chosen: boolean | undefined;
export const sharing = {
  get on() {
    if (chosen !== undefined) return chosen;
    try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
  },
  set on(on: boolean) {
    try {
      localStorage.setItem(KEY, on ? "1" : "0");
      chosen = undefined;
    } catch { chosen = on; }
  },
};
/** "Do not track" or Global Privacy Control. */
export function asksNotToBeTracked() {
  const n = globalThis.navigator as (Navigator & { globalPrivacyControl?: boolean }) | undefined;
  return !!n?.globalPrivacyControl || n?.doNotTrack === "1" || n?.doNotTrack === "yes";
}
/** The one switch, wherever tests stand. */
export const shareSwitch = (kit: WorldKit, id: string, section: string, hidden?: () => boolean): UiAction => ({
  id, section, hidden, label: "Share test results", on: () => sharing.on,
  act() {
    sharing.on = !sharing.on;
    kit.controls.add();
  },
});
