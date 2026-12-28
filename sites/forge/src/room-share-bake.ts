// How much of each fixed lamp reaches the surfaces of one room, from the real shapes, two centimetres a sample.
//
// room-mask-bake.ts asks the same of the air, four centimetres a cell. That is enough for whatever has no place of its own
// here: doors, people, small fittings. What stands still is asked at its own surface instead. Walls, floors and trim lie
// in planes along the axes, so each plane gets a sheet. Furniture is curved and has no layout to draw a sheet on, so each
// piece gets a small fine volume of its own, filled only where its surface reads. Both go behind the air's cells in the
// same texture, so a wall still needs only one read.
import { roomStride, type RoomLamp, type RoomXYZ } from "./room-depth.js";

export const sharePitch = .02, shareModels = 8, shareRows = 700;
/** Half a bulb, in metres: how soft a baked edge gets with its distance from what casts it. */
export const bulbRadius = .045;
/** Fittings nearer to the bulb than this are its own housing. */
export const lampHousing = .32;

export type ShareShapes = {
  /** Triangles in the room's frame, nine numbers each. */
  triangles: Float32Array;
  /** Where each piece begins, in triangles. */
  starts: number[];
  /** Where the page placed each piece: the shader knows a piece by it. */
  origins: RoomXYZ[];
  /** The two ends of each long bulb. */
  tubes?: number[][];
};
/** A bulb up to this long, in metres, shines from its whole length. Longer ones stay points. */
export const tubeMost = 1.5;
/** Half the length of the long bulb that hangs over a lamp's point, along it. The point itself hangs lower than the bulb, as authored. */
export function tubeOf(l: readonly number[], tubes: number[][] | undefined): RoomXYZ | undefined {
  for (const [ax, ay, az, bx, by, bz] of (tubes ?? []) as [number, number, number, number, number, number][]) {
    const half: RoomXYZ = [(bx - ax) / 2, 0, (bz - az) / 2], up = (ay + by) / 2 - l[1]!;
    if (Math.hypot((ax + bx) / 2 - l[0]!, (az + bz) / 2 - l[2]!) < .5 && up > -.1 && up < 1.3 && 2 * Math.hypot(...half) <= tubeMost) return half;
  }
}
export type ShareModel = { origin: RoomXYZ; min: RoomXYZ; z: number; turned: boolean };
export type Shares = { data: Uint8Array; slices: number; sheetSlices: number; models: ShareModel[]; planes: number; texels: number; rays: number };
type Blocked = (x: number, y: number, z: number, u: number, v: number, w: number, limit: number) => boolean;

