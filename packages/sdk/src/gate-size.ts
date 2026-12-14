import { PRESS } from "@nswp/core";

/**
 * The standard doorway's opening, in metres. In a file of its own so that
 * anything can read it without bringing a renderer along: the Three.js kit
 * models the doorway from these, and so does every other engine's.
 */
export const PORTAL_WIDTH = 1.5;
export const PORTAL_HEIGHT = 2.1;
/** Where the doorway's straight sides end and its round top begins. */
export const PORTAL_SPRING = PORTAL_HEIGHT - PORTAL_WIDTH / 2;
/** How far above the floor the middle of a doorway's sign hangs. */
export const PORTAL_SIGN_HEIGHT = PORTAL_HEIGHT + 0.72;
/**
 * How near a visitor must be to choose a door from where they stand, in metres: ten feet. Further off, a door is
 * not lit when pointed at and a press on it does not go through, so nobody crosses a world by a stray click on a
 * door at the far end of it. Walking into a doorway always goes through.
 */
export const DOOR_REACH = PRESS.doorReach;
/**
 * The least distance between the middles of two doors, in metres: a door's own width and a clear metre of wall.
 * Nearer than this, two doors' frames, signs and marks run into each other, and someone pointing from across a
 * room can't tell which one they have. Every way of laying doors out goes by it (`door-layout.ts`), in every
 * engine. (The owner, 2026-11-21: "Let's make sure there is a minimum distance separation between each door.")
 */
export const DOOR_SPACING = 2.5;

/** How long a door's light takes to come to its picture's colour, in seconds (`PortalGate.setGlow`, and an engine's own doors). */
export const DOOR_GLOW_FADE_S = 0.6;
/**
 * How strong a door's light is (the glow round its arch and the pool on the floor in front of it), against what it was
 * before 2026-12-07: the design's 1.8 x (docs/plans/door-glow-from-its-picture.md, picture 3), the owner's choice
 * ("Make it stronger"). Every door's light, in its picture's colour or the world's, so none is dimmer than its
 * neighbour while its picture comes.
 */
export const DOOR_GLOW_STRENGTH = 1.8;

/**
 * The door to the visitor's main place (docs/plans/the-cyberspace-door.md): taller than every other door by this, the
 * same width, in every engine. The owner, 2026-12-08: "a bit taller by default than the other doors".
 */
export const MAIN_DOOR_SCALE = 1.25;
/** Its opening's height, in metres. */
export const MAIN_DOOR_HEIGHT = PORTAL_HEIGHT * MAIN_DOOR_SCALE;
/** Where its straight sides end and its round top begins. */
export const MAIN_DOOR_SPRING = MAIN_DOOR_HEIGHT - PORTAL_WIDTH / 2;
/** How far above the floor the middle of its sign hangs: over the spires on its crown. */
export const MAIN_DOOR_SIGN_HEIGHT = MAIN_DOOR_HEIGHT + 1.12;
/**
 * Its colours: the warm neon of its edges ("with the warm neon": amber to soft gold, never the cool cyan of the rest
 * of Cyberspace), and the blue-white of the hyperspace inside. Its own, whatever a world's colours or a door's picture.
 */
export const MAIN_DOOR_NEON = "#ffb45c";
export const MAIN_DOOR_HYPERSPACE = "#5aa8ff";
