/**
 * What is said when someone moving the intense way presses a door. A doorway is walked into then, and no other way
 * (`pressOf`, @nswp/core), but people click doors, and a click met with silence reads as a door that is broken.
 *
 *   const did = pressOf("use", hit);            // hit: what the dot is on, the door and the thing in hand too
 *   const line = walkInLine(hit, did);
 *   if (line) controls.say(line);
 */
import type { PressDoes, PressHit } from "@nswp/core";
import { takingMouse } from "./fps.js";

/** The one wording, in every world and client. */
export const WALK_IN = "Walk in with W.";
/** How many times it is said in one visit. */
export const WALK_IN_MOST = 2;

let walkInSaid = 0;
/**
 * `WALK_IN`, where a "use" press (F, or a click with the mouse held) came to nothing with the dot on a door; else null.
 * Null too where something in hand takes the click (`hit.item`), for the click that takes the mouse, and once it has
 * been said `WALK_IN_MOST` times on this page. Each line given counts as said.
 */
export function walkInLine(hit: PressHit, did: PressDoes): string | null {
  if (did.does !== "nothing" || !hit.door || hit.item || takingMouse() || walkInSaid >= WALK_IN_MOST) return null;
  walkInSaid++;
  return WALK_IN;
}