/** A plain tree over triangles: is anything in the way. */
export function shapeTracer(tris: Float32Array): Blocked {
  const n = tris.length / 9;
  if (!n) return () => false;
  const order = Uint32Array.from({ length: n }, (_, i) => i), nodes: number[] = [], mid = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[3 * i + k] = tris[9 * i + k]! + tris[9 * i + 3 + k]! + tris[9 * i + 6 + k]!;
  // Depth first, each with where its own part of the list ends, so a miss skips it without a stack.
  const build = (from: number, to: number) => {
    const at = nodes.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) for (let v = 0; v < 9; v++) {
      const x = tris[9 * order[i]! + v]!, k = v % 3;
      if (x < lo[k]!) lo[k] = x;
      if (x > hi[k]!) hi[k] = x;
    }
    nodes.push(lo[0]! - 1e-6, lo[1]! - 1e-6, lo[2]! - 1e-6, hi[0]! + 1e-6, hi[1]! + 1e-6, hi[2]! + 1e-6, 0, from, to - from <= 4 ? to : from);
    if (to - from > 4) {
      const size = hi.map((v, k) => v - lo[k]!), k = size.indexOf(Math.max(...size)), half = (from + to) >> 1;
      order.subarray(from, to).sort((a, b) => mid[3 * a + k]! - mid[3 * b + k]!);
      build(from, half); build(half, to);
    }
    nodes[at + 6] = nodes.length;
  };
  build(0, n);
  const tree = Float64Array.from(nodes);
  return (x, y, z, u, v, w, limit) => {
    const ix = 1 / (u || 1e-15), iy = 1 / (v || 1e-15), iz = 1 / (w || 1e-15);
    for (let at = 0; at < tree.length;) {
      const ax = (tree[at]! - x) * ix, bx = (tree[at + 3]! - x) * ix, ay = (tree[at + 1]! - y) * iy, by = (tree[at + 4]! - y) * iy;
      const az = (tree[at + 2]! - z) * iz, bz = (tree[at + 5]! - z) * iz;
      if (Math.max(0, Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)) > Math.min(limit, Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz))) { at = tree[at + 6]!; continue; }
      for (let i = tree[at + 7]!; i < tree[at + 8]!; i++) {
        const t = 9 * order[i]!, px = tris[t]!, py = tris[t + 1]!, pz = tris[t + 2]!;
        const ex = tris[t + 3]! - px, ey = tris[t + 4]! - py, ez = tris[t + 5]! - pz, fx = tris[t + 6]! - px, fy = tris[t + 7]! - py, fz = tris[t + 8]! - pz;
        const hx = v * fz - w * fy, hy = w * fx - u * fz, hz = u * fy - v * fx, det = ex * hx + ey * hy + ez * hz;
        if (Math.abs(det) < 1e-14) continue;
        const f = 1 / det, sx = x - px, sy = y - py, sz = z - pz, a = f * (sx * hx + sy * hy + sz * hz);
        if (a < 0 || a > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, b = f * (u * qx + v * qy + w * qz);
        if (b < 0 || a + b > 1) continue;
        const s = f * (fx * qx + fy * qy + fz * qz);
        if (s > 0 && s < limit) return true;
      }
      at += 9;
    }
    return false;
  };
}

type Rect = [number, number, number, number];
/** Faces that look one way from within a centimetre of each other. A panel nailed to a wall shares the wall's sheet. */
type Flat = { dir: number; faces: { offset: number; rect: Rect }[] };

/** The faces of boxes that stand along the axes, by the plane they lie in and the way they look: +x -x +y -y +z -z. */
function planes(boxes: Float32Array, min: RoomXYZ, max: RoomXYZ) {
  const faces: { offset: number; rect: Rect }[][] = [[], [], [], [], [], []], square: { lo: number[]; hi: number[] }[] = [];
  for (let i = 0; i < boxes.length; i += roomStride) {
    const c = Math.abs(boxes[i + 6]!), s = Math.abs(boxes[i + 7]!);
    if (Math.min(c, s) > 1e-4) continue;
    const half = c > s ? [boxes[i + 3]!, boxes[i + 4]!, boxes[i + 5]!] : [boxes[i + 5]!, boxes[i + 4]!, boxes[i + 3]!];
    const lo = half.map((h, k) => boxes[i + k]! - h), hi = half.map((h, k) => boxes[i + k]! + h);
    if (lo.some((v, k) => v > max[k]! || hi[k]! < min[k]!)) continue;
    square.push({ lo, hi });
    for (let a = 0; a < 3; a++) for (const up of [true, false]) {
      const at = (up ? hi : lo)[a]!;
      if (at < min[a]! || at > max[a]!) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3, dir = 2 * a + (up ? 0 : 1);
      const rect: Rect = [Math.max(lo[u]!, min[u]!), Math.max(lo[v]!, min[v]!), Math.min(hi[u]!, max[u]!), Math.min(hi[v]!, max[v]!)];
      if (rect[2] <= rect[0] || rect[3] <= rect[1]) continue;
      faces[dir]!.push({ offset: at, rect });
    }
  }
  const flats: Flat[] = [];
  faces.forEach((all, dir) => {
    // From the wall outwards, so that what is painted later lies in front.
    all.sort((p, q) => (dir & 1 ? -1 : 1) * (p.offset - q.offset));
    let now: Flat | undefined;
    for (const face of all) {
      const first = now?.faces[0]!.offset, last = now?.faces[now.faces.length - 1]!.offset;
      if (now && Math.abs(face.offset - last!) < .011 && Math.abs(face.offset - first!) < .025) now.faces.push(face);
      else flats.push(now = { dir, faces: [face] });
    }
  });
  return { flats, square };
}

