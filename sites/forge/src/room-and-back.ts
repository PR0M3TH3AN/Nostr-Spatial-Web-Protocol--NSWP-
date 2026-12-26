/**
 * "Go to your agents" leaves for the person's own room, "Who you are" and "Change how you look" for their client, and the way
 * back brings them here, where they stood (packages/sdk/src/stay.ts). The address is that of an empty map, so this tab remembers which world was open.
 * Going anywhere else is no coming back: then the empty map offers the last world as ever.
 */
import { goingToComeBack, STAY_BACK_SEC } from "../../../packages/sdk/src/stay.js";

const KEY = "forge:back-to";
const now = () => Date.now() / 1000;

/**
 * The page is going. Where it comes back, this world is the one to open. `prefix`: whose it is on this device. A note already
 * written stays when they didn't get away after all: the kit's mark does too, and the next going writes it anew.
 */
export function noteWorldLeft(prefix: string, root: string): void {
  try {
    if (goingToComeBack()) sessionStorage.setItem(KEY, JSON.stringify({ prefix, root, at: now() }));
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
