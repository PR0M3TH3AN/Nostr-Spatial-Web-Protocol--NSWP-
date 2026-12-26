import { clock } from "./standing.js";

// What the empty map says about the world to go on with, in the same words for a desk, a phone and the wrist.

export type Step =
  /** It was pressed, and is on its way. `slow`: for so long that another way is offered beside it. */
  | "opening" | "slow"
  /** The account answered, and didn't have all of it. */
  | "failed"
  /** The account didn't answer. */
  | "unreached"
  /** Only a newer Forge opens it. `still-older`: the page was loaded again for it, and is still too old. */
  | "newer" | "still-older";
export interface Offered {
  name: string;
  /** When this version was saved. */
  at: number;
  /** This device doesn't have this version: another one saved it. */
  elsewhere: boolean;
  /** The account has this version. */
  inAccount: boolean;
  /** The version of the same world that this device has, where the offered one is another: when it was made. */
  here?: number;
  /** Changed here and on another device. */
  two?: boolean;
  step?: Step;
  inXR?: boolean;
}
export interface OfferWords {
  /** A sentence above the buttons. */
  said: string;
  /** The bright button, and whether it shows the world by its name and picture. */
  go: string;
  named: boolean;
  /** Small, below its name. */
  small: string;
  /** A second way, beside it. */
  other: string;
  /** Pressed already: the bright button only tells how it goes. */
  waiting: boolean;
}
/** So long a world may be on its way before the one on this device is offered beside it, in ms. */
export const SLOW_MS = 10_000;

const today = (at: number, now: number) => new Date(at).toDateString() === new Date(now).toDateString();
const time = (at: number, locale?: string) => clock(at, at, locale);
const date = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
/** "24 December", and today with its time: "21:04 today". */
export const dayOf = (at: number, now = Date.now(), locale?: string) => today(at, now) ? time(at, locale) + " today" : date(at);

export function offerWords(o: Offered, now = Date.now(), locale?: string): OfferWords {
  const words = (more: Partial<OfferWords> = {}): OfferWords => ({
    said: "", go: "Go on with " + o.name, named: true, small: o.two ? "Changed on two devices" : o.elsewhere ? dayOf(o.at, now, locale) + ", on another device" : "", other: "", waiting: false, ...more,
  });
  switch (o.step) {
    case "opening": return words({ go: "Opening " + o.name + "…", small: "", waiting: true });
    case "slow": return words({ go: "Opening " + o.name + "…", small: "", waiting: true, other: o.here === undefined ? "" : "Open the one on this device" });
    case "failed": case "unreached":
      if (o.here !== undefined) return words({ said: "Couldn't get your latest " + o.name + ". This device has it as of " + dayOf(o.here, now, locale) + ".", go: "Try again", named: false, small: "", other: "Open that one" });
      return words({ said: o.step === "failed" ? "Couldn't get " + o.name + " from your account just now. Try again in a while." : "Couldn't reach your account. Check your connection and press again." });
    case "newer": return words({ said: o.name + " was made with a newer Forge. Reload this page to open it." + (o.inXR ? " You'll leave VR." : ""), go: "Reload", named: false, small: "" });
    case "still-older": return words({ said: "This page is still the older Forge. Try again in a few minutes. " + o.name + " is safe " + (o.inAccount ? "in your account." : "on this device."), go: "Reload", named: false, small: "" });
    default: return words();
  }
}
/** Said once a version from another device is open: it may look different from the picture that was pressed. */
export const openedWords = (name: string, at: number, now = Date.now(), locale?: string) =>
  name + " as you left it on another device, " + (today(at, now) ? "today" : date(at)) + " at " + time(at, locale) + ".";
/** Another world came too late to be offered. */
export const lateWords = (name: string) => name + " is newer, from another device. It's first in My Worlds.";
