/**
 * To the dev world and back (dev-world.ts). Its address is this one constant, and what a tab remembers is only which of
 * its doors one went through: a name, looked up in the page's own list, never an address. Light on purpose: the dev
 * world's page has none of the Forge in it.
 */
import { arrival } from "nswp-sdk";
import { buildArrivalUrl, type Arrival } from "@nswp/core";
import { leavingOnPurpose } from "nswp-sdk/keep-open";

export const DEV_WORLD = "/dev/";
const DOOR = "forge:dev-door";
/** Where this tab remembers what it left open in the Forge: the key of an envelope (room-and-back.ts). */
export const TOUR = "forge:tour-back-to";
/** "Back to Forge" from a page that has no world of its own: to what was open, where this tab left something. */
export function backToForge(): "/" | "/?tour=return" {
  try { return sessionStorage.getItem(TOUR) ? "/?tour=return" : "/"; } catch { return "/"; }
}

/**
 * What this visit already has, for a hop between our own pages: an arrival that leaves these out makes the tab forget
 * them (the way home, the main place, the signer, one's look).
 */
export function sameVisit(): Partial<Omit<Arrival, "v">> {
  const airlock = arrival.returnAirlock(), main = arrival.mainPlace(), signer = arrival.signer(), look = arrival.look(), avatar = arrival.avatar();
  return { ...(airlock ? { airlock } : {}), ...(airlock && main ? { main } : {}), ...(signer ? { signer } : {}), ...(airlock && look ? { look } : {}), ...(airlock && look && avatar ? { avatar } : {}) };
}

/** Another page of this site, from its own list alone. In VR the session goes along; on a screen it is a plain address. */
export function openOwnPage(path: string, immersive: boolean) {
  const target = new URL(path, location.origin);
  if (!path.startsWith("/") || target.origin !== location.origin) throw Error("Not a page of ours.");
  leavingOnPurpose();
  location.assign(immersive ? buildArrivalUrl(target.href, { ...sameVisit(), immersive: true }) : target.href);
}

export function noteDevDoor(id: string | null) {
  try {
    if (id) sessionStorage.setItem(DOOR, id);
    else sessionStorage.removeItem(DOOR);
  } catch { /* They stand at the entrance. */ }
}

/** The door they went through, read once. Anything that isn't in this page's list is nothing. */
export function devDoorLeft<T extends { id: string }>(doors: readonly T[]): T | undefined {
  try {
    const id = sessionStorage.getItem(DOOR);
    sessionStorage.removeItem(DOOR);
    return doors.find((d) => d.id === id);
  } catch { return; }
}
