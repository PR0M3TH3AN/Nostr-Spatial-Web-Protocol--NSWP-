/**
 * "Go to your agents" leaves for the person's own room, and its way back brings them here, where they stood
 * (packages/sdk/src/ui/agents-row.ts). The address is that of an empty map, so this tab remembers which world was open.
 * Going anywhere else is no coming back: then the empty map offers the last world as ever.
 */
import type { NostrEvent } from "@nswp/core";
import { STAY_BACK_SEC } from "../../../packages/sdk/src/stay.js";

const KEY = "forge:back-to", TOUR = "forge:tour-back-to";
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

/**
 * What was open: a drawing by its hash, or a streamed level by the one way it is opened. The bundled one by its name,
 * somebody's published one by its signed post, which is checked again as it is opened. Never an address.
 */
export type Left = { root: string } | { map: "bellwater640" } | { post: NostrEvent };

/** Separate from the room trip. A direct tour link never supplies a root. */
export function noteTourLeft(prefix: string, left: Left | null): void {
  try {
    sessionStorage.removeItem(TOUR);
    if (left) sessionStorage.setItem(TOUR, JSON.stringify({ prefix, ...left, at: now() }));
  } catch { /* The verified drawing is still in My Worlds. */ }
}

/** "Back to Forge" from a page that has no world of its own: to what was open, where this tab left something. */
export function backToForge(): "/" | "/?tour=return" {
  try { return sessionStorage.getItem(TOUR) ? "/?tour=return" : "/"; } catch { return "/"; }
}

/** The world they left for their room or tour a while ago, read once. */
export function worldLeft(tour = false): ({ prefix: string } & Left) | undefined {
  try {
    const key = tour ? TOUR : KEY;
    const kept = JSON.parse(sessionStorage.getItem(key) ?? "null");
    sessionStorage.removeItem(key);
    if (typeof kept?.prefix !== "string" || !(Math.abs(now() - kept.at) <= STAY_BACK_SEC)) return;
    const { prefix } = kept;
    if (typeof kept.root === "string") return { prefix, root: kept.root };
    if (tour && kept.map === "bellwater640") return { prefix, map: kept.map };
    if (tour && typeof kept.post?.id === "string" && Array.isArray(kept.post.tags)) return { prefix, post: kept.post };
  } catch {
    /* Nothing kept. */
  }
  return;
}
