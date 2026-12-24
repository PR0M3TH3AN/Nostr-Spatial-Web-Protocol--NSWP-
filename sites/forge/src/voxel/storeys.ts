import { architecture, overlapsPlan, validateClearance, type Part } from "./architecture.js";
import { addStair, cellarLid, placeStair, underside, type Flight } from "./stairs.js";
import type { Block, Studio } from "./studio.js";

// "Room above" and "Room below" of a chosen room: a storey more, just as large, with a stair where one fits.

/** What another storey has to lie clear of: anything that takes room in the same height over the same ground. */
function free(s: Studio, room: Block, neighbour: number) {
  const space = { x: room.x + 1, z: room.z + 1, w: room.w - 2, d: room.d - 2, y: room.y - underside(room) + 1, h: underside(room) + room.h + (room.lid ?? 0) - 2 };
  s.blocks.forEach((b, i) => {
    if (i === neighbour) return;
    // A traced piece counts with its whole outline.
    const parts: Part[] = b.sketch ? [{ x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, d: b.d }] : architecture(b);
    if (parts.some((p) => !p.detail && overlapsPlan(p, b.frame, space, room.frame)))
      throw Error("Something stands there already. Move it, or choose another room.");
  });
}
export type Storey = { next: Studio; index: number; words: string };

function add(s: Studio, room: Block, from: number, to: number, index: number): Storey {
  const next: Studio = { ...s, blocks: [...s.blocks, room] };
  const fine = (v: Flight) => validateClearance(addStair(next, from, to, v), s);
  try {
    return { next: addStair(next, from, to, placeStair(next.blocks, from, to, fine)), index, words: "Room and stairs added" };
  } catch (e) {
    return { next, index, words: "Room added without stairs. " + (e as Error).message };
  }
}
function source(s: Studio, index: number) {
  const b = s.blocks[index];
  if (b?.type !== "room" || b.sketch) throw Error("Choose a rectangular room first.");
  return b;
}
/** What a storey does not take over from the room it was made from. */
function plain(b: Block): Block {
  const { id, door, steps, base, blend, openings, gone, loft, lid, dug, roof, roofStyle, roofPitch, ...rest } = b;
  return { ...rest, closed: true };
}

export function roomAbove(s: Studio, index: number): Storey {
  const b = source(s, index);
  if (b.loft) throw Error("Remove this room's own upper floor first.");
  const roof = b.roof ? { roof: b.roof, ...(b.roofStyle ? { roofStyle: b.roofStyle } : {}), ...(b.roofPitch !== undefined ? { roofPitch: b.roofPitch } : {}) } : {};
  const room: Block = { ...plain(b), ...roof, y: b.y + b.h + (b.lid ?? 0) + b.thickness };
  const lower = { ...b };
  delete lower.roof; delete lower.roofStyle; delete lower.roofPitch;
  free(s, room, index);
  const blocks = s.blocks.slice();
  blocks[index] = lower;
  return add({ ...s, blocks }, room, index, s.blocks.length, s.blocks.length);
}
export function roomBelow(s: Studio, index: number): Storey {
  const b = source(s, index), h = Math.max(2500, Math.min(3000, b.h));
  const { windows, trim, ...rest } = plain(b);
  const room: Block = { ...rest, h, y: b.y - underside(b) - cellarLid - h, dug: true, lid: cellarLid };
  free(s, room, index);
  return add(s, room, s.blocks.length, index, s.blocks.length);
}

/** Raises or lowers a whole building: the storeys that stairs join move together. A foundation and outer steps keep their foot. */
export function raise(s: Studio, group: Iterable<number>, by: number) {
  for (const i of group) {
    const b = { ...s.blocks[i], y: s.blocks[i].y + by };
    if (b.base && (b.base += by) <= b.thickness) delete b.base;
    if (b.steps && (b.steps += by) < 100) delete b.steps;
    s.blocks[i] = b;
  }
}
