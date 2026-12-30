import { usual, type Heights } from "./heights.js";
export const designs = ["Crack", "Splatter", "Damp", "Scuff", "Impact", "Lath", "Pothole", "Hazard", "Ash", "Split", "Hairline", "Settling"] as const;
/**
 * The kinds a tool offers. Split, Hairline and Settling are read and drawn, but a Forge from before 24 December 2026 refuses a world that
 * has one, so no menu gives them yet: take the slice away, one release after a Forge that reads them is live.
 */
export const offered = designs.slice(0, 9);
/** A world with one of these is saved as format 22 (voxel/recipe.ts). */
export const since22 = designs.slice(9);
export type Decal = {
  kind: (typeof designs)[number];
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
  normal: [number, number, number];
  tint?: number; opacity?:number;
  soil?: true;
};
export function decals(list?: Decal[], at: Heights = usual) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > 48) throw Error("Use up to 48 decals.");
  const int = (n: number, min: number, max: number) => {
    if (!Number.isSafeInteger(n) || n < min || n > max) throw Error("Invalid decal placement.");
    return n || 0;
  };
  if (!list.length) return;
  return list.map((d): Decal => {
    if (
      !d ||
      !designs.includes(d.kind) ||
      !Array.isArray(d.normal) ||
      d.normal.length !== 3 ||
      (d.soil !== undefined && d.soil !== true)
    )
      throw Error("Invalid decal.");
    const normal = d.normal.map((n) => int(n, -1000, 1000)) as Decal["normal"];
    if (Math.abs(Math.hypot(...normal) - 1000) > 2) throw Error("Invalid decal normal.");
    return {
      kind: d.kind,
      ...(d.tint===undefined?{}:{tint:int(d.tint,0,0xffffff)}),
      ...(d.opacity===undefined?{}:{opacity:int(d.opacity,0,100)}),
      x: int(d.x, -320000, 320000),
      y: int(d.y, at.low, at.high),
      z: int(d.z, -320000, 320000),
      angle: int(d.angle, 0, 359),
      size: int(d.size, 100, 5000),
      normal,
      ...(d.soil ? { soil: true } : {}),
    };
  });
}
