/** What a builder may not touch while somebody is there: what they hold, and the place where they stand. */
import { FLOOR, GONE, ROW, type Body } from "./landing-job.js";
import type { MayTouch } from "./workshop.js";
import type { Names } from "./workshop-names.js";

/** Nothing lands this near to a body, in metres. */
export const NEAR_M = 1;
/** Higher than this under them, a new floor lifts them; lower, they step onto it. */
const STEP_M = 0.5;
/** Half their width on the ground, and the air they need over their head. */
const FOOT_M = 0.23, OVER_M = 0.12;
/** How far the box in row `i` is from them, looked at from above. */
function over(rows: Float32Array, i: number, at: Body): number {
  const c = Math.cos(rows[i + 6]!), s = Math.sin(rows[i + 6]!), u = at.x - rows[i]!, v = at.z - rows[i + 2]!;
  const dx = Math.max(0, Math.abs(c * u - s * v) - rows[i + 3]! / 2), dz = Math.max(0, Math.abs(s * u + c * v) - rows[i + 5]! / 2);
  return Math.sqrt(dx * dx + dz * dz);
}
export const HELD = "held: the person is working on that piece.";

/**
 * Whether one of these boxes would stand within a metre of them. A floor to step onto and a roof overhead may come; a
 * floor under their feet may not go. A floor that lifts them has to leave them room up there, under what comes and, by `room`,
 * under what stands there already. Asked about twice a second and once before it stands; makes nothing.
 */
export function tooNear(rows: Float32Array, at: Body & { head: number }, room?: (up: number) => boolean): boolean {
  let up = 0;
  for (let i = 0; i < rows.length; i += ROW) {
    const y = rows[i + 1]!, h = rows[i + 4]! / 2, kind = rows[i + 7]!, far = over(rows, i, at);
    if (kind === GONE) { if (far < 0.3 && Math.abs(y + h - at.y) < 0.3) return true; continue; }
    if (far >= NEAR_M || y - h > at.y + at.head + 0.3 || y + h < at.y - STEP_M) continue;
    if (kind === FLOOR && y + h <= at.y + STEP_M) { if (far < FOOT_M) up = Math.max(up, y + h - at.y); continue; }
    return true;
  }
  if (up < 0.005) return false;
  for (let i = 0; i < rows.length; i += ROW) {
    const low = rows[i + 1]! - rows[i + 4]! / 2;
    if (rows[i + 7] !== GONE && low >= at.y + up - 0.005 && low < at.y + up + at.head + OVER_M && over(rows, i, at) < FOOT_M) return true;
  }
  return !!room && !room(up);
}

/** Refuses what the person has in hand or selected, by name. */
export const handsOff = (held: () => readonly object[], names: Pick<Names, "of">): MayTouch => (_what, name) => (held().some((o) => names.of(o) === name) ? HELD : true);
