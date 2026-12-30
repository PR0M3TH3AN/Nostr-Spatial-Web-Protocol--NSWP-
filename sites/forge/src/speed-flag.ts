declare const __speedTests: boolean;
export const speedTests = typeof __speedTests !== "undefined" && __speedTests;

// The Dev world's Games and tests list owns the only link. The kit handles
// the immersive arrival fragment separately. Never accept other query flags.
export const speedPath = "/?speed=1";
export function speedAt(page: Pick<Location,"pathname"|"search">) {
  return speedTests && page.pathname + page.search === speedPath;
}