type Sheet = { dir: number; offsets: number[]; open: Uint8Array; w: number; h: number; u0: number; v0: number; data: Uint8Array;
  x0: number; y0: number; slice: number; across: number };
/** What the worker keeps of a bake, to work out the light on it whenever a lamp changes. */
export type ShareKeep = { sheets: Sheet[]; size: [number, number]; slices: number; boxes: Float32Array };

/** What a cover hides is read only by a blend at its edge. Give it the mean of what is open around it, three samples deep. */
export function dilate(data: Uint8Array, open: Uint8Array, w: number, h: number) {
  for (let pass = 0, now = open; pass < 3; pass++) {
    const next = now.slice();
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
      if (now[k]) continue;
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let y = Math.max(0, j - 1); y <= Math.min(h - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(w - 1, i + 1); x++)
        if (now[y * w + x]) { n++; for (let c = 0; c < 4; c++) sum[c]! += data[4 * (y * w + x) + c]!; }
      if (n) { next[k] = 1; for (let c = 0; c < 4; c++) data[4 * k + c] = Math.round(sum[c]! / n); }
    }
    now = next;
  }
}

/** Puts a sheet's samples where its record says, `shift` slices further on. */
export function place(s: Sheet, data: Uint8Array, W: number, H: number, slices: Uint8Array[], shift: number) {
  const copy = (to: Uint8Array, i: number, j: number, fromI: number, fromJ: number, w: number, h: number) => {
    for (let y = 0; y < h; y++) {
      const from = Math.min(s.h - 1, Math.max(0, fromJ + y)) * s.w;
      for (let x = 0; x < w; x++) {
        const at = 4 * (from + Math.min(s.w - 1, Math.max(0, fromI + x))), end = 4 * ((j + y) * W + i + x);
        to[end] = data[at]!; to[end + 1] = data[at + 1]!; to[end + 2] = data[at + 2]!; to[end + 3] = data[at + 3]!;
      }
    }
  };
  if (!s.across) { copy(slices[s.slice + shift]!, s.x0, s.y0, 0, 0, s.w, s.h); return; }
  for (let j = 0; j < Math.ceil(s.h / (H - 2)); j++) for (let i = 0; i < s.across; i++)
    copy(slices[s.slice + shift + i + j * s.across]!, 0, 0, i * (W - 2) - 1, j * (H - 2) - 1, W, H);
}

const samples = 32;
/** Part of a bulb seen from a point. Four rays settle what is far from any edge. */
function shareOf(l: RoomLamp, boxed: Blocked, shaped: Blocked, half: RoomXYZ = [0, 0, 0]) {
  let seed = 11, rays = 0;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const one = (x: number, y: number, z: number, m: number) => {
    // Even over the ball: by height in steps, round it by the golden angle, both shaken a little.
    const h = 1 - 2 * (m + rnd()) / samples, q = Math.sqrt(1 - h * h), a = 2.39996 * m + 6.2832 * rnd();
    // Along a long bulb the same steps go from end to end.
    const u = l[0] + half[0] * h + bulbRadius * q * Math.cos(a) - x, v = l[1] + bulbRadius * h - y, w = l[2] + half[2] * h + bulbRadius * q * Math.sin(a) - z, t = Math.hypot(u, v, w);
    if (t >= l[3]) return 0;
    if (t < .02) return 1;
    rays++;
    return boxed(x, y, z, u / t, v / t, w / t, t - .02) || (t > lampHousing && shaped(x, y, z, u / t, v / t, w / t, t - lampHousing)) ? 0 : 1;
  };
  return { one, rnd, get rays() { return rays; } };
}

/**
 * `size`: the width and height of a slice, those of the air's cells. The first slice holds the tables that the vertex
 * shader reads: for each of six ways and each centimetre of offset the number of a sheet, then four texels for each sheet.
 */
