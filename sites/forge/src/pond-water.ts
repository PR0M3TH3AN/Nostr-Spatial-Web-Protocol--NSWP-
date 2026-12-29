// What a new pond starts with: still, fresh water of its own, whatever the world's water is.
import { waves } from "./environment.js";
import { maxOwnWaters, type OwnWater } from "./own-waters.js";
import { deepest, overPond, pondBounds, widened } from "./voxel/pond.js";
import type { Mark, Studio } from "./voxel/studio.js";

/** Green where it is shallow, brown where it is deep, and clear at the edge. No waves, and no foam on the shore. */
export const freshWater = { shallow: 0x7a8a3e, deep: 0x474a1b, fx: { clarity: 60, edge: 0, still: waves.Lake } } as const satisfies Omit<OwnWater, "x" | "z">;

type Height = (x: number, z: number) => number;

/**
 * The level of a pond inside a line, in mm: under the lowest ground along it, or at the water that stands there. So the water
 * needs no dam on the lower side of a slope. The bank just outside the line counts too.
 */
export function pondLevel(line: Mark["points"], radius: number, ground: Height, water: Height) {
  let low = Infinity;
  for (const ring of [line, widened(line, radius / 2)])
    ring.forEach(([x, z, h], i) => {
      const [u, v] = ring[(i + 1) % ring.length]!, parts = Math.min(64, Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 500)));
      for (let k = 0; k < parts; k++) {
        const a = Math.round(x + ((u - x) * k) / parts), b = Math.round(z + ((v - z) * k) / parts), y = ground(a, b);
        // No ground is known there: what the pointer met at the line has to do.
        if (Number.isFinite(y) || (ring === line && !k)) low = Math.min(low, Math.max((Number.isFinite(y) ? y : h) - 65, water(a, b)));
      }
    });
  // On a small map the ground itself ends at -8 m. On a tall one a pond too low or too high is refused, not moved.
  return low < -8065 ? Math.round(low) : Math.max(-7000, Math.round(low));
}

/**
 * Gives a new pond its own water. One that touches water which is there already becomes a part of it and follows its settings,
 * and one at a place with settings that wait for water gets those. Says so if there is no room for another entry.
 */
export function fillPond(s: Studio, m: Mark, ground: Height, water: Height): string | undefined {
  const [x, z, u, v] = pondBounds(m.points) as [number, number, number, number], span = Math.max(u - x, v - z) + 2 * m.radius;
  const step = Math.max(250, Math.ceil(span / 256));
  // The sea's level lies under the land too. There is sea only where the ground is lower.
  if (overPond(m, step, (a, b) => { const level = water(a, b); return level > -Infinity && (level !== s.sea || ground(a, b) < level); })) return;
  if (s.waters?.length && overPond(m, step, (a, b) => s.waters!.some((w) => Math.abs(a - w.x) <= step / 2 && Math.abs(b - w.z) <= step / 2))) return;
  if ((s.waters?.length ?? 0) >= maxOwnWaters) return maxOwnWaters + " waters have settings of their own already. This pond has the world's.";
  const middle = m.points[m.points.length >> 1]!, at = m.enclosed ? deepest(m.points.slice(0, -1)) : { x: middle[0], z: middle[1] };
  (s.waters ??= []).push({ x: at.x, z: at.z, ...structuredClone(freshWater) });
  return undefined;
}
