// The finished light of a place as it is kept and sent: three pictures, how to find one's way in them, and what they were
// made of. place-bake.ts works the light out, this puts it in order, and place-light.ts draws with it.
import { roomStride, type RoomXYZ } from "./room-depth.js";
import type { PlaceJob, PlaceLamp, RoomLight } from "./place-bake.js";
import type { Studio } from "./voxel/studio.js";

/** `turned`: it lies on its side in the picture, so that no shelf is as tall as a corridor is long. `w`, `h`, `u0`, `v0` are as it lies. */
export type PlaceSpot = { room: number; dir: number; turned: boolean; offsets: number[]; w: number; h: number; u0: number; v0: number; x: number; y: number; layer: number };
export type PlacePiece = { origin: RoomXYZ; min: RoomXYZ; size: RoomXYZ; at: RoomXYZ };
export type PlaceBook = {
  version: 1; mood: string; key: string; /** Of which drawing it was made (`placeSource`), so that a page can tell before it builds. */ from?: string;
  rooms: { min: RoomXYZ; max: RoomXYZ; pitch: number; main: number; /** Where its main lamp is, or the middle of its ceiling. */ lamp: RoomXYZ; air: RoomXYZ; airAt: RoomXYZ; /** The open air around a building, with the lamps' light alone. After all rooms. */ around?: true }[];
  sheets: PlaceSpot[]; pieces: PlacePiece[];
  /** Width, height and depth of the walls' picture, the furniture's and the air's. */
  walls: RoomXYZ; furniture: RoomXYZ; air: RoomXYZ;
};
export type PlaceFile = { book: PlaceBook; walls: Uint8Array; furniture: Uint8Array; air: Uint8Array };
export const placeVersion = 1, wallSide = 1024;

/** Tells one place from another: whatever stands still, and every lamp as it is built. A changed place never gets another's light. */
export function placeKey(job: Pick<PlaceJob, "boxes" | "structureCount" | "colors" | "shapes" | "lamps">) {
  let a = 5381, b = 52711;
  const add = (v: number) => { a = Math.imul(a, 33) ^ v; b = Math.imul(b, 37) ^ v; }, mm = (v: number) => add(Math.round(v * 500));
  // The order in which things were set up says nothing. Sums of each row's own number don't depend on it.
  const rows = (data: ArrayLike<number>, stride: number, more?: ArrayLike<number>) => {
    let sum = 0, mix = 0;
    for (let i = 0; i < data.length; i += stride) {
      let h = 17;
      for (let k = 0; k < stride; k++) h = Math.imul(h, 31) + Math.round(data[i + k]! * 200) | 0;
      if (more) h = Math.imul(h, 31) + more[i / stride]! | 0;
      sum = sum + h | 0; mix = mix + Math.imul(h, h ^ 0x9e3779b9) | 0;
    }
    add(data.length); add(sum); add(mix);
  };
  rows(job.boxes, roomStride, job.colors.subarray(0, job.structureCount));
  rows(job.shapes.triangles, 9);
  for (const l of job.lamps) { l.at.forEach(mm); mm(l.range); l.rgb.forEach(mm); l.half?.forEach(mm); }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

/** The same for a drawing: all in it that finished light is made of. What a page dresses a room with beside that is for the build's own check to watch. */
export function placeSource(s: Studio) {
  const { blocks, lights, atmosphere, climate, sky, fill, sun, azimuth, elevation, surface, paint } = s, plain = (v: unknown): string =>
    Array.isArray(v) ? "[" + v.map(plain).join() + "]" : v && typeof v === "object" ? "{" + Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => k + ":" + plain(x)).join() + "}" : JSON.stringify(v) ?? "";
  const text = plain([blocks, lights, atmosphere, climate, sky, fill, sun, azimuth, elevation, surface, paint, s.models?.map(m => [m.hash, m.poses]), s.effects?.filter(e => e.kind === "Gate" || e.kind === "Lamp")]);
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 37) ^ c; }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

