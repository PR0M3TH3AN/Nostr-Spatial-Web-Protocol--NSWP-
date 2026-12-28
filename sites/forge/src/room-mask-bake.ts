// Which fixed lamps reach each small cell of air in a few rooms, worked out once.
//
// The live path (room-light.ts) keeps a cube of depths for each of four lamps and compares every pixel with it. Here a
// room's lamps and its furniture stand still, so the answer is a picture: one RGBA texel per cell, one lamp in each
// channel. Colour, brightness and switching stay with the lamps, and whatever moves is left out (room-mask.ts tests it
// in the shader). Cells of air rather than walls, because walls, trim, sculpted furniture and people then share one
// read, and nothing needs texture coordinates of its own.
import type { Box } from "./probe-grid.js";
import { backedCasing } from "./room-window.js";
import { roomBoxes } from "./room-bounce.js";
import { bakeShares, between, boxTracer, lampHousing, shapeTracer, type ShareKeep, type ShareShapes, type Shares } from "./room-share-bake.js";
import { roomStride, type RoomLamp, type RoomXYZ } from "./room-depth.js";

/** One room, or as much of it as stands along the axes: `min` in metres, `cells` along x, y and z. `rim`: how many of them at
 * each side along x and z lie past its walls. */
export type MaskRoom = { min: RoomXYZ; cells: [number, number, number]; rim?: number };
export type MaskJob = {
  mask: number;
  pitch: number;
  rooms: MaskRoom[];
  /** The building's boxes, and how many of them are structure (roomBoxes' rows). */
  boxes: Float32Array;
  structureCount: number;
  /** Furniture at rest, as the live shadows see it: one box each. */
  still: Float32Array;
  /** Every lamp of the world, by its number there, with its range in metres. */
  lamps: RoomLamp[];
  /** Only to choose four of more. A lamp that is off is baked too, so that switching it on costs nothing. */
  powers: number[];
  /** The furniture's real shapes, in place of `still` as what casts. The first room's own surfaces are then baked too (room-share-bake.ts). */
  shapes?: ShareShapes;
};
/** `lamps`: the lamp in each channel, four to a bank, and the banks one behind the other from `z`. `over`: lamps that
 * reach the room and found no channel; they stay live. */
export type MaskPage = { z: number; lamps: number[]; over: number[] };
export type MaskReply = { mask: number; size: [number, number, number]; data: Uint8Array; pages: MaskPage[]; rays: number; ms: number; shares?: Shares; keep?: ShareKeep };

/** Two banks: a corridor sees the lamps of every room with an open door. A pixel reads the second only for a lamp in it. */
export const maskChannels = 8;

function solids(room: MaskRoom, pitch: number, boxes: readonly Box[]) {
  const [w, h, d] = room.cells, [x0, y0, z0] = room.min, out = new Uint8Array(w * h * d);
  for (const b of boxes) {
    const rx = Math.abs(b.c) * b.w + Math.abs(b.s) * b.d, rz = Math.abs(b.s) * b.w + Math.abs(b.c) * b.d;
    const from = (at: number, r: number, min: number) => Math.max(0, Math.ceil((at - r - min) / pitch - .5));
    const to = (at: number, r: number, min: number, n: number) => Math.min(n - 1, Math.floor((at + r - min) / pitch - .5));
    const i0 = from(b.x, rx, x0), i1 = to(b.x, rx, x0, w), j0 = from(b.y, b.h, y0), j1 = to(b.y, b.h, y0, h);
    const k0 = from(b.z, rz, z0), k1 = to(b.z, rz, z0, d);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + .5) * pitch - b.x, z = z0 + (k + .5) * pitch - b.z;
      if (Math.abs(b.c * x - b.s * z) > b.w || Math.abs(b.s * x + b.c * z) > b.d) continue;
      for (let j = j0; j <= j1; j++) out[i + w * (j + h * k)] = 1;
    }
  }
  return out;
}

/**
 * Furniture shades as the box around it, as in the live maps, so a blanket that lies a little inside its bed's box is in the
 * bed's own shadow. Where a surface crosses from lit to dark cells, their raster would show on it as streaks. Cells just
 * outside a box therefore fade towards it, over half a cell. A whole one hides more, and darkens the furniture's own faces.
 */
