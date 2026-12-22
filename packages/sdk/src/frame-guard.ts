/**
 * A part of a frame that throws takes only itself: the frame's other parts go on (walking, the menu button, drawing,
 * and above all the way out of a headset), and what went wrong is said in the console once, with its stack.
 *
 * Found by a trial (intent in every mode, step 4): an error in one part of the headset's input each frame stopped the
 * rest of that frame, every frame, and showed nowhere a page error would. In a headset that is a world that stops
 * drawing and can't be left by its menu.
 *
 *   const guard = createFrameGuard("headset input");
 *   guard("moving", () => …);   // throws: said once, and the next part still runs
 *   guard("held", () => …);
 */
import { noteWorld } from "./noted.js";

/**
 * What a visitor is told, once a visit, when a part of a world's frame fails and is left out (the rest goes on): the
 * same words in every world, the kit's own and the template's. It is where a visitor who never opens Help learns of the
 * fault log (world-log.ts), which has noted what stopped.
 */
export const WORLD_PART_STOPPED = "Part of this world stopped working. The menu and the way out still work. Help has a fault log you can copy.";

/** How many distinct errors one guard says, at most: a part failing a new way each frame is not a flood. */
export const FRAME_GUARD_SAYS = 20;

/** The part that stopped, as the debug log's one word for it (world-events.ts), from the name its guard was given. */
const PART_WORDS = [
  [/own update/, "world-code"],
  [/drawing/, "drawing"],
  [/hand|held/, "hands"],
  [/menu|wrist/, "menu"],
  [/panel|pad/, "panels"],
  [/door/, "doors"],
  [/crossing/, "crossing"],
  [/walk|look|moving|turn/, "walking"],
  [/seat/, "seats"],
  [/people/, "people"],
  [/place/, "place"],
] as const;
export const partWord = (part: string) => PART_WORDS.find(([like]) => like.test(part))?.[1] ?? "other";

export type FrameGuard = (part: string, fn: () => void) => void;

/** A guard for one keeper of a frame's work (`what`): each part run by it, its errors said once. */
export function createFrameGuard(what: string, say: (words: string, error: unknown) => void = (w, e) => console.error(w, e)): FrameGuard {
  const said = new Set<string>();
  return (part, fn) => {
    try {
      fn();
    } catch (error) {
      const key = `${part}\n${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
      if (said.has(key) || said.size >= FRAME_GUARD_SAYS) return;
      said.add(key);
      noteWorld("part", { stopped: partWord(part) });
      say(`[nswp] ${what}: "${part}" failed, and is left out of this frame (said once; the rest goes on):`, error);
    }
  };
}
