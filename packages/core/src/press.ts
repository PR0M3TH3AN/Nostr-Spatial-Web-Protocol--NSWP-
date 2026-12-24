/**
 * What a press does: one rule, the kit's, in every world (docs/backlog/door-presses-and-the-dart-gun.md).
 *
 * A page casts its own ray, by whatever engine draws it, and hands over what the ray met. `pressOf` says what that
 * press does, in one order, so that no page keeps an order of its own: the kit's Three.js page, the engine script
 * (`NSWP.press`, for Godot and other engines), and a client's own pages all ask it. The owner, 2026-12-03: "These
 * things need to be really consistent across all worlds."
 *
 * A thing a world gave a meaning ("Press the bell to start") is meant by a click, a touch and a headset's trigger alike:
 * at once within `PRESS.meanReach`, and further off walked to first (in a headset, a jump to just inside reach).
 *
 * A door answers a press only from within `PRESS.doorReach`, with or without something in hand, by a mouse, a
 * finger, a headset's trigger or "use". A door further off is walked towards, never gone through. A press that is
 * the held thing's (it fires) is never also a door's. A hit the page didn't name is nothing: `pressOf` never guesses
 * a door from a bare thing to press, so a page that forgets to mark a door fails shut, not open.
 */
import type { Meaning } from "./meanings.js";
import { hypot } from "./hypot.js";

/** The numbers of a press, in metres and milliseconds: the same in every world and every engine. */
export const PRESS = {
  /**
   * How near a visitor must be to choose a door from where they stand: ten feet. Further off, a door is not lit when
   * pointed at, and a press on it is a few steps towards it. Walking into a doorway always goes through.
   */
  doorReach: 3.05,
  /** How near a thing a world gave a meaning must be for a press to mean it at once: further off, it is walked to first. `fire` reaches anything in view. */
  meanReach: 2,
  /** A press shorter than this is a tap, and may be the held thing's; one held longer is the visitor walking, choosing someone or going through a door. */
  tapMs: 320,
} as const;

/**
 * How a press was made:
 * - `click`: a mouse, at a desk, moving the casual way;
 * - `touch`: a finger on a screen (never the held thing's: its own buttons are under the thumb);
 * - `trigger`: a headset's trigger, from one hand;
 * - `use`: F, or a click while moving the intense way (the middle of the view). A door is never pressed this way:
 *   moving the intense way, a doorway is walked into.
 */
export type PressWay = "click" | "touch" | "trigger" | "use";

/** What a press's ray met, as the page that cast it saw it. Leave out what it didn't meet. */
export interface PressHit {
  /** A panel, the headset's console, or a key of its keyboard. */
  panel?: boolean;
  /** A thing the world said a meaning of, and how far it is over the floor (`floorFar`). */
  meant?: { meaning: Meaning; far: number };
  /**
   * Something in hand that does something on a press. `heldMs` is how long the press was held (a click's); `hand` is
   * whether it is in the hand that pressed (a trigger's). Left out, nothing in hand does anything.
   */
  item?: { heldMs?: number; hand?: boolean };
  /** Someone's picture, over their head. */
  person?: boolean;
  /** The first door along the ray, whatever its distance, by the page's own number for it, and how far it is over the floor (`floorFar`). */
  door?: { door: number; far: number };
  /**
   * The title over a door (its sign), where the ray met it before any door: the door's number and how far the door is
   * over the floor. Left out by a page whose doors' titles open nothing.
   */
  title?: { door: number; far: number };
  /** A world's shut gate (a paid world's front room), and how far it is along the ray. */
  gate?: { far: number };
  /** The floor, somewhere to stand. */
  floor?: boolean;
}

