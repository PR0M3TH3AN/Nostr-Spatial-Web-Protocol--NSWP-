import { paint, type Paint } from "../catalog.js";

/** Optional, canonical extension. Older recipes without a layout keep their original hash. All lengths in mm. */
export type Brush = "room" | "wall" | "floor";
export type Finish = "gray" | "orange";
export const faces = ["+Z", "-X", "-Z", "+X"] as const;
export type Face = (typeof faces)[number];
export interface Block {
  door?: Face;
  tint?: number;
  type: Brush;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  thickness: number;
  finish: Finish;
}
export interface Lamp {
  x: number;
  y: number;
  z: number;
  power: number;
  range: number;
  color: number;
}
export interface Studio {
  paint?: Paint;
  blocks: Block[];
  lights: Lamp[];
  sky: number;
  fill: number;
  sun: number;
  azimuth: number;
  elevation: number;
  surface: Finish | "natural";
}
export const MAX_BLOCKS = 128,
  MAX_LIGHTS = 4;
export const studio = (): Studio => ({
  blocks: [],
  lights: [],
  sky: 0x637184,
  fill: 115,
  sun: 195,
  azimuth: 45,
  elevation: 50,
  surface: "gray",
});

function n(x: number, min: number, max: number) {
  if (!Number.isSafeInteger(x) || x < min || x > max) throw Error("Layout parameter outside the editor limits.");
  return x || 0;
}
function finish(f: Finish) {
  if (f !== "gray" && f !== "orange") throw Error("Unknown material.");
  return f;
}
function point(o: Block | Lamp) {
  return { x: n(o.x, -32000, 32000), y: n(o.y, -8000, 24000), z: n(o.z, -32000, 32000) };
}
export function layout(input: unknown): Studio {
  const s = input as Studio;
  if (!s || !Array.isArray(s.blocks) || s.blocks.length > MAX_BLOCKS || !Array.isArray(s.lights) || s.lights.length > MAX_LIGHTS)
    throw Error("Layout exceeds the editor limits.");
  const lights = s.lights.map((l) => ({
    ...point(l),
    color: n(l.color, 0, 0xffffff),
    power: n(l.power, 0, 300),
    range: n(l.range, 500, 24000),
  }));
  const blocks = s.blocks.map((b) => {
    const type = b.type;
    if (type !== "room" && type !== "wall" && type !== "floor") throw Error("Unknown brush.");
    const p = point(b),
      w = n(b.w, 100, 64000),
      d = n(b.d, 100, 64000),
      h = n(b.h, 100, 12000),
      thickness = n(b.thickness, 100, 500);
    if (p.x + w > 32000 || p.z + d > 32000 || p.y + h > 24000 || (type === "room" && (w < 3000 || d < 3000 || h < 2500)))
      throw Error("Keep the brush inside the map. Rooms need at least 3 × 3 m.");
    if (b.door !== undefined && (type !== "room" || !faces.includes(b.door))) throw Error("Unsupported doorway.");
    return { ...p, type, w, d, h, thickness, finish: finish(b.finish),
      ...(b.tint !== undefined ? { tint: n(b.tint, 0, 0xffffff) } : {}),
      ...(b.door && b.door !== "+Z" ? { door: b.door } : {}) };
  });
  return {
    blocks,
    lights,
    ...(s.paint !== undefined ? { paint: paint(s.paint) } : {}),
    sky: n(s.sky, 0, 0xffffff),
    fill: n(s.fill, 0, 400),
    sun: n(s.sun, 0, 600),
    azimuth: n(s.azimuth, 0, 359),
    elevation: n(s.elevation, 0, 90),
    surface: s.surface === "natural" ? "natural" : finish(s.surface),
  };
}

/** A room is a single editable brush with a floor, three walls and a split fourth wall with a 1.5 × 2.2 m opening. */
export function pieces(b: Block) {
  if (b.type !== "room") return [b];
  const { x, y, z, h, thickness: t } = b;
  const across = b.door === "+X" || b.door === "-X";
  const w = across ? b.d : b.w, d = across ? b.w : b.d;
  const side = (w - 1500) / 2;
  return [
    [x, y - t, z, w, t, d],
    [x, y, z, w, h, t],
    [x, y, z + t, t, h, d - 2 * t],
    [x + w - t, y, z + t, t, h, d - 2 * t],
    [x, y, z + d - t, side, h, t],
    [x + w - side, y, z + d - t, side, h, t],
    [x + side, y + 2200, z + d - t, 1500, h - 2200, t],
  ].map(([u, y, v, width, h, depth]) => {
    if (b.door === "-X" || b.door === "-Z") v = z + d - (v - z) - depth;
    return across
      ? { ...b, x: x + (v - z), y, z: z + (u - x), w: depth, h, d: width }
      : { ...b, x: u, y, z: v, w: width, h, d: depth };
  });
}

/** Only infer from an unambiguous, level approach. Never rewrite a neighbour.
 * Keep the opening free of head-height obstructions and high thresholds. */
export function approach(room: Block, neighbours: Block[]): Face | undefined {
  if (room.type !== "room" || room.w < 3000 || room.d < 3000) return;
  let result: Face | undefined;
  for (const side of faces) {
    const across = side === "+X" || side === "-X";
    const positive = side === "+X" || side === "+Z";
    const edge = across ? room.x + (positive ? room.w : 0) : room.z + (positive ? room.d : 0);
    const center = across ? room.z + room.d / 2 : room.x + room.w / 2;
    let path = false;
    for (const p of neighbours) {
      if (p === room || p.y + p.h <= room.y - 500 || p.y >= room.y + 2200) continue;
      const start = across ? p.x : p.z, end = start + (across ? p.w : p.d);
      const near = positive ? start - edge : edge - end;
      const far = positive ? end - edge : edge - start;
      const lo = across ? p.z : p.x, hi = lo + (across ? p.d : p.w);
      if (lo >= center + 750 || hi <= center - 750 || near > 500 || far <= -room.thickness) continue;
      if (p.type !== "floor" || p.y + p.h > room.y + 500 ||
          (near < 230 && p.y + p.h > room.y + 200)) {
        path = false;
        break;
      }
      if (Math.abs(near) <= 250 && far >= 750 && lo <= center - 500 && hi >= center + 500) path = true;
    }
    if (path) {
      if (result) return;
      result = side;
    }
  }
  return result;
}

export function footprint(type: Brush, start: number[], end: number[], snap: number, height: number, thickness: number, finish: Finish): Block {
  const round = (v: number) => Math.round((v * 1000) / snap) * snap || 0;
  const x = round(start[0]),
    z = round(start[2]),
    x1 = round(end[0]),
    z1 = round(end[2]);
  const w = Math.abs(x1 - x),
    d = Math.abs(z1 - z),
    y = Math.round((start[1] * 1000) / 50) * 50 || 0;
  const b = { type, x: Math.min(x, x1), z: Math.min(z, z1), y, w, d, h: height, thickness, finish };
  if (type === "wall") {
    if (w >= d) {
      b.z = z - thickness / 2;
      b.d = thickness;
    } else {
      b.x = x - thickness / 2;
      b.w = thickness;
    }
  }
  if (type === "floor") b.h = thickness;
  if (type === "room") b.y += 50; // A small threshold above the support prevents coplanar flicker.
  return b;
}