/** Shelves, tallest first. */
export function shelve(items: readonly { w: number; h: number }[], side: number) {
  const at: { x: number; y: number; layer: number }[] = [], layers: { y: number; shelves: { x: number; y: number; h: number }[] }[] = [];
  for (const i of items.map((_, i) => i).sort((p, q) => items[q]!.h - items[p]!.h || items[q]!.w - items[p]!.w)) {
    const { w, h } = items[i]!;
    if (w > side || h > side) throw Error("A wall is too large for the picture.");
    for (let layer = 0; ; layer++) {
      const page = (layers[layer] ??= { y: 0, shelves: [] });
      let shelf = page.shelves.find(s => s.h >= h && s.x + w <= side);
      if (!shelf) { if (page.y + h > side) continue; page.shelves.push(shelf = { x: 0, y: page.y, h }); page.y += h; }
      at[i] = { x: shelf.x, y: shelf.y, layer }; shelf.x += w;
      break;
    }
  }
  return { at, layers: layers.length, top: layers.length === 1 ? layers[0]!.y : side };
}

/** Pieces beside each other in a box, first in rows, then in levels. Of some shapes of box, the one with the least air in it. */
export function pile(items: readonly RoomXYZ[]) {
  const wide = Math.max(1, ...items.map(s => s[0])), high = Math.max(1, ...items.map(s => s[1])), order = items.map((_, i) => i).sort((p, q) => items[q]![2] - items[p]![2] || items[q]![1] - items[p]![1]);
  let best: { at: RoomXYZ[]; size: RoomXYZ } | undefined;
  for (const W of [wide, 1.3 * wide, 1.7 * wide, 2.2 * wide, 3 * wide]) for (const H of [high, 1.3 * high, 1.7 * high, 2.2 * high, 3 * high]) {
    const at: RoomXYZ[] = [], levels: { z: number; d: number; rows: { x: number; y: number; h: number }[]; y: number }[] = [];
    let z = 0;
    for (const i of order) {
      const [w, h, d] = items[i]!;
      let spot: RoomXYZ | undefined;
      for (const l of levels) {
        if (l.d < d) continue;
        const row = l.rows.find(r => r.h >= h && r.x + w <= W) ?? (l.y + h <= H ? (l.rows.push({ x: 0, y: l.y, h }), l.y += h, l.rows[l.rows.length - 1]!) : undefined);
        if (row) { spot = [row.x, row.y, l.z]; row.x += w; break; }
      }
      if (!spot) { levels.push({ z, d, rows: [{ x: w, y: 0, h }], y: h }); spot = [0, 0, z]; z += d; }
      at[i] = spot;
    }
    const size = [Math.ceil(Math.max(1, ...at.map((a, i) => a[0] + items[i]![0]))), Math.ceil(Math.max(1, ...at.map((a, i) => a[1] + items[i]![1]))), Math.max(1, z)] as RoomXYZ;
    if (z <= 2048 && (!best || size[0] * size[1] * size[2] < best.size[0] * best.size[1] * best.size[2])) best = { at, size };
  }
  if (!best) throw Error("Too much furniture for one picture.");
  return best;
}

