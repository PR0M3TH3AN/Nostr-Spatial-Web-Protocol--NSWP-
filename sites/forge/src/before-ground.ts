/**
 * What stands on the ground and hides it (buildings, rocks, fences) is drawn first. The ground is the dearest thing to draw,
 * and what lies behind something already drawn is never worked out. Left alone, three.js draws the ground first: it sorts by
 * the age of the materials before the distance. The ground itself is at 0.
 */
export const BEFORE_GROUND = -1;
