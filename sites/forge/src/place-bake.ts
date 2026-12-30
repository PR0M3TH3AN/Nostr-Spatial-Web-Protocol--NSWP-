// All fixed light of a place, worked out once and saved with it: every lamp, whatever stands in its way, and what the walls
// throw back. Nothing about it depends on where a visitor stands, so nothing of it can fade, jump or be cut off as one walks.
//
// Three pictures. Walls, floors, ceilings and trim: a flat one for each plane, 2 cm a sample where one spends time and 4 cm
// further in. Furniture that never moves: a small block of samples round each piece, for the face each is next to. And the air
// of each room, coarse, from six sides, for whatever does move. Each sample is a colour, and the part of it that comes from the
// room's main lamp. That part is what a flicker or a passing crate changes, without another look at anything.
//
// It runs ahead of time (bake-place.mjs), never on a visitor's machine. place-light.ts draws with it.
import { H as high, W as wide, type Box } from "./probe-grid.js";
import { roomPitch, roomStride, roomSun, type RoomJob, type RoomLamp, type RoomXYZ } from "./room-depth.js";
import { roomBounce, roomBoxes } from "./room-bounce.js";
import { fieldAt } from "./room-lit-bake.js";
import type { PlaceShell } from "./place-shell.js";
import { between, boxTracer, bulbRadius, dilate, insideTracer, lampHousing, planes, shapeTracer, type ShareShapes } from "./room-share-bake.js";

/** Light is kept as a power, under 3 percent to a step: `placeLow` * (2 ** (`placeSpan` * sample) - 1), up to 24. */
export const placeSpan = 10, placeLow = 24 / (2 ** placeSpan - 1);
/** What a corner that no light reaches still shows, as in room-radiance.ts, and how much of the bounced light counts. */
const base = [.097, .088, .078], indoor = .9;
export const placeRooms = 16, bodyPitch = .02, airPitch = .25;
/** Four pages of 16 rooms in the existing lookup texture. */
export const placeCapacity = 4 * placeRooms;
/** Look this far out from a vertical face. A closed leaf sits 6 cm behind the facade. */
export const facadeReach = .1;
/** Up to this size, in metres, a thing is small, and its light comes from six sides. */
export const smallest = .8, cubePitch = .03;
const samples = 32, flame = .07;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** `power`: for each mood, how much of its built brightness the lamp has. `half`: half a long bulb, along it. `cone`: where a spotlight looks and the cosines of its inner and outer edge. */
export type PlaceLamp = { at: RoomXYZ; range: number; rgb: RoomXYZ; power: number[]; half?: RoomXYZ; cone?: { way: RoomXYZ; inner: number; outer: number }; /** The sun: `at` is the way to it. */ sun?: boolean };
export type PlaceRoom = { min: RoomXYZ; max: RoomXYZ; pitch: number; /** The lamp whose part is kept apart, or -1. */ main: number; /** Metres a sample of its air, where that isn't `airPitch`. */ step?: number; /** The open air around the building: the lamps alone, and only what no room before it holds. */ around?: true };
export type PlaceJob = { /** `placeSource` of its drawing. */ from?: string; rooms: PlaceRoom[]; lamps: PlaceLamp[]; moods: string[]; boxes: Float32Array; structureCount: number; colors: Uint32Array; shapes: ShareShapes; /** Walls that are no upright boxes. */ shell?: PlaceShell; sky?: NonNullable<RoomJob["bounce"]>["sky"] };
/** One plane of a room. `dir`: +x -x +y -y +z -z. `u0`, `v0`: its first sample, in samples from the place's origin. */
export type PlaceSheet = { dir: number; offsets: number[]; w: number; h: number; u0: number; v0: number; light: Uint8Array[] };
export type PlaceBody = { origin: RoomXYZ; min: RoomXYZ; size: RoomXYZ; /** A small thing: the light from six sides, each this many samples deep, one after another along Z, `cubePitch` apart. */ deep?: number; light: Uint8Array[] };
export type PlaceAir = { size: RoomXYZ; light: Uint8Array[] };
export type RoomLight = { sheets: PlaceSheet[]; bodies: PlaceBody[]; air: PlaceAir; rays: number; ms: number };

const few = [0, .32, .66, .99].map(v => Math.floor(v * samples));
const encode = (v: number) => Math.log2(1 + Math.max(0, v) / placeLow) / placeSpan;
const bright = (r: number, g: number, b: number) => .21 * r + .72 * g + .07 * b;

/** Which lamp reaches most of a room, by what it gives at points through it. A lamp in the room itself goes before one next door. */
export function mainLamp(room: { min: RoomXYZ; max: RoomXYZ }, lamps: readonly PlaceLamp[]) {
  let best = -1, most = 0;
  lamps.forEach((l, i) => {
    if (l.cone || l.half || l.sun || l.at.some((v, k) => v < room.min[k]! || v > room.max[k]!)) return;
    const give = bright(...l.rgb);
    if (give > most) { most = give; best = i; }
  });
  if (best < 0) lamps.forEach((l, i) => { if (l.half && l.at.every((v, k) => v >= room.min[k]! && v <= room.max[k]!) && bright(...l.rgb) > most) { most = bright(...l.rgb); best = i; } });
  return best;
}

