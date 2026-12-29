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
 * What was open. A drawing by its hash, and by the hash of what was on screen (`drawn`): the two differ where edits stand
 * beside a saved version. A streamed level by the one way it is opened: the bundled one by its name, somebody's published
 * one by its signed post, which is checked again as it is opened. Never an address. `strokes`: it was being sculpted, and
 * these are the strokes, word for word: another tab may write its own over the device's meanwhile.
 */
export type Left = { root: string; drawn?: string } | (({ map: "bellwater640" } | { post: NostrEvent }) & { strokes?: string });

/**
 * Separate from the room trip. A direct tour link never supplies a root. Says whether the tab really has it: without a way
 * back nobody leaves. `null`: nothing was open that a new page hasn't got.
 */
export function noteTourLeft(prefix: string, left: Left | null): boolean {
  try {
    if (!left) return sessionStorage.removeItem(TOUR), true;
    const note = JSON.stringify({ prefix, ...left, at: now() });
    try {
      sessionStorage.setItem(TOUR, note);
    } catch {
      /* Full: what stood there stands there still, and is no way back to this. */
    }
    return sessionStorage.getItem(TOUR) === note;
  } catch { /* No storage for this tab at all. */ }
  return !left;
}

/** What was left is open again: only now is the note used up. */
export function tourIsBack(): void {
  try { sessionStorage.removeItem(TOUR); } catch { /* There was none. */ }
}

/** "Back to Forge" from a page that has no world of its own: to what was open, where this tab left something. */
export function backToForge(): "/" | "/?tour=return" {
  try { return sessionStorage.getItem(TOUR) ? "/?tour=return" : "/"; } catch { return "/"; }
}

/**
 * The world they left for their room or tour. The room's is read once, and only for a while. The tour's stands until that
 * world is open again (`tourIsBack`), however long they were away: a reload tries once more.
 */
export function worldLeft(tour = false): ({ prefix: string } & Left) | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(tour ? TOUR : KEY) ?? "null");
    if (!tour) sessionStorage.removeItem(KEY);
    if (typeof kept?.prefix !== "string" || (!tour && !(Math.abs(now() - kept.at) <= STAY_BACK_SEC))) return;
    const { prefix } = kept, strokes = typeof kept.strokes === "string" ? { strokes: kept.strokes } : {};
    if (typeof kept.root === "string") return { prefix, root: kept.root, ...(tour && typeof kept.drawn === "string" ? { drawn: kept.drawn } : {}) };
    if (tour && kept.map === "bellwater640") return { prefix, map: kept.map, ...strokes };
    if (tour && typeof kept.post?.id === "string" && Array.isArray(kept.post.tags)) return { prefix, post: kept.post, ...strokes };
  } catch {
    /* Nothing kept. */
  }
  return;
}
