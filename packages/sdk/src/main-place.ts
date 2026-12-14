/**
 * Whether a door leads to the visitor's main place: the one door drawn as no other is (main-door.ts,
 * docs/plans/the-cyberspace-door.md). Kept apart from the drawing, with no renderer, so that the engine script answers
 * it for any engine's doors (`NSWP.mainDoor`) as the Three.js kit does for its own.
 */
import { arrival } from "./index.js";

/** An address's place: its site and its path (a trailing `/` and `index.html` aside), and its `#` where it has one. */
function mainPlaceParts(url: string): { origin: string; path: string; hash: string } | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return { origin: u.origin, path: u.pathname.replace(/\/index\.html$/, "/").replace(/\/+$/, ""), hash: u.hash };
  } catch {
    return null;
  }
}

/**
 * Whether `url` is the visitor's main place (`main`, or the kit's own `arrival.mainPlace()`): the same site and path,
 * and the same `#` where the main place's address has one. A door there is the main place's door.
 */
export function leadsToMainPlace(url: string | null | undefined, main: string | null | undefined = arrival.mainPlace()?.url): boolean {
  if (!url || !main) return false;
  const a = mainPlaceParts(url);
  const b = mainPlaceParts(main);
  return !!a && !!b && a.origin === b.origin && a.path === b.path && (!b.hash || a.hash === b.hash);
}