type Flat = ReturnType<typeof planes>["flats"][number];
/** The faces of a plane in groups that lie close together, no group's bounds over another's: a room's skirting makes four strips, not one sheet with a hole in it. */
export function apart(flat: Flat): Flat[] {
  type Group = { faces: Flat["faces"]; box: number[]; area: number };
  const area = (b: readonly number[]) => (b[2]! - b[0]! + .06) * (b[3]! - b[1]! + .06), both = (a: readonly number[], b: readonly number[]) => [Math.min(a[0]!, b[0]!), Math.min(a[1]!, b[1]!), Math.max(a[2]!, b[2]!), Math.max(a[3]!, b[3]!)];
  const over = (a: readonly number[], b: readonly number[]) => a[0]! < b[2]! + .001 && b[0]! < a[2]! + .001 && a[1]! < b[3]! + .001 && b[1]! < a[3]! + .001;
  let groups: Group[] = flat.faces.map(f => ({ faces: [f], box: [...f.rect], area: area(f.rect) }));
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i]!, b = groups[j]!, box = both(a.box, b.box);
      if (!over(a.box, b.box) && area(box) > 1.15 * (area(a.box) + area(b.box))) continue;
      groups[i] = { faces: [...a.faces, ...b.faces], box, area: area(box) }; groups.splice(j--, 1); again = true;
    }
  }
  // As they came: from the wall outwards, so that what lies in front is painted last.
  return groups.map(g => ({ dir: flat.dir, faces: flat.faces.filter(f => g.faces.includes(f)) }));
}

/** And further under a cover whatever is nearest along a row or a column: a seam between two boxes can show a pixel of it. */
function spread(d: Uint8Array, w: number, h: number) {
  const copy = (k: number, from: number) => { d[4 * k] = d[4 * from]!; d[4 * k + 1] = d[4 * from + 1]!; d[4 * k + 2] = d[4 * from + 2]!; d[4 * k + 3] = d[4 * from + 3]!; };
  // A sample that light was worked out for is never quite 0.
  const none = (k: number) => !d[4 * k] && !d[4 * k + 1] && !d[4 * k + 2];
  for (let k = 0; k < w * h; k++) if (none(k)) { if (k % w && !none(k - 1)) copy(k, k - 1); else if (k >= w && !none(k - w)) copy(k, k - w); }
  for (let k = w * h - 1; k >= 0; k--) if (none(k)) { if (k % w < w - 1 && !none(k + 1)) copy(k, k + 1); else if (k < w * (h - 1) && !none(k + w)) copy(k, k + w); }
}

/** Samples that no face asked for take the mean of those beside them that one did, so many samples deep. `asked`: read by a face that seemed to be hidden. It gets something in any case. */
function fillIn(d: Uint8Array, good: Uint8Array, w: number, h: number, deep: number, most: number, asked: Uint8Array) {
  let now = good;
  if (!now.some(v => v)) return;
  for (let pass = 0; pass < most + 8; pass++) {
    const next = now.slice();
    let any = false;
    for (let c = 0, k = 0; c < deep; c++) for (let q = 0; q < h; q++) for (let r = 0; r < w; r++, k++) {
      if (now[k] || pass >= most && !asked[k]) continue;
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let z = Math.max(0, c - 1); z <= Math.min(deep - 1, c + 1); z++) for (let y = Math.max(0, q - 1); y <= Math.min(h - 1, q + 1); y++) for (let x = Math.max(0, r - 1); x <= Math.min(w - 1, r + 1); x++) {
        const at = x + w * (y + h * z);
        if (now[at]) { n++; for (let i = 0; i < 4; i++) sum[i]! += d[4 * at + i]!; }
      }
      if (!n) continue;
      any = true; next[k] = 1;
      for (let i = 0; i < 4; i++) d[4 * k + i] = Math.round(sum[i]! / n);
    }
    now = next;
    if (!any) return;
  }
}