function rims(room: MaskRoom, pitch: number, still: readonly Box[]) {
  const [w, h, d] = room.cells, [x0, y0, z0] = room.min, out = new Map<number, number>();
  for (const b of still) {
    const rx = Math.abs(b.c) * b.w + Math.abs(b.s) * b.d + pitch, rz = Math.abs(b.s) * b.w + Math.abs(b.c) * b.d + pitch, ry = b.h + pitch;
    for (let k = Math.max(0, Math.floor((b.z - rz - z0) / pitch)); k < Math.min(d, (b.z + rz - z0) / pitch); k++)
      for (let j = Math.max(0, Math.floor((b.y - ry - y0) / pitch)); j < Math.min(h, (b.y + ry - y0) / pitch); j++)
        for (let i = Math.max(0, Math.floor((b.x - rx - x0) / pitch)); i < Math.min(w, (b.x + rx - x0) / pitch); i++) {
          const x = x0 + (i + .5) * pitch - b.x, y = y0 + (j + .5) * pitch - b.y, z = z0 + (k + .5) * pitch - b.z;
          const away = Math.hypot(Math.max(0, Math.abs(b.c * x - b.s * z) - b.w), Math.max(0, Math.abs(y) - b.h), Math.max(0, Math.abs(b.s * x + b.c * z) - b.d));
          if (away >= pitch / 2) continue;
          const at = i + w * (j + h * k);
          out.set(at, Math.min(out.get(at) ?? 1, 2 * away / pitch));
        }
  }
  return out;
}

