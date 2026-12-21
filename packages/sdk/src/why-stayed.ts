/**
 * Why a visitor is still here after a door, and what to tell them (docs/backlog/a-failed-door-says-what-to-do.md): one
 * who chose to stay needs no message, and one whose door failed needs to know what to do. The answer is the browser's,
 * where it takes doors itself (`nswp.navigate`, browser/spec.md section 4):
 *
 * - it settles false: it has dealt with it on its own screen, and nothing is left to say. That is certain only from a
 *   browser that says `can("navigateReason")`: from an older one false may be a failed door too;
 * - it rejects: it showed nothing, so this page says it. An error named `NetworkError`: the world couldn't be reached.
 */
export type StayedWhy =
  /** Dealt with already, on the browser's own screen or by the visitor's press on "Stay here": nothing to say. */
  | "dealt"
  /** An older browser's plain no: they stayed, or it failed. */
  | "refused"
  /** No answer at all, and the page is still in front of them (`GO_UNANSWERED_S`). */
  | "unanswered"
  /** The world couldn't be reached. */
  | "unreachable"
  /** It went wrong, and nobody has told them. */
  | "failed";

/** What a door's error means. Takes anything thrown, an Error or not. */
export function whyStayed(error: unknown): "unreachable" | "failed" {
  try {
    return (error as { name?: unknown } | null)?.name === "NetworkError" ? "unreachable" : "failed";
  } catch {
    return "failed";
  }
}

/** What to tell them, or null for nothing. `what` they went by: a doorway, a link in the chat, or a row of the menu. */
export function stayedLine(why: StayedWhy, what: "door" | "link" | "row" = "door"): string | null {
  if (why === "dealt") return null;
  if (why === "unreachable") return "That world couldn't be reached. Try again in a moment.";
  if (what === "link") return "That link didn't open. Press it again to try.";
  return what === "row" ? "That didn't open. Press it again to try." : "That door didn't open. Walk in or press it to try again.";
}
