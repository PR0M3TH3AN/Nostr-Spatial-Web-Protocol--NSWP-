// What a model fits, and how a placed copy is fastened to a building (world format 23). Only the saved form and its checks:
// where a fastened copy stands is worked out in attach.ts. Imports nothing, so models and layouts can both read it.

export const kinds = ["wall", "floor", "ceiling", "corner", "edge", "opening"] as const;
export type Kind = (typeof kinds)[number];

/**
 * On a model: what it fits, the point of it that touches, in its own millimetres, and which way it faces, in whole degrees
 * (0 is +Z, 90 is +X). The front turns away from a wall, into the room over a floor, and out of an opening.
 */
export type Fit = { on: Kind; x: number; y: number; z: number; front: number };

/**
 * On a placed copy: what it is fastened to. What sort of place it is, the model says (`Fit.on`).
 * Sides are counted around the outline from 0, starting with the wall at −Z of a room that was not traced. A corner has the
 * number of the side that starts there. A wall drawn alone has one side, 0.
 */
export type Fix = {
  /** The building piece's lasting number (`Block.id`). */
  to: number;
  side: number;
  /** Millimetres along that side from the corner where it starts, or from the one where it ends. None for a row. */
  along?: number;
  end?: true;
  /** The touching point above the piece's floor. Walls and corners. */
  up?: number;
  /** In from that side. Floors and ceilings. */
  off?: number;
  /** The outer face of a room, or the other face of a wall drawn alone. */
  out?: true;
  /** The upper edge of a wall, not the lower one. */
  top?: true;
  /** Which opening of that wall, counted along it. */
  cut?: number;
  /** Turned further by whole degrees. */
  turn?: number;
  /** A row along the side: at least this far apart, or this many. */
  gap?: number;
  count?: number;
};

const bad = (words = "Invalid fastening."): never => { throw Error(words); };
function whole(v: unknown, min: number, max: number) {
  if (!Number.isSafeInteger(v) || (v as number) < min || (v as number) > max) bad();
  return (v as number) || 0;
}
function only(v: unknown, keys: readonly string[]) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some((k) => !keys.includes(k))) bad();
}

export function readFit(v: Fit): Fit {
  only(v, ["on", "x", "y", "z", "front"]);
  if (!kinds.includes(v.on)) bad("Unknown fit.");
  return { on: v.on, x: whole(v.x, -2000, 2000), y: whole(v.y, -2000, 2000), z: whole(v.z, -2000, 2000), front: whole(v.front, 0, 359) };
}

/** The largest lasting number of a building piece. */
export const maxId = 1_000_000;
export const canRow = (on: Kind) => on !== "corner" && on !== "opening";
const extra: Record<Kind, readonly string[]> = {
  wall: ["up", "out"], floor: ["off"], ceiling: ["off"], corner: ["up", "out"], edge: ["out", "top"], opening: ["cut", "out"],
};

export function readFix(v: Fix, fit?: Fit): Fix {
  if (!fit) return bad("This model doesn't fit a building. Say in Studio what it fits.");
  const row = v?.gap !== undefined || v?.count !== undefined, on = fit.on;
  only(v, ["to", "side", "turn", ...extra[on], ...(canRow(on) ? ["gap", "count", ...(row ? [] : ["along", "end"])] : [])]);
  if (v.gap !== undefined && v.count !== undefined) bad();
  for (const flag of [v.end, v.out, v.top]) if (flag !== undefined && flag !== true) bad();
  const put = (key: "up" | "off" | "cut" | "turn", min: number, max: number) => {
    const n = v[key] === undefined ? 0 : whole(v[key], min, max);
    return n ? { [key]: n } : {};
  };
  return {
    to: whole(v.to, 1, maxId), side: whole(v.side, 0, 23),
    ...(canRow(on) && !row ? { along: whole(v.along, 0, 200_000), ...(v.end ? { end: true as const } : {}) } : {}),
    ...put("up", -2000, 14_000), ...put("off", 0, 91_000), ...put("cut", 0, 63), ...put("turn", 0, 359),
    ...(v.out ? { out: true as const } : {}), ...(v.top ? { top: true as const } : {}),
    ...(v.gap === undefined ? {} : { gap: whole(v.gap, 50, 20_000) }),
    ...(v.count === undefined ? {} : { count: whole(v.count, 1, 64) }),
  };
}