export function placeFile(job: PlaceJob, rooms: readonly RoomLight[], mood: number): PlaceFile {
  const sheets = rooms.flatMap((r, room) => r.sheets.map(s => {
    if (s.h <= s.w) return { ...s, room, turned: false, light: s.light[mood]! };
    const from = s.light[mood]!, light = new Uint8Array(from.length);
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) for (let c = 0; c < 4; c++) light[4 * (i * s.h + j) + c] = from[4 * (j * s.w + i) + c]!;
    return { ...s, room, turned: true, light, w: s.h, h: s.w, u0: s.v0, v0: s.u0 };
  })), shelves = shelve(sheets, wallSide);
  const walls: RoomXYZ = [wallSide, shelves.top, Math.max(1, shelves.layers)], paint = new Uint8Array(4 * walls[0] * walls[1] * walls[2]);
  sheets.forEach((s, i) => { const { x, y, layer } = shelves.at[i]!; for (let j = 0; j < s.h; j++) paint.set(s.light.subarray(4 * j * s.w, 4 * (j + 1) * s.w), 4 * (x + walls[0] * (y + j + walls[1] * layer))); });
  const seen = new Set<string>(), bodies = rooms.flatMap(r => r.bodies).filter(b => { const k = b.origin.map(v => Math.round(v * 250)).join(); return !seen.has(k) && !!seen.add(k); });
  const heap = pile(bodies.map(b => b.size)), [W, H] = heap.size, furniture = new Uint8Array(4 * W * H * heap.size[2]);
  bodies.forEach((b, i) => { const [w, h, d] = b.size, [x, y, z] = heap.at[i]!; for (let c = 0; c < d; c++) for (let q = 0; q < h; q++) furniture.set(b.light[mood]!.subarray(4 * w * (q + h * c), 4 * w * (q + 1 + h * c)), 4 * (x + W * (y + q + H * (z + c)))); });
  const sky = pile(rooms.map(r => [r.air.size[0], r.air.size[1], 6 * r.air.size[2]])), [aw, ah] = sky.size, air = new Uint8Array(4 * aw * ah * sky.size[2]);
  rooms.forEach(({ air: { size: [w, h, d], light } }, i) => { const [x, y, z] = sky.at[i]!; for (let c = 0; c < 6 * d; c++) for (let q = 0; q < h; q++) air.set(light[mood]!.subarray(4 * w * (q + h * c), 4 * w * (q + 1 + h * c)), 4 * (x + aw * (y + q + ah * (z + c)))); });
  return { walls: paint, furniture, air, book: { version: placeVersion, mood: job.moods[mood]!, key: placeKey(job), ...(job.from ? { from: job.from } : {}), walls, furniture: heap.size, air: sky.size,
    rooms: job.rooms.map(({ step: _, ...r }, i) => ({ ...r, lamp: r.main >= 0 ? job.lamps[r.main]!.at : [(r.min[0] + r.max[0]) / 2, r.max[1] - .1, (r.min[2] + r.max[2]) / 2] as RoomXYZ, air: rooms[i]!.air.size, airAt: sky.at[i]! })),
    sheets: sheets.map(({ room, dir, turned, offsets, w, h, u0, v0 }, i) => ({ room, dir, turned, offsets: offsets.map(o => Math.round(o * 1e4) / 1e4), w, h, u0, v0, ...shelves.at[i]! })),
    pieces: bodies.map((b, i) => ({ origin: b.origin, min: b.min, size: b.size, at: heap.at[i]! })) } };
}

// Next to each other samples differ by little, so what is kept is how far each is from what its neighbours suggest, a colour
// at a time. That is a third of the size once squeezed.
function apart(data: Uint8Array, w: number) {
  const n = data.length / 4, out = new Uint8Array(data.length);
  for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) out[c * n + i] = data[4 * i + c]! - guess(data, i, c, w);
  return out;
}
function together(kept: Uint8Array, w: number) {
  const n = kept.length / 4, data = new Uint8Array(kept.length);
  for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) data[4 * i + c] = kept[c * n + i]! + guess(data, i, c, w);
  return data;
}
/** Paeth's, as in PNG. */
function guess(d: Uint8Array, i: number, c: number, w: number) {
  const a = i % w ? d[4 * (i - 1) + c]! : 0, b = i >= w ? d[4 * (i - w) + c]! : 0, e = i % w && i >= w ? d[4 * (i - w - 1) + c]! : 0;
  const p = Math.abs(b - e), q = Math.abs(a - e), r = Math.abs(a + b - 2 * e);
  return p <= q && p <= r ? a : q <= r ? b : e;
}

export function writePlace({ book, walls, furniture, air }: PlaceFile) {
  const head = new TextEncoder().encode(JSON.stringify(book)), out = new Uint8Array(4 + head.length + walls.length + furniture.length + air.length);
  new DataView(out.buffer).setUint32(0, head.length, true);
  let at = 4;
  for (const part of [head, apart(walls, book.walls[0]), apart(furniture, book.furniture[0]), apart(air, book.air[0])]) { out.set(part, at); at += part.length; }
  return out;
}
export function readPlace(data: Uint8Array): PlaceFile {
  const long = new DataView(data.buffer, data.byteOffset).getUint32(0, true), book = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + long))) as PlaceBook;
  if (book.version !== placeVersion) throw Error("This light was made for another version.");
  let at = 4 + long;
  const [walls, furniture, air] = [book.walls, book.furniture, book.air].map(size => { const n = 4 * size[0] * size[1] * size[2], part = data.subarray(at, at += n); if (part.length !== n) throw Error("The light's file is cut short."); return together(part, size[0]); });
  return { book, walls: walls!, furniture: furniture!, air: air! };
}
export type { PlaceLamp };
