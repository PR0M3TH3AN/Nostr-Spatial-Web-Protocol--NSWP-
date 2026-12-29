// "Fine detail on things" (surface-things.ts): how it opens on a device, and what somebody has chosen there. A computer opens with it. A
// headset opens without: there it costs more than a picture has to spare, and is there to be tried.
import { HEADSET_BROWSERS } from "@nswp/core";
import type { FineWalls } from "./surface-detail.js";

const KEY = "forge:fine-things";
type Things = Pick<FineWalls, "things" | "thingsHeld"> & Partial<Pick<FineWalls, "thingsLean">>;
/** Whether a fresh page has it. */
export const thingsOpen = (agent = typeof navigator === "undefined" ? "" : navigator.userAgent ?? "") => !HEADSET_BROWSERS.test(agent);
function chosen() {
  try { const was = localStorage.getItem(KEY); return was === "on" || was === "off" ? was === "on" : undefined; } catch { return undefined; }
}
export function openThings(fine: Things) {
  const was = chosen();
  fine.things = was ?? thingsOpen();
  fine.thingsHeld = !!was;
  fine.thingsLean = !thingsOpen();
}
export function chooseThings(fine: Things, on: boolean) {
  fine.things = fine.thingsHeld = on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* Then it holds for this page. */ }
}
/** This device's graphics chip turned it down: a choice for it would ask the chip anew on every visit. */
export function refuseThings(fine: Things) { if (chosen()) chooseThings(fine, false); else fine.things = false; }
