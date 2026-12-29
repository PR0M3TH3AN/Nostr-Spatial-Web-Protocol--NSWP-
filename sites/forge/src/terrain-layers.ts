import { groundMaterialOf } from "./terrain-library.js";

/**
 * One layer of the ground (world format 36): a material and where it shows. An area's list goes from the bottom up, and
 * the bottom one lies under everything. Whole numbers only, like the rest of a recipe. What a layer leaves out has the
 * defaults of terrain-rules.ts, and a world without layers keeps its bytes, its hash and its look.
 */
export type GroundLayer = {
  /** An `id` of terrain-library.ts. */
  material: string;
  /** A colour of its own, sRGB. */
  color?: number;
  /** Steepness from and to, in degrees: 0 is flat, 90 a wall and everything that hangs over. */
  slope?: [number, number];
  /** How many degrees the edge fades over, to each side. */
  slopeFade?: number;
  /** Height from and to in the world, in mm. */
  height?: [number, number];
  /** How far the edge fades, to each side, in mm. */
  heightFade?: number;
  /** How ragged its edges are, in percent. */
  breakup?: number;
  /** How much of its place it fills, in percent. Below 100 it lies in patches. */
  coverage?: number;
  /** Also on ground that was dug or eroded at least this much, in percent, whatever its slope and height. */
  worn?: number;
  /** How deep its surface is up close, in percent: 0 is flat, 100 its own depth. Read here, drawn by a later Forge. */
  depth?: number;
  /** Kept in the list and not drawn. */
  off?: true;
};
/** Four materials, and a second four where an area needs them. */
export const maxGroundLayers = 8;
export const heightLimits = [-128000, 384000] as const;

export function groundLayers(list: GroundLayer[]): GroundLayer[] {
  const no = (): never => {
    throw Error("Invalid ground layer.");
  };
  if (!Array.isArray(list) || !list.length || list.length > maxGroundLayers) throw Error("An area has 1 to " + maxGroundLayers + " materials.");
  const n = (v: unknown, lo: number, hi: number): number => (Number.isSafeInteger(v) && !Object.is(v, -0) && (v as number) >= lo && (v as number) <= hi ? (v as number) : no());
  const pair = (v: unknown, lo: number, hi: number): [number, number] => {
    if (!Array.isArray(v) || v.length !== 2 || !(v[0] < v[1])) return no();
    return [n(v[0], lo, hi), n(v[1], lo, hi)];
  };
  return list.map((l) => {
    if (!l || typeof l !== "object" || Array.isArray(l) || typeof l.material !== "string" || !groundMaterialOf(l.material) || (l.off !== undefined && l.off !== true) ||
      Object.keys(l).some((k) => !["material", "color", "slope", "slopeFade", "height", "heightFade", "breakup", "coverage", "worn", "depth", "off"].includes(k))) return no();
    return {
      material: l.material,
      ...(l.color !== undefined ? { color: n(l.color, 0, 0xffffff) } : {}),
      ...(l.slope !== undefined ? { slope: pair(l.slope, 0, 90) } : {}),
      ...(l.slopeFade !== undefined ? { slopeFade: n(l.slopeFade, 1, 45) } : {}),
      ...(l.height !== undefined ? { height: pair(l.height, ...heightLimits) } : {}),
      ...(l.heightFade !== undefined ? { heightFade: n(l.heightFade, 50, 50000) } : {}),
      ...(l.breakup !== undefined ? { breakup: n(l.breakup, 0, 100) } : {}),
      ...(l.coverage !== undefined ? { coverage: n(l.coverage, 0, 100) } : {}),
      ...(l.worn !== undefined ? { worn: n(l.worn, 1, 100) } : {}),
      ...(l.depth !== undefined ? { depth: n(l.depth, 0, 200) } : {}),
      ...(l.off ? { off: true as const } : {}),
    };
  });
}