export function bakeRoom(job: PlaceJob, index: number): RoomLight {
  const began = performance.now(), room = job.rooms[index]!, { min, max, pitch } = room, moods = job.moods.length;
  const building = roomBoxes(job.boxes), shell = job.shell ? roomBoxes(job.shell.boxes, job.shell.colors) : [], coloured = roomBoxes(job.boxes, job.colors).concat(shell);
  const tris = job.shell ? new Float32Array([...job.shapes.triangles, ...job.shell.triangles]) : job.shapes.triangles;
  let rays = 0, seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // Around a building it is the lamps' light and no more: the sun, the sky and what comes back are the world's own there.
  const around = !!room.around, inner = around ? job.rooms.filter(r => !r.around) : [], taken = (q: readonly number[]) => inner.some(r => q.every((v, k) => v >= r.min[k]! && v <= r.max[k]!));
  const lamps = job.lamps.flatMap((l, lamp) => {
    if (around && l.sun) return [];
    if (l.sun) {
      const boxed = boxTracer(building), shaped = shapeTracer(tris), [ax, ay, az] = l.at;
      // As wide in the sky as it is, or a little more: a frame's shadow is soft by a centimetre for each metre behind it.
      const ray = (x: number, y: number, z: number, m: number, _thing?: boolean) => {
        const h = 1 - 2 * (m + rnd()) / samples, q = Math.sqrt(1 - h * h), a = 2.39996 * m + 6.2832 * rnd(), u = ax + .006 * q * Math.cos(a), v = ay + .006 * h, w = az + .006 * q * Math.sin(a), t = Math.hypot(u, v, w);
        rays++;
        return boxed(x, y, z, u / t, v / t, w / t, 80) || shaped(x, y, z, u / t, v / t, w / t, 80) ? 0 : 1;
      };
      return [{ lamp, l, ray, gives: (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number, _nearest?: number) => Math.max(0, nx * ax + ny * ay + nz * az) / Math.PI }];
    }
    const away = Math.hypot(...[0, 1, 2].map(k => Math.max(min[k]! - l.at[k]!, 0, l.at[k]! - max[k]!)));
    if (away >= l.range || l.power.every(p => !p)) return [];
    const as: RoomLamp = [...l.at, l.range], here = between(as, min, max), boxed = boxTracer(here.boxes(building)), shaped = shapeTracer(here.shapes(tris)), half = l.half ?? [0, 0, 0];
    /** One ray to a part of the bulb. Even over the ball, and along a long bulb from end to end, a little shaken. */
    const ray = (x: number, y: number, z: number, m: number, thing = false) => {
      const h = 1 - 2 * (m + rnd()) / samples, q = Math.sqrt(1 - h * h), a = 2.39996 * m + 6.2832 * rnd();
      const u = l.at[0] + half[0]! * h + bulbRadius * q * Math.cos(a) - x, v = l.at[1] + bulbRadius * h - y, w = l.at[2] + half[2]! * h + bulbRadius * q * Math.sin(a) - z, t = Math.hypot(u, v, w);
      if (t >= l.range) return 0;
      if (t < .02) return 1;
      rays++;
      if (boxed(x, y, z, u / t, v / t, w / t, t - .02) || (t > lampHousing && shaped(x, y, z, u / t, v / t, w / t, t - lampHousing))) return 0;
      // A lantern's roof keeps its flame from its own cap, and its foot from the table under it.
      return thing && t < lampHousing && shaped(x, y, z, u / t, v / t, w / t, t - flame) ? smooth(.2, lampHousing, t) : 1;
    };
    const steps = l.half ? 8 : 1;
    /** What it gives a face at a point with nothing in the way, over pi. `nearest`: the square of how near it counts at most. A lamp's own housing is as bright as what lies a little beside it, and not ten times that. */
    const gives = (x: number, y: number, z: number, nx: number, ny: number, nz: number, nearest = .01) => {
      let sum = 0;
      for (let m = 0; m < steps; m++) {
        const s = l.half ? (2 * m + 1) / steps - 1 : 0, u = l.at[0] + half[0]! * s - x, v = l.at[1] - y, w = l.at[2] + half[2]! * s - z, d = Math.hypot(u, v, w), toward = u * nx + v * ny + w * nz;
        if (toward <= 0 || d >= l.range) continue;
        let e = toward / d / Math.max(d * d, nearest) * (1 - (d / l.range) ** 4) ** 2;
        if (l.cone) { const c = -(u * l.cone.way[0] + v * l.cone.way[1] + w * l.cone.way[2]) / d, k = Math.min(1, Math.max(0, (c - l.cone.outer) / Math.max(1e-6, l.cone.inner - l.cone.outer))); e *= k * k * (3 - 2 * k); }
        sum += e;
      }
      return sum / steps / Math.PI;
    };
    return [{ lamp, l, ray, gives }];
  });

  // What the walls throw back: overlapping fields along the room, each for all lamps and again without the main one.
  const fields: { at: RoomXYZ; all: Uint8Array[]; rest: Uint8Array[] }[] = [], centre = min.map((v, k) => (v + max[k]!) / 2) as RoomXYZ;
  const along = (k: number, step: number, room: number) => { const long = max[k]! - min[k]!, n = Math.max(1, Math.ceil((long - room) / step) + 1); return Array.from({ length: n }, (_, i) => centre[k]! + (i - (n - 1) / 2) * step); };
  const interior = { centre, half: min.map((v, k) => (max[k]! - v) / 2) as RoomXYZ, cos: 1, sin: 0 };
  if (!around) for (const y of along(1, 2.4, 3.2)) for (const x of along(0, 4.2, 6)) for (const z of along(2, 4.2, 6)) {
    const at: RoomXYZ = [x, y, z], near = job.lamps.map((l, i) => ({ l, i })).filter(({ l }) => !l.sun && Math.hypot(...l.at.map((v, k) => v - at[k]!)) < l.range + 9);
    const sun = job.lamps.find(l => l.sun);
    const solve = (mood: number, without: number) => roomBounce({ room: 0, sun: sun && roomSun(sun.at, at), interior, structureCount: job.structureCount, gates: [], lamps: near.map(({ l, i }): RoomLamp => [...l.at, i === without || l.cone ? 0 : l.range]),
      bounce: { centre: at, sky: job.sky, sun: sun ? sun.rgb.map(v => v * sun.power[mood]!) as RoomXYZ : [0, 0, 0], bulbs: near.map(({ l }) => l.rgb.map(v => v * l.power[mood]!) as RoomXYZ) } } as RoomJob, coloured);
    const all = job.moods.map((_, m) => solve(m, -1));
    fields.push({ at, all, rest: room.main < 0 ? all : job.moods.map((_, m) => solve(m, room.main)) });
  }
  const got = [0, 0, 0, 0], sum = [0, 0, 0], p = [0, 0, 0];
  // Along a line to a probe only what divides rooms is in the way, as in the field itself. Asked from four places close by, so that an edge is soft.
  const divides = boxTracer(roomBoxes(job.boxes.subarray(0, roomStride * job.structureCount)).concat(shell)), from = [0, 0, 0], asks = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const open = (a: readonly number[], x: number, y: number, z: number) => { const u = x - a[0]!, v = y - a[1]!, w = z - a[2]!, d = Math.hypot(u, v, w) || 1e-6; return !divides(a[0]!, a[1]!, a[2]!, u / d, v / d, w / d, d); };
  const sees = (x: number, y: number, z: number) => { let n = 0; for (const a of asks) if (open(a, x, y, z)) n++; return n / asks.length; };
  const ask = (dir: number) => {
    const k = dir >> 1, u = (k + 1) % 3, v = (k + 2) % 3;
    from[0] = p[0]!; from[1] = p[1]!; from[2] = p[2]!; from[k]! += dir & 1 ? -.02 : .02;
    asks.forEach((a, i) => { a[k] = from[k]!; a[u] = from[u]! + (i & 1 ? .05 : -.05) + (i & 2 ? .025 : -.025); a[v] = from[v]! + (i & 2 ? .05 : -.05) + (i & 1 ? -.025 : .025); if (!open(from, a[0]!, a[1]!, a[2]!)) { a[0] = from[0]!; a[1] = from[1]!; a[2] = from[2]!; } });
  };
  /** Bounced light at a point of a face along an axis, into `sum`. */
  const thrown = (which: "all" | "rest", mood: number, dir: number) => {
    let weight = 0;
    sum.fill(0);
    if (around) return;
    ask(dir);
    for (const f of fields) {
      if (Math.abs(p[0]! - f.at[0]) > 4.6 || Math.abs(p[2]! - f.at[2]) > 4.6) continue;
      fieldAt(f[which][mood]!, f.at, p, dir, got, sees);
      const w = got[3]! * got[3]!;
      weight += w;
      for (let c = 0; c < 3; c++) sum[c]! += w * got[c]! ** 2;
    }
    const up = dir === 2 ? 1 : dir === 3 ? -1 : 0;
    for (let c = 0; c < 3; c++) sum[c] = indoor * ((weight > 1e-4 ? sum[c]! / weight : 0) + base[c]! * (1 + .23 * up));
  };
  /** Adds a lamp's direct light, and at the end puts the sample down. */
  const sheet = (cells: number) => ({ rgb: job.moods.map(() => new Float32Array(3 * cells)), own: job.moods.map(() => new Float32Array(cells)) });
  type Sum = ReturnType<typeof sheet>;
  const give = (into: Sum, k: number, lamp: (typeof lamps)[number], e: number) => {
    for (let m = 0; m < moods; m++) {
      const w = e * lamp.l.power[m]!, [r, g, b] = lamp.l.rgb;
      into.rgb[m]![3 * k]! += w * r; into.rgb[m]![3 * k + 1]! += w * g; into.rgb[m]![3 * k + 2]! += w * b;
      if (lamp.lamp === room.main) into.own[m]![k]! += w * bright(r, g, b);
    }
  };
  // A step is under 3 percent, one and a half of the 255 a screen has. Noise to hide that would make the file half as large again.
  const step8 = (v: number) => Math.max(0, Math.min(255, Math.round(255 * v)));
  /** `n`: the face's own direction, mixed from the three axes by its squares. */
  const finish = (into: Sum, k: number, n: readonly number[], out: Uint8Array[]) => {
    for (let m = 0; m < moods; m++) {
      const back = [0, 0, 0], rest = [0, 0, 0], rgb = into.rgb[m]!;
      for (let a = 0; a < 3; a++) {
        const w = n[a]! * n[a]!;
        if (w < 1e-3) continue;
        const dir = 2 * a + (n[a]! > 0 ? 0 : 1);
        thrown("all", m, dir); for (let c = 0; c < 3; c++) back[c]! += w * sum[c]!;
        if (room.main >= 0) { thrown("rest", m, dir); for (let c = 0; c < 3; c++) rest[c]! += w * sum[c]!; }
      }
      const r = rgb[3 * k]! + back[0]!, g = rgb[3 * k + 1]! + back[1]!, b = rgb[3 * k + 2]! + back[2]!, all = bright(r, g, b);
      const own = room.main < 0 ? 0 : into.own[m]![k]! + Math.max(0, bright(back[0]!, back[1]!, back[2]!) - bright(rest[0]!, rest[1]!, rest[2]!));
      // Dark for certain, and not a sample that is still to be filled from its neighbours.
      if (around && !(r + g + b)) { out[m]!.set([1, 1, 1, 0], 4 * k); continue; }
      out[m]![4 * k] = step8(encode(r)); out[m]![4 * k + 1] = step8(encode(g)); out[m]![4 * k + 2] = step8(encode(b)); out[m]![4 * k + 3] = step8(all ? Math.min(1, own / all) * 254 / 255 : 0);
    }
  };

  const sheets: PlaceSheet[] = [];
  const { flats, square } = planes(job.boxes, min, max);
  // Whose face it is goes by its middle, as in the shader.
  const mine = (f: Flat) => {
    const a = f.dir >> 1, at = [0, 0, 0];
    return { dir: f.dir, faces: f.faces.filter(({ offset, rect }) => {
      const sign = f.dir & 1 ? -1 : 1;
      at[a] = offset + sign * .01;
      at[(a + 1) % 3] = (rect[0] + rect[2]) / 2; at[(a + 2) % 3] = (rect[1] + rect[3]) / 2;
      if (!taken(at)) return true;
      if (a === 1) return false;
      // A recessed front gets the lamp-only sheet as well, never the indoor sky and bounce outside.
      at[a] = offset + sign * facadeReach;
      return !taken(at);
    }) };
  };
  for (const flat of (around ? flats.map(mine).filter(f => f.faces.length) : flats).flatMap(apart)) {
    const a = flat.dir >> 1, u = (a + 1) % 3, v = (a + 2) % 3, sign = flat.dir & 1 ? -1 : 1, rects = flat.faces.map(f => f.rect), offsets = flat.faces.map(f => f.offset);
    if (offsets.length > 255) throw Error("Too many faces in one plane.");
    // The outside of the room's own walls looks away from it.
    if (offsets.every(o => o + sign * .01 < min[a]! || o + sign * .01 > max[a]!)) continue;
    // One more sample on each side, so that a blend at the border stays inside.
    const u0 = Math.floor(Math.min(...rects.map(r => r[0])) / pitch) - 1, v0 = Math.floor(Math.min(...rects.map(r => r[1])) / pitch) - 1;
    const w = Math.ceil(Math.max(...rects.map(r => r[2])) / pitch) + 1 - u0, h = Math.ceil(Math.max(...rects.map(r => r[3])) / pitch) + 1 - v0;
    // Which face lies here, from 1. 0 where there is none, or another box covers it. A strip narrower than a sample still gets
    // one, so each is taken at the nearest point that is on its face.
    const open = new Uint8Array(w * h), on = (k: number, i: number, of: number) => { const r = rects[of]!; return Math.min(r[2 + k]! - .001, Math.max(r[k]! + .001, ((k ? v0 : u0) + i) * pitch)); };
    rects.forEach((r, f) => {
      for (let j = Math.max(0, Math.floor(r[1] / pitch - v0 + .02)); j < Math.min(h, r[3] / pitch - v0 - .02); j++) for (let i = Math.max(0, Math.floor(r[0] / pitch - u0 + .02)); i < Math.min(w, r[2] / pitch - u0 - .02); i++) {
        const now = open[j * w + i]!, inside = (u0 + i + .5) * pitch >= r[0] && (u0 + i + .5) * pitch <= r[2] && (v0 + j + .5) * pitch >= r[1] && (v0 + j + .5) * pitch <= r[3];
        if (!now || inside) open[j * w + i] = f + 1;
      }
    });
    // Where a cover leaves only a sliver of a sample free, the sliver is what one sees: nine places to try, the middle first.
    const shut = new Uint16Array(w * h), tries = [[.5, .5], [.04, .5], [.96, .5], [.5, .04], [.5, .96], [.04, .04], [.96, .04], [.04, .96], [.96, .96]] as const;
    for (const { lo, hi } of square) {
      if (hi[a]! < Math.min(...offsets) || lo[a]! > Math.max(...offsets)) continue;
      for (let j = Math.max(0, Math.floor(lo[v]! / pitch - v0)); j < Math.min(h, hi[v]! / pitch - v0 + 1); j++) for (let i = Math.max(0, Math.floor(lo[u]! / pitch - u0)); i < Math.min(w, hi[u]! / pitch - u0 + 1); i++) {
        const now = open[j * w + i]!;
        if (!now) continue;
        const at = offsets[now - 1]! + sign * .003;
        if (lo[a]! < at && hi[a]! > at) tries.forEach(([x, y], n) => { const p = on(0, i + x, now - 1), q = on(1, j + y, now - 1); if (p > lo[u]! && p < hi[u]! && q > lo[v]! && q < hi[v]!) shut[j * w + i]! |= 1 << n; });
      }
    }
    const from = new Uint8Array(w * h);
    for (let k = 0; k < open.length; k++) if (shut[k]) { from[k] = tries.findIndex((_, n) => !(shut[k]! >> n & 1)); if (shut[k] === 511) open[k] = from[k] = 0; }
    if (!open.some(o => o)) continue;
    const total = sheet(w * h), n = [0, 0, 0];
    n[a] = sign;
    const place = (i: number, j: number, m: number) => {
      const of = open[j * w + i]! - 1, [x, y] = tries[from[j * w + i]!]!, jitter = m >= 0 && x === .5 && y === .5;
      p[a] = offsets[of]! + sign * .003; p[u] = on(0, i + (jitter ? ((m & 3) + rnd()) / 4 : x), of); p[v] = on(1, j + (jitter ? ((m >> 2 & 3) + rnd()) / 4 : y), of);
    };
    for (const lamp of lamps) {
      const { l, ray, gives } = lamp;
      if (l.sun ? l.at[a]! * sign <= 0 : offsets.every(o => (l.at[a]! - o) * sign <= 0)) continue;
      const first = new Uint8Array(w * h), at = (i: number, j: number, m: number) => { place(i, j, m); return ray(p[0]!, p[1]!, p[2]!, m); };
      for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (open[k]) for (const m of few) first[k]! += at(i, j, m);
      for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
        if (!open[k]) continue;
        let edge = !!(first[k]! % 4);
        for (let y = Math.max(0, j - 2); !edge && y <= Math.min(h - 1, j + 2); y++) for (let x = Math.max(0, i - 2); x <= Math.min(w - 1, i + 2); x++) if (open[y * w + x] && first[y * w + x] !== first[k]) { edge = true; break; }
        let seen = first[k]! / 4;
        if (edge) { let s = first[k]!; for (let m = 0; m < samples; m++) if (!few.includes(m)) s += at(i, j, m); seen = s / samples; }
        if (!seen) continue;
        place(i, j, -1);
        give(total, k, lamp, seen * gives(p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!));
      }
    }
    const light = job.moods.map(() => new Uint8Array(4 * w * h));
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (open[k]) { place(i, j, -1); finish(total, k, n, light); }
    // What a cover hides is read only by a blend at its edge. Give it the mean of what is open around it, three samples deep.
    light.forEach(d => { dilate(d, open, w, h); spread(d, w, h); });
    sheets.push({ dir: flat.dir, offsets, w, h, u0, v0, light });
  }

  // Each piece of furniture that stands in this room. A large one: samples one step out from its faces, lit as the face next to each is.
  // A small one, which one holds before one's eyes: the light from six sides, a little coarser, each from the faces that look that way. Two
  // faces of a thin board or of a lantern's roof lie in the same samples and would run into each other there.
  const bodies: PlaceBody[] = [];
  const inside = (b: Box, x: number, y: number, z: number) => { x -= b.x; z -= b.z; return Math.abs(y - b.y) <= b.h && Math.abs(b.c * x - b.s * z) <= b.w && Math.abs(b.s * x + b.c * z) <= b.d; };
  const pieces = job.shapes.origins.map((_, i) => {
    const tris = job.shapes.triangles.subarray(9 * job.shapes.starts[i]!, 9 * (job.shapes.starts[i + 1] ?? job.shapes.triangles.length / 9)), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    tris.forEach((x, k) => { lo[k % 3] = Math.min(lo[k % 3]!, x); hi[k % 3] = Math.max(hi[k % 3]!, x); });
    return { tris, lo, hi };
  });
  // What stands outside takes the light of the air there.
  if (!around) job.shapes.origins.forEach((origin, i) => {
    const { tris, lo, hi } = pieces[i]!;
    if (!tris.length || lo.some((v, k) => (v + hi[k]!) / 2 < min[k]! || (v + hi[k]!) / 2 >= max[k]!)) return;
    const touches = (l: readonly number[], h: readonly number[]) => lo.every((v, k) => l[k]! <= hi[k]! + .03 && h[k]! >= v - .03), beside = pieces.filter(p => p.tris.length && touches(p.lo, p.hi)).map(p => p.tris);
    const all = new Float32Array(beside.reduce((n, t) => n + t.length, 0));
    beside.reduce((at, t) => { all.set(t, at); return at + t.length; }, 0);
    const within = shapeTracer(tris), solid = insideTracer(all), walls = building.filter(b => { const x = Math.abs(b.c) * b.w + Math.abs(b.s) * b.d, z = Math.abs(b.s) * b.w + Math.abs(b.c) * b.d; return touches([b.x - x, b.y - b.h, b.z - z], [b.x + x, b.y + b.h, b.z + z]); });
    const small = Math.max(...hi.map((v, k) => v - lo[k]!)) <= smallest, pitch = small ? cubePitch : bodyPitch, sides = small ? 6 : 1;
    const from = lo.map(v => v - (small ? 1.5 : 3) * pitch) as RoomXYZ, [w, h, d] = hi.map((v, k) => Math.ceil((v - from[k]!) / pitch) + (small ? 2 : 3)) as RoomXYZ, block = w * h * d, cells = sides * block;
    const total = sheet(cells), sure = new Float32Array(cells), at = new Float32Array(6 * cells), asked = new Uint8Array(cells), cell = [0, 0, 0], one = sheet(1), n = [0, 0, 0];
    /** Goes over the faces, a point for each centimeter, and gives each point's light to the samples that a read there blends. The mean of
     *  all of them, not of a few drawn by lot: along an edge where a bright face meets a dark one that made a row of dashes. */
    const go = (hides: boolean) => {
      for (let t = 0; t < tris.length; t += 9) {
        const e = [0, 1, 2].map(k => tris[t + 3 + k]! - tris[t + k]!), f = [0, 1, 2].map(k => tris[t + 6 + k]! - tris[t + k]!);
        const cross = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], big = Math.max(...cross.map(Math.abs)), size = Math.hypot(...cross);
        if (!big) continue;
        const steps = Math.max(1, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(...e.map((v, k) => v - f[k]!))) / (.5 * bodyPitch))), [u, v, w1] = cross.map(c => c / size) as RoomXYZ;
        // Each point speaks for its share of the face. By their number alone a bevel's long slivers would drown the board beside it.
        const part = size / ((steps + 1) * (steps + 2)) / (.25 * bodyPitch ** 2);
        for (let a = 0; a <= steps; a++) for (let b = 0; a + b <= steps; b++) {
          // A little within the face: at its very edge a point lies in the board next to it as well.
          const r = .98 * a / steps + .02 / 3, q = .98 * b / steps + .02 / 3, x = tris[t]! + e[0]! * r + f[0]! * q + u * .003, y = tris[t + 1]! + e[1]! * r + f[1]! * q + v * .003, z = tris[t + 2]! + e[2]! * r + f[2]! * q + w1 * .003;
          // Nobody sees the sides of two boards that touch, the shelf under a book, or the back of a cupboard at its wall: each lies in the
          // other. A mattress under its blanket gets what no other face asks for.
          const hidden = hides && (solid(x, y, z) || walls.some(b => inside(b, x, y, z))), much = part * (!hidden && within(x, y, z, u, v, w1, .03) ? .02 : 1);
          for (let m = 0; m < moods; m++) { one.rgb[m]!.fill(0); one.own[m]![0] = 0; }
          if (!hidden) for (const lamp of lamps) {
            const e = lamp.gives(x, y, z, u, v, w1, lampHousing ** 2);
            if (!e) continue;
            // Another four parts of the bulb for each point, and all of them on a shadow's edge.
            const first = Math.floor(rnd() * samples / 4);
            let seen = 0, count = 4;
            for (let m = first; m < samples; m += samples / 4) seen += lamp.ray(x, y, z, m, true);
            if (seen > 0 && seen < 4) for (let m = first & 1; m < samples; m += 2, count++) seen += lamp.ray(x, y, z, m, true);
            if (seen) give(one, 0, lamp, e * seen / count);
          }
          for (let side = 0; side < sides; side++) {
            const toward = small ? Math.max(0, (side & 1 ? -1 : 1) * cross[side >> 1]! / size) ** 2 : 1;
            if (toward < .01) continue;
            for (let k = 0; k < 3; k++) cell[k] = ([x, y, z][k]! - from[k]!) / pitch + (small ? 0 : cross[k]! / big);
            for (let c = Math.max(0, Math.round(cell[2]!) - 1); c <= Math.min(d - 1, Math.round(cell[2]!)); c++) for (let q = Math.max(0, Math.round(cell[1]!) - 1); q <= Math.min(h - 1, Math.round(cell[1]!)); q++)
              for (let r = Math.max(0, Math.round(cell[0]!) - 1); r <= Math.min(w - 1, Math.round(cell[0]!)); r++) {
                const k = r + w * (q + h * (c + d * side)), share = much * toward * Math.max(1e-3, (1 - Math.abs(r + .5 - cell[0]!)) * (1 - Math.abs(q + .5 - cell[1]!)) * (1 - Math.abs(c + .5 - cell[2]!)));
                if (hidden) { asked[k] = 1; continue; }
                sure[k]! += share;
                at[6 * k]! += share * x; at[6 * k + 1]! += share * y; at[6 * k + 2]! += share * z; at[6 * k + 3]! += share * u; at[6 * k + 4]! += share * v; at[6 * k + 5]! += share * w1;
                for (let m = 0; m < moods; m++) { const to = total.rgb[m]!, of = one.rgb[m]!; to[3 * k]! += share * of[0]!; to[3 * k + 1]! += share * of[1]!; to[3 * k + 2]! += share * of[2]!; total.own[m]![k]! += share * one.own[m]![0]!; }
              }
          }
        }
      }
    };
    go(true);
    // Something that others hide altogether, as far as this can tell, is lit as if they didn't.
    if (!sure.some(v => v)) go(false);
    const light = job.moods.map(() => new Uint8Array(4 * cells)), bare = new Uint8Array(cells);
    for (let k = 0; k < cells; k++) {
      const s = sure[k]!;
      if (!s) continue;
      bare[k] = 1;
      for (let m = 0; m < moods; m++) { for (let c = 0; c < 3; c++) total.rgb[m]![3 * k + c]! /= s; total.own[m]![k]! /= s; }
      const size = Math.hypot(at[6 * k + 3]!, at[6 * k + 4]!, at[6 * k + 5]!) || 1;
      for (let c = 0; c < 3; c++) { n[c] = at[6 * k + 3 + c]! / size; p[c] = at[6 * k + c]! / s + .02 * n[c]!; }
      finish(total, k, n, light);
    }
    for (const l of light) for (let side = 0; side < sides; side++) fillIn(l.subarray(4 * side * block, 4 * (side + 1) * block), bare.subarray(side * block, (side + 1) * block), w, h, d, small ? 99 : 2, asked.subarray(side * block, (side + 1) * block));
    bodies.push({ origin, min: from, size: [w, h, sides * d], ...(small ? { deep: d } : {}), light });
  });

  // The air, for what moves. Six times the room, one after another along Z: the light on a face that looks +x, -x, +y ...
  const size = min.map((v, k) => Math.max(2, Math.round((max[k]! - v) / (room.step ?? airPitch)))) as RoomXYZ, [w, h, d] = size, cells = w * h * d;
  const solid = new Uint8Array(cells), light = job.moods.map(() => new Uint8Array(24 * cells)), step = min.map((v, k) => (max[k]! - v) / size[k]!);
  const close = building.concat(shell).filter(b => [0, 1, 2].every(k => { const r = k === 1 ? b.h : Math.abs(k ? b.s : b.c) * b.w + Math.abs(k ? b.c : b.s) * b.d, at = [b.x, b.y, b.z][k]!; return at + r >= min[k]! && at - r <= max[k]!; }));
  for (let c = 0, k = 0; c < d; c++) for (let q = 0; q < h; q++) for (let r = 0; r < w; r++, k++) {
    p[0] = min[0] + (r + .5) * step[0]!; p[1] = min[1] + (q + .5) * step[1]!; p[2] = min[2] + (c + .5) * step[2]!;
    if (close.some(b => inside(b, p[0]!, p[1]!, p[2]!))) { solid[k] = 1; continue; }
    const [x, y, z] = p as RoomXYZ, seen = lamps.map(({ ray }) => { let s = 0; for (let m = 0; m < samples; m += 4) s += ray(x + (rnd() - .5) * step[0]!, y + (rnd() - .5) * step[1]!, z + (rnd() - .5) * step[2]!, m); return s / 8; });
    for (let dir = 0; dir < 6; dir++) {
      const n = [0, 0, 0], total = sheet(1), one = job.moods.map(() => new Uint8Array(4));
      n[dir >> 1] = dir & 1 ? -1 : 1;
      lamps.forEach((lamp, i) => { if (seen[i]) give(total, 0, lamp, seen[i]! * lamp.gives(x, y, z, n[0]!, n[1]!, n[2]!)); });
      finish(total, 0, n, one);
      one.forEach((o, m) => light[m]!.set(o, 4 * (k + dir * cells)));
    }
  }
  // Cells in a wall take what is next to them, twice, so that a blend beside a wall never touches black.
  for (let pass = 0; pass < 3; pass++) {
    const now = solid.slice();
    for (let c = 0, k = 0; c < d; c++) for (let q = 0; q < h; q++) for (let r = 0; r < w; r++, k++) {
      if (!now[k]) continue;
      const from: number[] = [];
      for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) if (r + x >= 0 && r + x < w && q + y >= 0 && q + y < h && c + z >= 0 && c + z < d && !now[k + x + w * (y + h * z)]) from.push(k + x + w * (y + h * z));
      if (!from.length) continue;
      for (const l of light) for (let dir = 0; dir < 6; dir++) for (let i = 0; i < 4; i++) l[4 * (k + dir * cells) + i] = Math.round(from.reduce((s, f) => s + l[4 * (f + dir * cells) + i]!, 0) / from.length);
      solid[k] = 0;
    }
  }
  return { sheets, bodies, air: { size, light }, rays, ms: Math.round(performance.now() - began) };
}
