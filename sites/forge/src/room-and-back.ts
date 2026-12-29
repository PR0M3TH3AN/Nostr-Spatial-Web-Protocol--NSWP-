/**
 * "Go to your agents" leaves for the person's own room, and its way back brings them here, where they stood
 * (packages/sdk/src/ui/agents-row.ts). The address is that of an empty map, so this tab remembers which world was open.
 * Going anywhere else is no coming back: then the empty map offers the last world as ever.
 */
import type { NostrEvent } from "@nswp/core";
import { STAY_BACK_SEC } from "../../../packages/sdk/src/stay.js";
import { TOUR } from "./dev-way.js";
import { device, near } from "./device.js";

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

/**
 * What was open as they left for the dev world or a tour. A drawing by the version it is called by (`root`) and by the hash of
 * what was on screen (`drawn`): the two differ where edits stand beside a saved version. A streamed level by the one way it is
 * opened: the bundled one by its name, somebody's published one by its signed post, which is checked again as it is opened.
 * Never an address. `strokes`: it was being sculpted, and these are the strokes, word for word.
 */
export type Left = ({ root: string; drawn: string } | (({ map: "bellwater640" } | { post: NostrEvent }) & { strokes?: string })) & { name?: string };
/**
 * One envelope for each trip, under a key of its own that nothing else writes: whose it is, what it is, and all of it as it
 * was on screen, so that no other tab and no later trip can change what comes back. The tab only remembers the key.
 * Once that very state is open again and kept in its own place (worlds.ts), the envelope is only marked as returned: `back` says
 * when, and where it is kept since, by the strokes' place on this device or by its world. The tab whose key it is can still open
 * it. It goes after `KEEP_MS`, or when a new one needs its room.
 */
export type Envelope = Left & { prefix: string; key: string; at: number; back?: { at: number; in: string } };
export const mostLeft = 5, KEEP_MS = 7 * 86_400_000;
const drawingOf = (key: string) => key + ":drawing", ID = /^[0-9a-f]{32}$/;

function readEnvelope(key: string): Envelope | undefined {
  try {
    const kept = JSON.parse(near.getItem(key) ?? "null"), { prefix, at, name } = kept ?? {};
    if (typeof prefix !== "string" || !key.startsWith(prefix + "left:") || !ID.test(key.slice(prefix.length + 5))) return;
    const base = { prefix, key, at: Number(at) || 0, ...(typeof name === "string" ? { name } : {}), ...(typeof kept.back?.at === "number" ? { back: { at: kept.back.at, in: String(kept.back.in ?? "") } } : {}) }, strokes = typeof kept.strokes === "string" ? { strokes: kept.strokes } : {};
    if (typeof kept.root === "string") return { ...base, root: kept.root, drawn: typeof kept.drawn === "string" ? kept.drawn : kept.root };
    if (kept.map === "bellwater640") return { ...base, map: kept.map, ...strokes };
    if (typeof kept.post?.id === "string" && Array.isArray(kept.post.tags)) return { ...base, post: kept.post, ...strokes };
  } catch { /* Nothing kept. */ }
  return;
}
/** Every envelope of this owner that waits on this device, the newest first. */
export const allLeft = (prefix: string) => every(prefix).filter((e) => !e.back);
/** Those that are back, the one to go first ahead. */
export const allBack = (prefix: string) => every(prefix).filter((e) => e.back).sort((a, b) => a.back!.at - b.back!.at);
function every(prefix: string): Envelope[] {
  const all: Envelope[] = [];
  try {
    for (let i = 0; i < near.length; i++) {
      const key = near.key(i), one = key?.startsWith(prefix + "left:") ? readEnvelope(key) : undefined;
      if (one) all.push(one);
    }
  } catch { /* Web Storage is off. */ }
  return all.sort((a, b) => b.at - a.at);
}
/** Writes an envelope and has the tab remember it. Its key, or nothing where either couldn't be written. */
export function noteTourLeft(prefix: string, left: Left | { root: string }): string {
  const key = prefix + "left:" + Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  const text = JSON.stringify({ prefix, ...left, at: Date.now() });
  try {
    near.setItem(key, text);
    sessionStorage.setItem(TOUR, key);
    if (near.getItem(key) === text && sessionStorage.getItem(TOUR) === key) return key;
  } catch { /* No room, or no storage for this tab at all. */ }
  void dropLeft(key);
  return "";
}
/** The rest of an envelope, and whether all of it can be read back. `drawing`: the text of what is on screen. */
export async function sealLeft(key: string, drawing?: string): Promise<boolean> {
  try {
    if (drawing !== undefined) await device.write(key, [[drawingOf(key), drawing]]);
    await near.done;
    return !near.lost && !!readEnvelope(key) && (drawing === undefined || await device.body(drawingOf(key)) === drawing);
  } catch { return false; }
}
/** What it holds is open again and kept `where`. A device that can't write even this has it waiting on. */
export function markBack(key: string, where: string): void {
  try {
    const kept = JSON.parse(near.getItem(key) ?? "null");
    if (!kept) return;
    near.setItem(key, JSON.stringify({ ...kept, back: { at: Date.now(), in: where } }));
    if (sessionStorage.getItem(TOUR) === key) sessionStorage.removeItem(TOUR);
  } catch { /* It waits. */ }
}
/** The drawing in an envelope, as it was written. */
export const drawingLeft = (key: string) => device.body(drawingOf(key)).catch(() => null);
export async function dropLeft(key: string): Promise<void> {
  try {
    if (sessionStorage.getItem(TOUR) === key) sessionStorage.removeItem(TOUR);
  } catch { /* There was none. */ }
  try {
    near.removeItem(key);
    localStorage.removeItem(drawingOf(key));
  } catch { /* Web Storage is off. */ }
  if (typeof indexedDB !== "undefined") await device.drop([drawingOf(key)]).catch(() => {});
}

/** What they left for their room, read once and only for a while. For the dev world or a tour: this tab's envelope, for as long as it waits. */
export function worldLeft(tour: true): Envelope | undefined;
export function worldLeft(tour?: false): { prefix: string; root: string } | undefined;
export function worldLeft(tour = false) {
  try {
    if (tour) return readEnvelope(sessionStorage.getItem(TOUR) ?? "");
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    sessionStorage.removeItem(KEY);
    if (typeof kept?.prefix === "string" && typeof kept.root === "string" && Math.abs(now() - kept.at) <= STAY_BACK_SEC) return { prefix: kept.prefix, root: kept.root };
  } catch {
    /* Nothing kept. */
  }
  return;
}