export function bakeShares(min: RoomXYZ, max: RoomXYZ, lamps: RoomLamp[], boxes: Float32Array, shapes: ShareShapes, boxed: Blocked, size: [number, number]): Shares & { keep: ShareKeep } {
  const [W, H] = size, shaped = shapeTracer(shapes.triangles), slices: Uint8Array[] = [new Uint8Array(4 * W * H)], table = slices[0]!;
  const tools = lamps.map(l => shareOf(l, boxed, shaped, tubeOf(l, shapes.tubes)));
  let texels = 0;
  const { flats, square } = planes(boxes, min, max), p = [0, 0, 0];
  const sheets: Sheet[] = [];
  for (const flat of flats) {
    const a = flat.dir >> 1, u = (a + 1) % 3, v = (a + 2) % 3, sign = flat.dir & 1 ? -1 : 1, rects = flat.faces.map(f => f.rect);
    // One more sample on each side, so that a blend at the border stays inside.
    const u0 = Math.floor(Math.min(...rects.map(r => r[0])) / sharePitch) - 1, v0 = Math.floor(Math.min(...rects.map(r => r[1])) / sharePitch) - 1;
    const w = Math.ceil(Math.max(...rects.map(r => r[2])) / sharePitch) + 1 - u0, h = Math.ceil(Math.max(...rects.map(r => r[3])) / sharePitch) + 1 - v0;
    // Which face lies here, from 1. 0 where there is none, or another box covers it.
    const open = new Uint8Array(w * h);
    const over = (r: Rect, value: (now: number) => number) => {
      const i0 = Math.max(0, Math.ceil(r[0] / sharePitch - u0 - .5)), i1 = Math.min(w, r[2] / sharePitch - u0 - .5);
      for (let j = Math.max(0, Math.ceil(r[1] / sharePitch - v0 - .5)); j < Math.min(h, r[3] / sharePitch - v0 - .5); j++)
        for (let i = i0; i < i1; i++) open[j * w + i] = value(open[j * w + i]!);
    };
    const offsets = flat.faces.map(f => f.offset);
    if (offsets.length > 255) continue;
    offsets.forEach((_, i) => over(rects[i]!, () => i + 1));
    for (const { lo, hi } of square) {
      if (hi[a]! < Math.min(...offsets) || lo[a]! > Math.max(...offsets)) continue;
      over([lo[u]!, lo[v]!, hi[u]!, hi[v]!], now => (now && lo[a]! < offsets[now - 1]! + sign * .003 && hi[a]! > offsets[now - 1]! + sign * .003 ? 0 : now));
    }
    if (!open.some(o => o)) continue;
    const data = new Uint8Array(4 * w * h);
    let lit = false;
    lamps.forEach((l, channel) => {
      if (offsets.every(o => (l[a]! - o) * sign <= 0)) return;
      const { one, rnd } = tools[channel]!, count = new Uint8Array(w * h), at = (i: number, j: number, m: number) => {
        p[a] = offsets[open[j * w + i]! - 1]! + sign * .003; p[u] = (u0 + i + (m >= 0 ? ((m & 3) + rnd()) / 4 : .5)) * sharePitch; p[v] = (v0 + j + (m >= 0 ? ((m >> 2 & 3) + rnd()) / 4 : .5)) * sharePitch;
        return one(p[0]!, p[1]!, p[2]!, m);
      };
      for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (open[k]) for (const m of [0, 10, 21, 31]) count[k]! += at(i, j, m);
      const first = count.slice(), differs = (k: number, i: number, j: number) => {
        for (let y = Math.max(0, j - 2); y <= Math.min(h - 1, j + 2); y++) for (let x = Math.max(0, i - 2); x <= Math.min(w - 1, i + 2); x++)
          if (open[y * w + x] && first[y * w + x] !== first[k]) return true;
        return false;
      };
      for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
        if (!open[k]) continue;
        let value = first[k]! / 4;
        if (value % 1 || differs(k, i, j)) {
          let sum = first[k]!;
          for (let m = 0; m < samples; m++) if (m !== 0 && m !== 10 && m !== 21 && m !== 31) sum += at(i, j, m);
          value = sum / samples;
        }
        data[4 * k + channel] = Math.round(255 * value);
        lit ||= value > 0;
      }
    });
    // No lamp gets here. The air's own cells say as much.
    if (!lit) continue;
    texels += open.reduce((n, o) => n + +!!o, 0);
    // What a cover hides is read only by a blend at its edge. Give it the mean of what is open around it, three samples deep.
    dilate(data, open, w, h);
    sheets.push({ dir: flat.dir, offsets, open, w, h, u0, v0, data, x0: 0, y0: 0, slice: 0, across: 0 });
    if (sheets.length === 255) break;
  }
  // Small sheets stand on shelves. One larger than a slice is cut into tiles that share a sample at each cut.
  const inW = W - 2, inH = H - 2;
  let shelf = { slice: -1, x: 0, y: 0, high: 0 };
  sheets.sort((a, b) => b.h - a.h);
  const records = 6 * shareRows, put = (index: number, bytes: number[]) => table.set(bytes, 4 * index), two = (n: number) => [n >> 8, n & 255];
  if (records + 4 * 256 > W * H) throw Error("The tables don't fit a slice.");
  sheets.forEach((s, id) => {
    if (s.w <= W && s.h <= H) {
      if (shelf.x + s.w > W) shelf = { ...shelf, x: 0, y: shelf.y + shelf.high, high: 0 };
      if (shelf.slice < 0 || shelf.y + s.h > H) { shelf = { slice: slices.length, x: 0, y: 0, high: 0 }; slices.push(new Uint8Array(4 * W * H)); }
      s.slice = shelf.slice; s.x0 = shelf.x; s.y0 = shelf.y;
      shelf.x += s.w; shelf.high = Math.max(shelf.high, s.h);
    } else {
      s.across = Math.ceil(s.w / inW); s.slice = slices.length;
      for (let i = s.across * Math.ceil(s.h / inH); i > 0; i--) slices.push(new Uint8Array(4 * W * H));
    }
    place(s, s.data, W, H, slices, 0);
    for (const offset of s.offsets) {
      const row = Math.round((offset - min[s.dir >> 1]!) * 100);
      for (const near of [2, 1, 0]) for (const to of [row - near, row + near]) {
        if (to < 0 || to >= shareRows) continue;
        const at = 4 * (s.dir * shareRows + to);
        // Two sheets close to each other: the nearer one keeps the row between.
        if (table[at] && table[at] !== id + 1 && table[at + 1]! <= near) continue;
        if (table[at] === id + 1 && table[at + 1]! < near) continue;
        table[at] = id + 1; table[at + 1] = near;
      }
    }
    put(records + 4 * id, [...two(s.x0), ...two(s.y0)]);
    put(records + 4 * id + 1, [...two(s.slice), s.across, 255]);
    put(records + 4 * id + 2, [...two(s.u0 + 32768), ...two(s.v0 + 32768)]);
    put(records + 4 * id + 3, [...two(s.w), ...two(s.h)]);
  });
  const sheetSlices = slices.length - 1;

  const models: ShareModel[] = [], pieces: { w: number; h: number; d: number; own: Uint8Array; model: ShareModel }[] = [];
  shapes.origins.forEach((origin, i) => {
    if (pieces.length === shareModels) return;
    const tris = shapes.triangles.subarray(9 * shapes.starts[i]!, 9 * (shapes.starts[i + 1] ?? shapes.triangles.length / 9));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    tris.forEach((x, k) => { lo[k % 3] = Math.min(lo[k % 3]!, x); hi[k % 3] = Math.max(hi[k % 3]!, x); });
    if (!tris.length || lo.some((v, k) => v > max[k]! || hi[k]! < min[k]!)) return;
    const from = lo.map(v => v - 3 * sharePitch) as RoomXYZ, n = hi.map((v, k) => Math.ceil((v - from[k]!) / sharePitch) + 3);
    // Height goes along a slice, and the narrower side up it.
    const turned = n[0]! < n[2]!, order = turned ? [1, 0, 2] : [1, 2, 0], [w, h, d] = order.map(k => n[k]!) as RoomXYZ;
    if (w > W || h > H) return;
    // The cells that a point of the surface reads, one cell out: those around the end of its normal, on both sides.
    const wanted = new Uint8Array(w * h * d), cell = [0, 0, 0];
    for (let t = 0; t < tris.length; t += 9) {
      const e = [0, 1, 2].map(k => tris[t + 3 + k]! - tris[t + k]!), f = [0, 1, 2].map(k => tris[t + 6 + k]! - tris[t + k]!);
      const cross = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], big = Math.max(...cross.map(Math.abs));
      if (!big) continue;
      const steps = Math.max(1, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(...e.map((v, k) => v - f[k]!))) / (.6 * sharePitch)));
      for (let a = 0; a <= steps; a++) for (let b = 0; a + b <= steps; b++) for (const out of [1, -1]) {
        for (let k = 0; k < 3; k++) cell[k] = (tris[t + k]! + e[k]! * a / steps + f[k]! * b / steps - from[k]!) / sharePitch + out * cross[k]! / big;
        const [x, y, z] = order.map(k => cell[k]!) as RoomXYZ;
        for (let c = Math.max(0, Math.round(z) - 1); c <= Math.min(d - 1, Math.round(z)); c++) for (let q = Math.max(0, Math.round(y) - 1); q <= Math.min(h - 1, Math.round(y)); q++)
          for (let r = Math.max(0, Math.round(x) - 1); r <= Math.min(w - 1, Math.round(x)); r++) wanted[r + w * (q + h * c)] = 1;
      }
    }
    const own = new Uint8Array(4 * w * h * d);
    for (let c = 0; c < d; c++) {
      for (let q = 0; q < h; q++) for (let r = 0; r < w; r++) {
        if (!wanted[r + w * (q + h * c)]) continue;
        texels++;
        lamps.forEach((_, channel) => {
          const { one, rnd } = tools[channel]!;
          let sum = 0, n = 0;
          const ask = (m: number) => {
            const x = [r, q, c].map(v => (v + .5 + .5 * (rnd() - .5)) * sharePitch);
            order.forEach((k, j) => { p[k] = from[k]! + x[j]!; });
            sum += one(p[0]!, p[1]!, p[2]!, m); n++;
          };
          for (const m of [0, 10, 21, 31]) ask(m);
          if (sum % 4) for (let m = 1; m < samples; m += 2) if (m !== 21 && m !== 31) ask(m);
          own[4 * (r + w * (q + h * c)) + channel] = Math.round(255 * sum / n);
        });
      }
    }
    pieces.push({ w, h, d, own, model: { origin, min: from, z: 0, turned } });
  });
  // The deepest first, and what is narrow beside it.
  pieces.sort((p, q) => q.d - p.d);
  let column = { z: 0, x: W, d: 0 };
  for (const { w, h, d, own, model } of pieces) {
    if (column.x + w > W) { column = { z: slices.length, x: 0, d }; for (let i = 0; i < d; i++) slices.push(new Uint8Array(4 * W * H)); }
    for (let c = 0; c < d; c++) for (let q = 0; q < h; q++) slices[column.z + c]!.set(own.subarray(4 * w * (q + h * c), 4 * w * (q + 1 + h * c)), 4 * (q * W + column.x));
    // Height runs along a slice, so standing further along it is as good as starting lower down.
    model.min = [model.min[0], model.min[1] - column.x * sharePitch, model.min[2]];
    model.z = column.z;
    column.x += w;
    models.push(model);
  }
  const data = new Uint8Array(4 * W * H * slices.length);
  slices.forEach((s, i) => data.set(s, 4 * W * H * i));
  return { keep: { sheets, size, slices: sheetSlices, boxes }, data, slices: slices.length, sheetSlices, models, planes: sheets.length, texels, rays: tools.reduce((n, t) => n + t.rays, 0) };
}
