/** What a builder may not touch while somebody is there: what they hold, and the place where they stand. */
import { FLOOR, GONE, ROW, type Body } from "./landing-job.js";
import type { MayTouch } from "./workshop.js";
import type { Names } from "./workshop-names.js";

/** Nothing lands this near to a body, in metres. */
export const NEAR_M = 1;
/** Higher than this under them, a new floor lifts them; lower, they step onto it. */
const STEP_M = 0.5;
export const HELD = "held: the person is working on that piece.";

/**
 * Whether one of these boxes would stand within a metre of them. A floor to step onto and a roof overhead may come; a
 * floor under their feet may not go. Asked about twice a second and once before it stands; makes nothing.
 */
export function tooNear(rows: Float32Array, at: Body & { head: number }): boolean {
  for (let i = 0; i < rows.length; i += ROW) {
    const y = rows[i + 1]!, h = rows[i + 4]! / 2, kind = rows[i + 7]!, c = Math.cos(rows[i + 6]!), s = Math.sin(rows[i + 6]!), u = at.x - rows[i]!, v = at.z - rows[i + 2]!;
    const dx = Math.max(0, Math.abs(c * u - s * v) - rows[i + 3]! / 2), dz = Math.max(0, Math.abs(s * u + c * v) - rows[i + 5]! / 2), far = Math.sqrt(dx * dx + dz * dz);
    if (kind === GONE) { if (far < 0.3 && Math.abs(y + h - at.y) < 0.3) return true; continue; }
    if (far >= NEAR_M || y - h > at.y + at.head + 0.3 || y + h < at.y - STEP_M) continue;
    if (kind === FLOOR && y + h <= at.y + STEP_M) continue;
    return true;
  }
  return false;
}

/** Refuses what the person has in hand or selected, by name. */
export const handsOff = (held: () => readonly object[], names: Pick<Names, "of">): MayTouch => (_what, name) => (held().some((o) => names.of(o) === name) ? HELD : true);