/** What the press does. A page does it its own way: a walk on a flat screen, a jump in a headset. */
export type PressDoes =
  | { does: "panel" }
  /** Mean it: at once, or (`walk`) walked to first, and meant if they got there. */
  | { does: "mean"; walk: boolean }
  /** The held thing's first press, sent where they pressed. */
  | { does: "item" }
  | { does: "person" }
  /** Go through this door. */
  | { does: "door"; door: number }
  /** Show what this door's world says of itself. Never through the door. */
  | { does: "title"; door: number }
  /** A door too far off to choose: a few steps towards it, stopping just inside reach. */
  | { does: "towards-door"; door: number }
  | { does: "gate" }
  /** A step to where they pressed. */
  | { does: "floor" }
  | { does: "nothing" };

const near = (far: unknown, reach: number): boolean => typeof far === "number" && Number.isFinite(far) && far >= 0 && far <= reach;
const isDoor = (d: unknown): d is { door: number; far: number } =>
  !!d && typeof d === "object" && Number.isInteger((d as { door?: unknown }).door) && (d as { door: number }).door >= 0 && typeof (d as { far?: unknown }).far === "number";

/**
 * What a press does, in the kit's one order:
 *
 * 1. a panel (the headset's console and keyboard count as one);
 * 2. a thing the world gave a meaning, by a click or a touch (never "use");
 * 3. the held thing's first press: a click held less than `PRESS.tapMs`, or the trigger of the hand that holds it.
 *    Never a touch, and never "use";
 * 3a. a thing the world gave a meaning, by a headset's trigger: after the held thing, as the hand that holds something
 *    that fires has its trigger taken by it (aimed at the thing, it fires at it), and the other hand means the thing.
 * 4. someone's picture;
 * 4a. the title over a door within `PRESS.doorReach`: about that door's world, never through it;
 * 5. a door within `PRESS.doorReach`;
 * 6. a shut gate within `PRESS.doorReach`;
 * 7. a door beyond reach, or the title over one: towards it;
 * 8. the floor.
 *
 * "use" is a panel, then someone, then a door's title within reach, then nothing: moving the intense way, a doorway is
 * walked into.
 */
export function pressOf(way: PressWay, hit: PressHit): PressDoes {
  const h = hit && typeof hit === "object" ? hit : {};
  if (h.panel === true) return { does: "panel" };
  const title = isDoor(h.title) ? h.title : null;
  const titleNear = title && near(title.far, PRESS.doorReach) ? title : null;
  if (way === "use") return h.person === true ? { does: "person" } : titleNear ? { does: "title", door: titleNear.door } : { does: "nothing" };
  const meant = h.meant && typeof h.meant.meaning === "string" ? h.meant : null;
  const mean = (m: { meaning: Meaning; far: number }): PressDoes => ({ does: "mean", walk: m.meaning !== "fire" && !near(m.far, PRESS.meanReach) });
  if ((way === "click" || way === "touch") && meant) return mean(meant);
  if (h.item) {
    if (way === "click" && (typeof h.item.heldMs !== "number" || h.item.heldMs < PRESS.tapMs)) return { does: "item" };
    if (way === "trigger" && h.item.hand === true) return { does: "item" };
  }
  if (way === "trigger" && meant) return mean(meant);
  if (h.person === true) return { does: "person" };
  if (titleNear) return { does: "title", door: titleNear.door };
  // Nearer than any door the ray met: a far title is its own door, to walk towards.
  const door = title ?? (isDoor(h.door) ? h.door : null);
  if (door && near(door.far, PRESS.doorReach)) return { does: "door", door: door.door };
  if (h.gate && near(h.gate.far, PRESS.doorReach)) return { does: "gate" };
  if (door) return { does: "towards-door", door: door.door };
  if (h.floor === true) return { does: "floor" };
  return { does: "nothing" };
}

/** Whether a door this far off (`floorFar`) is lit when pointed at: only where a press on it would go through. */
export const doorLit = (far: number): boolean => near(far, PRESS.doorReach);

/**
 * How far apart two places are over the floor, in metres: the visitor's head and a door's foot, or a thing. Up and
 * down don't count, so a door is as near from a step as from the floor beside it. Every page measures a press's
 * distance with this, so none measures it differently.
 */
export function floorFar(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return hypot(to.x - from.x, to.z - from.z);
}
