// The finished light of a place. It is kept and sent room by room, each with a key of what its own light was made of and squeezed by
// itself, so that one room can be changed, left out or sent alone. For drawing, `gather` puts the rooms into three pictures and a book
// that says where in them everything lies. place-bake.ts works the light out, and place-light.ts draws with it.
import { roomStride, type RoomXYZ } from "./room-depth.js";
import type { PlaceJob, PlaceLamp, RoomLight } from "./place-bake.js";
import type { Studio } from "./voxel/studio.js";

/** `turned`: it lies on its side in the picture, so that no shelf is as tall as a corridor is long. `w`, `h`, `u0`, `v0` are as it lies. */
export type PlaceSpot = { room: number; dir: number; turned: boolean; offsets: number[]; w: number; h: number; u0: number; v0: number; x: number; y: number; layer: number };
export type PlacePiece = { origin: RoomXYZ; min: RoomXYZ; size: RoomXYZ; /** A small thing's (place-bake.ts). */ deep?: number; at: RoomXYZ };
export type PlaceBook = {
  mood: string; key: string; /** Of which drawing it was made (`placeSource`), so that a page can tell before it builds. */ from?: string;
  rooms: { /** What this room's light was made of (`roomKeys`). */ key: string; min: RoomXYZ; max: RoomXYZ; pitch: number; main: number; /** Where its main lamp is, or the middle of its ceiling. */ lamp: RoomXYZ; air: RoomXYZ; airAt: RoomXYZ; /** The open air around a building, with the lamps' light alone. After all rooms. */ around?: true }[];
  sheets: PlaceSpot[]; pieces: PlacePiece[];
  /** Width, height and depth of the walls' picture, the furniture's and the air's. */
  walls: RoomXYZ; furniture: RoomXYZ; air: RoomXYZ;
};
export type PlaceFile = { book: PlaceBook; walls: Uint8Array; furniture: Uint8Array; air: Uint8Array };
/** A room as it is kept. `light`: the samples of its walls one after another, then of its furniture, then of its air. */
export type PlacePart = Omit<PlaceBook["rooms"][number], "airAt"> & { sheets: Omit<PlaceSpot, "room" | "x" | "y" | "layer">[]; pieces: Omit<PlacePiece, "at">[]; light: Uint8Array };
export type PlaceParts = { mood: string; key: string; from?: string; rooms: PlacePart[] };
export const placeVersion = 2, wallSide = 1024;

