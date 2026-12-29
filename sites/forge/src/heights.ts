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
/** What stands where only format 51 lets it, or nothing. */
export function beyondUsual(s?: Studio): Standing | undefined {
  if (!s) return;
  if (s.models?.some((a) => a.poses.some((p) => beyond(p.y)))) return "model";
  if (s.effects?.some((e) => beyond(e.y))) return "effect";
  if (s.decals?.some((d) => beyond(d.y))) return "decal";
  if (s.signs?.some((p) => beyond(p.y))) return "sign";
  if (s.zones?.some((z) => beyond(z.y, z.h))) return "volume";
  if (s.entities?.some((e) => e.floor !== undefined && beyond(e.floor))) return "entrance";
}
