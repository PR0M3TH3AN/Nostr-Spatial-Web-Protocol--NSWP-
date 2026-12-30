import type { Studio } from "./voxel/studio.js";

/**
 * How low and how high a thing may stand, in mm. On most maps that is from -8 to 24 m, and until 29 December 2026 it was so on
 * tall maps too, though their ground goes from -128 to 384 m. Since world format 51 a thing may stand wherever the ground can be.
 * Building pieces, lamps and water had the tall map's heights before (formats 5 and 49).
 */
export type Heights = { readonly low: number; readonly high: number };
export const usual: Heights = { low: -8000, high: 24000 }, onTallMaps: Heights = { low: -128000, high: 384000 };
export type Standing = "model" | "effect" | "decal" | "sign" | "volume" | "entrance";
const beyond = (y: number, h = 0) => y < usual.low || y + h > usual.high;
/** What stands where only format 51 lets it, and whether it is too low there rather than too high. Or nothing. */
export function beyondUsual(s?: Studio): { what: Standing; low: boolean } | undefined {
  const found = s && first(s);
  return found && { what: found[0], low: found[1] < usual.low };
}
function first(s: Studio): [Standing, number] | undefined {
  for (const a of s.models ?? []) for (const p of a.poses) if (beyond(p.y)) return ["model", p.y];
  for (const e of s.effects ?? []) if (beyond(e.y)) return ["effect", e.y];
  for (const d of s.decals ?? []) if (beyond(d.y)) return ["decal", d.y];
  for (const p of s.signs ?? []) if (beyond(p.y)) return ["sign", p.y];
  for (const z of s.zones ?? []) if (beyond(z.y, z.h)) return ["volume", z.y];
  for (const e of s.entities ?? []) if (e.floor !== undefined && beyond(e.floor)) return ["entrance", e.floor];
}