/** Tells one place from another: whatever stands still, and every lamp as it is built. A changed place never gets another's light. */
export function placeKey(job: Pick<PlaceJob, "boxes" | "structureCount" | "colors" | "shapes" | "shell" | "lamps">) {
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
  if (job.shell) rows(job.shell.boxes, roomStride, job.shell.colors);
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

/** Shelves, tallest first, on pages of one size: as many and as high as leave the least of the picture empty. */
export function shelve(items: readonly { w: number; h: number }[], side: number) {
  const order = items.map((_, i) => i).sort((p, q) => items[q]!.h - items[p]!.h || items[q]!.w - items[p]!.w), tallest = Math.max(1, ...items.map(s => s.h));
  if (items.some(({ w, h }) => w > side || h > side)) throw Error("A wall is too large for the picture.");
  let best: { at: { x: number; y: number; layer: number }[]; layers: number; top: number } | undefined;
  for (let high = side; high >= Math.max(tallest, side / 2); high -= side / 32) {
    const at: { x: number; y: number; layer: number }[] = [], layers: { y: number; shelves: { x: number; y: number; h: number }[] }[] = [];
    for (const i of order) {
      const { w, h } = items[i]!;
      for (let layer = 0; ; layer++) {
        const page = (layers[layer] ??= { y: 0, shelves: [] });
        let shelf = page.shelves.find(s => s.h >= h && s.x + w <= side);
        if (!shelf) { if (page.y + h > high) continue; page.shelves.push(shelf = { x: 0, y: page.y, h }); page.y += h; }
        at[i] = { x: shelf.x, y: shelf.y, layer }; shelf.x += w;
        break;
      }
    }
    const top = Math.max(1, ...layers.map(l => l.y));
    if (!best || layers.length * top < best.layers * best.top) best = { at, layers: layers.length, top };
  }
  return best!;
}

/** Pieces beside and behind each other in a box. Of some shapes of box, the one with the least air in it. */
export function pile(items: readonly RoomXYZ[]) {
  const most = (k: number) => Math.max(1, ...items.map(s => s[k]!)), wide = most(0), high = most(1), order = items.map((_, i) => i).sort((p, q) => items[q]![2] - items[p]![2] || items[q]![0] * items[q]![1] - items[p]![0] * items[p]![1]);
  let best: { at: RoomXYZ[]; size: RoomXYZ } | undefined, least = Infinity;
  for (const across of [1, 1.3, 1.7, 2.2, 3]) for (const up of [1, 1.3, 1.7, 2.2, 3]) {
    const W = Math.min(2048, Math.ceil(across * wide)), H = Math.min(2048, Math.ceil(up * high)), at: RoomXYZ[] = [], put: number[] = [], spots: RoomXYZ[] = [[0, 0, 0]];
    let x1 = 1, y1 = 1, z1 = 1;
    for (const i of order) {
      const [w, h, d] = items[i]!;
      let spot: RoomXYZ | undefined;
      // Each goes as far to the front as it can, into the corners that the others leave.
      for (const s of spots) {
        if (s[0] + w > W || s[1] + h > H || spot && (s[2] - spot[2] || s[1] - spot[1] || s[0] - spot[0]) >= 0) continue;
        if (put.every(j => { const a = at[j]!, b = items[j]!; return s[0] >= a[0] + b[0] || a[0] >= s[0] + w || s[1] >= a[1] + b[1] || a[1] >= s[1] + h || s[2] >= a[2] + b[2] || a[2] >= s[2] + d; })) spot = s;
      }
      // Behind all of them there is always room.
      spot ??= [0, 0, z1];
      at[i] = spot; put.push(i);
      spots.push([spot[0] + w, spot[1], spot[2]], [spot[0], spot[1] + h, spot[2]], [spot[0], spot[1], spot[2] + d]);
      x1 = Math.max(x1, spot[0] + w); y1 = Math.max(y1, spot[1] + h); z1 = Math.max(z1, spot[2] + d);
      if (x1 * y1 * z1 >= least) break;
    }
    if (put.length < items.length || z1 > 2048 || x1 * y1 * z1 >= least) continue;
    least = x1 * y1 * z1; best = { at, size: [x1, y1, z1] };
  }
  if (!best) throw Error("Too much furniture for one picture.");
  return best;
}

const cells = (size: readonly number[]) => size.reduce((n, v) => n * v, 1);
/** Each room by itself, from what was worked out for it. */
export function placeParts(job: PlaceJob, rooms: readonly RoomLight[], mood: number, keys: readonly string[]): PlaceParts {
  const seen = new Set<string>();
  return { mood: job.moods[mood]!, key: placeKey(job), ...(job.from ? { from: job.from } : {}), rooms: job.rooms.map(({ step: _, ...r }, i) => {
    const { sheets, bodies, air } = rooms[i]!, own = bodies.filter(b => { const k = b.origin.map(v => Math.round(v * 250)).join(); return !seen.has(k) && !!seen.add(k); });
    const lying = sheets.map(s => {
      const { dir, w, h, u0, v0 } = s, offsets = s.offsets.map(o => Math.round(o * 1e4) / 1e4), from = s.light[mood]!;
      if (h <= w) return { spot: { dir, turned: false, offsets, w, h, u0, v0 }, light: from };
      const light = new Uint8Array(from.length);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 4; c++) light[4 * (i * h + j) + c] = from[4 * (j * w + i) + c]!;
      return { spot: { dir, turned: true, offsets, w: h, h: w, u0: v0, v0: u0 }, light };
    });
    const all = [...lying.map(l => l.light), ...own.map(b => b.light[mood]!), air.light[mood]!], light = new Uint8Array(all.reduce((n, l) => n + l.length, 0));
    let at = 0;
    for (const l of all) { light.set(l, at); at += l.length; }
    return { ...r, key: keys[i]!, lamp: r.main >= 0 ? job.lamps[r.main]!.at : [(r.min[0] + r.max[0]) / 2, r.max[1] - .1, (r.min[2] + r.max[2]) / 2] as RoomXYZ, air: air.size,
      sheets: lying.map(l => l.spot), pieces: own.map(({ origin, min, size, deep }) => ({ origin, min, size, ...(deep ? { deep } : {}) })), light };
  }) };
}
/** The rooms' pictures side by side, as the shaders read them. `fits`: whether a room's light is still that of its walls. One that isn't is left out, and lit by the live lamps. */
export function gather({ mood, key, from, rooms: all }: PlaceParts, fits: (room: PlacePart) => boolean = () => true): PlaceFile {
  const rooms = all.filter(fits), at = rooms.map(() => 0), next = (room: number, size: number) => rooms[room]!.light.subarray(at[room]!, at[room]! += 4 * size);
  const sheets = rooms.flatMap((r, room) => r.sheets.map(s => ({ ...s, room, light: next(room, s.w * s.h) }))), shelves = shelve(sheets, wallSide);
  const walls: RoomXYZ = [wallSide, Math.max(1, shelves.top), Math.max(1, shelves.layers)], paint = new Uint8Array(4 * cells(walls));
  sheets.forEach((s, i) => { const { x, y, layer } = shelves.at[i]!; for (let j = 0; j < s.h; j++) paint.set(s.light.subarray(4 * j * s.w, 4 * (j + 1) * s.w), 4 * (x + walls[0] * (y + j + walls[1] * layer))); });
  /** Blocks of samples into one large block. */
  const heaped = (list: { size: readonly number[]; light: Uint8Array }[]) => {
    const heap = pile(list.map(b => b.size as RoomXYZ)), [W, H] = heap.size, out = new Uint8Array(4 * cells(heap.size));
    list.forEach(({ size, light }, i) => { const [w, h, d] = size as RoomXYZ, [x, y, z] = heap.at[i]!; for (let c = 0; c < d; c++) for (let q = 0; q < h; q++) out.set(light.subarray(4 * w * (q + h * c), 4 * w * (q + 1 + h * c)), 4 * (x + W * (y + q + H * (z + c)))); });
    return { ...heap, out };
  };
  const bodies = rooms.flatMap((r, room) => r.pieces.map(p => ({ ...p, light: next(room, cells(p.size)) }))), heap = heaped(bodies);
  const sky = heaped(rooms.map((r, room) => { const size = [r.air[0], r.air[1], 6 * r.air[2]]; return { size, light: next(room, cells(size)) }; }));
  return { walls: paint, furniture: heap.out, air: sky.out, book: { mood, key, ...(from ? { from } : {}), walls, furniture: heap.size, air: sky.size,
    rooms: rooms.map(({ sheets: _s, pieces: _p, light: _l, ...r }, i) => ({ ...r, airAt: sky.at[i]! })),
    sheets: sheets.map(({ light: _, ...s }, i) => ({ ...s, ...shelves.at[i]! })),
    pieces: bodies.map(({ light: _, ...b }, i) => ({ ...b, at: heap.at[i]! })) } };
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

type Squeeze = (data: Uint8Array) => Uint8Array | Promise<Uint8Array>;
const through = async (data: Uint8Array, by: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(by)).arrayBuffer());
const words = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)), said = (data: Uint8Array) => JSON.parse(new TextDecoder().decode(data)) as unknown;
/** Numbers of a room's blocks: how wide each lies, and how many samples it has. */
const blocks = (r: Pick<PlacePart, "sheets" | "pieces" | "air">) => [...r.sheets.map(s => [s.w, s.w * s.h]), ...r.pieces.map(p => [p.size[0], cells(p.size)]), [r.air[0], 6 * cells(r.air)]] as [wide: number, samples: number][];
/** One room as bytes. It needs nothing of the others. */
export function writeRoom({ light, ...said }: PlacePart) {
  const head = words(said), out = new Uint8Array(4 + head.length + light.length);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 0;
  for (const [wide, n] of blocks(said)) { out.set(apart(light.subarray(at, at + 4 * n), wide), 4 + head.length + at); at += 4 * n; }
  return out;
}
export function readRoom(data: Uint8Array): PlacePart {
  const long = new DataView(data.buffer, data.byteOffset).getUint32(0, true), head = said(data.subarray(4, 4 + long)) as Omit<PlacePart, "light">, kept = data.subarray(4 + long), light = new Uint8Array(kept.length);
  let at = 0;
  for (const [wide, n] of blocks(head)) { if (at + 4 * n > kept.length) throw Error("The light's file is cut short."); light.set(together(kept.subarray(at, at + 4 * n), wide), at); at += 4 * n; }
  return { ...head, light };
}
/** A place's file: which rooms there are, with their keys and how long each is, and then the rooms, each squeezed by itself. */
export async function writePlace({ rooms, ...of }: PlaceParts, squeeze: Squeeze = d => through(d, new CompressionStream("gzip"))) {
  const kept = await Promise.all(rooms.map(r => squeeze(writeRoom(r)))), head = words({ version: placeVersion, ...of, rooms: rooms.map((r, i) => ({ key: r.key, bytes: kept[i]!.length })) });
  const out = new Uint8Array(4 + head.length + kept.reduce((n, k) => n + k.length, 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  let at = 4;
  for (const part of [head, ...kept]) { out.set(part, at); at += part.length; }
  return out;
}
/** What a file says of itself, without opening its rooms. */
export function placeHead(data: Uint8Array) {
  const long = new DataView(data.buffer, data.byteOffset).getUint32(0, true);
  if (long > data.length - 4) throw Error("This light was made for another version.");
  const { version, ...head } = said(data.subarray(4, 4 + long)) as Omit<PlaceParts, "rooms"> & { version: number; rooms: { key: string; bytes: number }[] };
  if (version !== placeVersion) throw Error("This light was made for another version.");
  return { ...head, starts: 4 + long };
}
export async function readPlace(data: Uint8Array, concurrency:2|4|undefined=undefined): Promise<PlaceParts> {
  const { rooms, starts, ...of } = placeHead(data);
  let at = starts;
  const kept = rooms.map(r => { const part = data.subarray(at, at += r.bytes); if (part.length !== r.bytes) throw Error("The light's file is cut short."); return part; });
  const unpack=async (k:Uint8Array)=>readRoom(await through(k,new DecompressionStream("gzip")));
  if(!concurrency)return { ...of, rooms: await Promise.all(kept.map(unpack)) };
  // Completion order cannot change atlas placement. Stop taking work on
  // the first error and publish only the entire validated sequence.
  const result:PlacePart[]=[];
  let next=0;
  const lane=async()=>{
    while(next<kept.length){
      const i=next++;
      try{result[i]=await unpack(kept[i]);}
      catch(e){next=kept.length;throw e;}
    }
  };
  await Promise.all(Array.from({length:Math.min(kept.length,concurrency)},lane));
  return {...of,rooms:result};
}
export type { PlaceLamp };
