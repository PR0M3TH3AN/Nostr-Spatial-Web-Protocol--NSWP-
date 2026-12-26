/**
 * "Go to your agents" leaves for the person's own room, and its way back brings them here, where they stood
 * (packages/sdk/src/ui/agents-row.ts). The address is that of an empty map, so this tab remembers which world was open.
 * Going anywhere else is no coming back: then the empty map offers the last world as ever.
 */
import { STAY_BACK_SEC } from "../../../packages/sdk/src/stay.js";

const KEY = "forge:back-to";
/** The kit marks the tab this long before the page goes, at most: it looks up the way back's door and shows the crossing. */
const JUST_NOW_SEC = 20;
const now = () => Date.now() / 1000;

/** The kit has just marked this tab as one that comes back (`markComingBack`). */
function comesBack(): boolean {
  const at = Number(sessionStorage.getItem("nswp:stood-back:" + location.pathname) ?? NaN);
  return Math.abs(now() - at) <= JUST_NOW_SEC;
}

/** The page is going. Where it comes back, this world is the one to open. `prefix`: whose it is on this device. */
export function noteWorldLeft(prefix: string, root: string): void {
  try {
    if (comesBack()) sessionStorage.setItem(KEY, JSON.stringify({ prefix, root, at: now() }));
  } catch {
    /* The empty map offers it. */
  }
}

/** The world they left for their room a while ago, read once. */
export function worldLeft(): { prefix: string; root: string } | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    sessionStorage.removeItem(KEY);
    if (typeof kept?.prefix === "string" && typeof kept.root === "string" && Math.abs(now() - kept.at) <= STAY_BACK_SEC) return { prefix: kept.prefix, root: kept.root };
  } catch {
    /* Nothing kept. */
  }
  return;
}
