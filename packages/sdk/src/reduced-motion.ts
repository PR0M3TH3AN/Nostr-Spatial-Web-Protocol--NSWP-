/**
 * Whether the device asks for less motion (`prefers-reduced-motion: reduce`), from one query reducedMotionQuery for the page. A
 * query's `.matches` follows the setting live, so it is made once, not on every ask: a door asks before each of its
 * draws (each eye's, in a headset), where making a new query each time was a cost of its own. Made again only if
 * `matchMedia` itself is replaced (a test's stand-in, say).
 */
let reducedMotionQuery: { from: typeof matchMedia; query: MediaQueryList } | null = null;

export function prefersReducedMotion(): boolean {
  try {
    if (typeof matchMedia !== "function") return false;
    if (reducedMotionQuery?.from !== matchMedia) reducedMotionQuery = { from: matchMedia, query: matchMedia("(prefers-reduced-motion: reduce)") };
    return reducedMotionQuery.query.matches;
  } catch {
    return false;
  }
}