/** What is baked and what is not is decided by the caller: `still` holds only furniture without a track or a body. */
export function bakeMask(job: MaskJob): MaskReply {
  const began = performance.now(), { pitch, rooms } = job, pages: MaskPage[] = [];
  const W = Math.max(...rooms.map(r => r.cells[0])), H = Math.max(...rooms.map(r => r.cells[1])), banks: Uint8Array[] = [];
  // The same casings that the live lamp faces leave out.
  const omit = backedCasing(job.boxes, job.structureCount);
  const building = roomBoxes(job.boxes).filter((_, i) => !omit.has(i * roomStride));
  const still = roomBoxes(job.still), shapes = job.shapes, casters = shapes ? building : building.concat(still);
  let rays = 0, z = 0;
  for (const room of rooms) {
    const [w, h, d] = room.cells, [x0, y0, z0] = room.min, n = w * h * d, solid = solids(room, pitch, building);
    const edge = shapes ? [] : rims(room, pitch, still);
    let trace = boxTracer([]), shaped: typeof trace | undefined;
    const seen = (l: RoomLamp, x: number, y: number, z: number) => {
      const dx = x - l[0], dy = y - l[1], dz = z - l[2], t = Math.hypot(dx, dy, dz);
      if (t >= l[3]) return 0;
      if (t < .02) return 1;
      rays++;
      if (trace(l[0], l[1], l[2], dx / t, dy / t, dz / t, t)) return 0;
      return shaped && t > lampHousing && shaped(x, y, z, -dx / t, -dy / t, -dz / t, t - lampHousing) ? 0 : 1;
    };
    const found: { lamp: number; reach: number; field: Uint8Array }[] = [];
    job.lamps.forEach((l, lamp) => {
      const away = [0, 1, 2].map(a => Math.max(room.min[a]! - l[a]!, 0, l[a]! - room.min[a]! - room.cells[a]! * pitch));
      if (Math.hypot(...away) >= l[3]) return;
      const here = between(l, room.min, room.min.map((v, a) => v + room.cells[a]! * pitch));
      trace = boxTracer(here.boxes(casters)); shaped = shapes && shapeTracer(here.shapes(shapes.triangles));
      const X = (i: number) => x0 + (i + .5) * pitch, Y = (j: number) => y0 + (j + .5) * pitch, Z = (k: number) => z0 + (k + .5) * pitch;
      // Most lamps with a long range stand behind walls. One cell in 27 settles those.
      let any = false;
      for (let k = 1; k < d && !any; k += 3) for (let j = 1; j < h && !any; j += 3) for (let i = 1; i < w; i += 3)
        if (!solid[i + w * (j + h * k)] && seen(l, X(i), Y(j), Z(k))) { any = true; break; }
      if (!any) return;
      const field = new Uint8Array(n);
      const rim = room.rim ?? 0;
      let reach = 0;
      for (let k = 0, at = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++, at++) {
        if (solid[at] || !seen(l, X(i), Y(j), Z(k))) continue;
        field[at] = 255;
        // A lamp next door also lights the other side of these walls. It takes no channel from one that hangs here.
        if (i < rim || k < rim || i >= w - rim || k >= d - rim) continue;
        const t = Math.hypot(X(i) - l[0], Y(j) - l[1], Z(k) - l[2]);
        reach += Math.max(1, job.powers[lamp]!) * (1 - (t / l[3]) ** 4) ** 2 / Math.max(.1, t * t);
      }
      // Eight finer rays only where a cell and a neighbour disagree: the edge of a shadow.
      const hard = field.slice(), steps = [1, -1, w, -w, w * h, -w * h];
      for (let k = 1; k < d - 1; k++) for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const at = i + w * (j + h * k);
        if (solid[at] || !steps.some(s => !solid[at + s] && hard[at + s] !== hard[at])) continue;
        let sum = 0;
        for (let s = 0; s < 8; s++)
          sum += seen(l, X(i) + (s & 1 ? .25 : -.25) * pitch, Y(j) + (s & 2 ? .25 : -.25) * pitch, Z(k) + (s & 4 ? .25 : -.25) * pitch);
        field[at] = Math.round(sum * 255 / 8);
      }
      for (const [at, by] of edge) field[at] = Math.round(field[at]! * by);
      found.push({ lamp, reach, field });
    });
    found.sort((a, b) => b.reach - a.reach);
    // Only lamps that reach into the room are worth another bank. The rest fill what is left of the last one.
    const inside = Math.min(maskChannels, found.filter(f => f.reach).length), kept = found.slice(0, Math.max(4, Math.ceil(inside / 4) * 4));
    // A surface reads one cell out into its room, and a blend there may still touch cells inside a neighbour. Give
    // those the middle of the open cells around them, twice.
    for (const { field } of kept) {
      const closed = solid.slice();
      for (let pass = 0; pass < 2; pass++) {
        const now = closed.slice();
        for (let k = 0, at = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++, at++) {
          if (!now[at]) continue;
          let sum = 0, count = 0;
          for (let c = Math.max(0, k - 1); c <= Math.min(d - 1, k + 1); c++) for (let b = Math.max(0, j - 1); b <= Math.min(h - 1, j + 1); b++)
            for (let a = Math.max(0, i - 1); a <= Math.min(w - 1, i + 1); a++) {
              const near = a + w * (b + h * c);
              if (!now[near]) { sum += field[near]!; count++; }
            }
          if (count) { field[at] = Math.round(sum / count); closed[at] = 0; }
        }
      }
    }
    const first = z;
    for (let b = 0; b < Math.max(1, Math.ceil(kept.length / 4)); b++, z += d) {
      const bank = new Uint8Array(W * H * d * 4);
      kept.slice(4 * b, 4 * b + 4).forEach(({ field }, channel) => {
        for (let k = 0, at = 0; k < d; k++) for (let j = 0; j < h; j++) {
          let to = 4 * (W * (j + H * k)) + channel;
          for (let i = 0; i < w; i++, at++, to += 4) bank[to] = field[at]!;
        }
      });
      banks.push(bank);
    }
    pages.push({ z: first, lamps: kept.map(f => f.lamp), over: found.slice(kept.length).map(f => f.lamp) });
  }
  const data = new Uint8Array(W * H * z * 4);
  banks.reduce((at, b) => { data.set(b, at); return at + b.length; }, 0);
  // Four lamps to a sample. A room with more keeps to its cells of air.
  const first = rooms[0], lamps = pages[0]?.lamps ?? [];
  const shares = shapes && first && lamps.length && lamps.length <= 4 ? bakeShares(first.min, first.min.map((v, k) => v + first.cells[k]! * pitch) as RoomXYZ,
    lamps.map(l => job.lamps[l]!), job.boxes, shapes, building, [W, H]) : undefined;
  return { mask: job.mask, size: [W, H, z], data, pages, rays, shares: shares && { ...shares, keep: undefined } as Shares, keep: shares?.keep, ms: Math.round(performance.now() - began) };
}
