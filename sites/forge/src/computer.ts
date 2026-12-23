import { whereItRan } from "@nswp/core";
import { deviceForms } from "nswp-sdk/three";
import { here, inBitBrowser } from "./ran.js";

/**
 * A computer, and surely so. A headset's own browser, a phone, a tablet and anything that can't be told are none, on
 * their flat pages too. A computer with a headset plugged in is one.
 */
export const onComputer = (page = here(), touches = globalThis.navigator?.maxTouchPoints ?? 0, main = deviceForms().main) =>
  whereItRan({ agent: page.agent, touches }).device === "desktop" && !inBitBrowser(page) && main === "desk";
