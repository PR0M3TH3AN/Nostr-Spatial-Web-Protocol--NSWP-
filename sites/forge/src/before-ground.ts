/**
 * What stands on the ground and hides it (buildings, rocks, fences) is drawn first. The ground is the dearest thing to draw,
 * and what lies behind something already drawn is never worked out. Left alone, three.js draws the ground first: it sorts by
 * the age of the materials before the distance. The ground itself is at 0.
 */
export const BEFORE_GROUND = -1;
/**
 * Furniture an arm's length to a room away hides much of the walls behind it, and a wall is dearer still than the ground. It is drawn
 * before them. What stands farther off mostly has a wall in front of it itself, so it keeps its turn after them.
 */
export const BEFORE_WALLS = BEFORE_GROUND - .5;
