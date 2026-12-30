// "Fine detail on things" (surface-things.ts): every device opens with it (Decision 525), and what somebody has chosen on theirs stays.
import { HEADSET_BROWSERS } from "@nswp/core";
import type { FineWalls } from "./surface-detail.js";

const KEY = "forge:fine-things";
type Things = Pick<FineWalls, "things"> & Partial<Pick<FineWalls, "thingsLean" | "close">>;
/** Whether this device draws the short kind of it, and of what walls show from arm's length. */
export const lean = () => typeof navigator !== "undefined" && HEADSET_BROWSERS.test(navigator.userAgent ?? "");
function chosen() {
  try { const was = localStorage.getItem(KEY); return was === "on" || was === "off" ? was === "on" : undefined; } catch { return undefined; }
}
export function openThings(fine: Things) {
  fine.things = chosen() ?? true;
  fine.thingsLean = lean();
  fine.close?.open(fine.thingsLean);
}
export function chooseThings(fine: Things, on: boolean) {
  fine.things = on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* Then it holds for this page. */ }
}
/** This device's graphics chip turned it down: a choice for it would ask the chip anew on every visit. */
export function refuseThings(fine: Things) { if (chosen()) chooseThings(fine, false); else fine.things = false; }
