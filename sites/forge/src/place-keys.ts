// What the light of one room is made of, as a short key. Move a lamp or a wall, and the key of its own room changes, and of those
// that its light gets into, through a door or a window. All the others keep theirs, and their light. For the bake and its check.
import { boxTracer, type ShareShapes } from "./room-share-bake.js";
import { roomBoxes } from "./room-bounce.js";
import { roomStride } from "./room-depth.js";
import type { PlaceJob, PlaceLamp } from "./place-bake.js";

/** Its own walls, and how far beyond its box a door's step reaches: from there light still comes in by way of a floor or a frame. */
const skin = .4, step = .5, porch = 1;
type Span = { lo: number[]; hi: number[] };

/** For each room the lamps that get into it, straight or by one turn at a door. The bake may count a little more light than that: what comes around two corners. */
export function reaching(job: Pick<PlaceJob, "boxes" | "rooms" | "lamps" | "shell">): number[][] {
  const blocked = boxTracer(roomBoxes(job.boxes).concat(job.shell ? roomBoxes(job.shell.boxes) : [])), clear = (a: readonly number[], b: readonly number[]) => { const d = b.map((v, k) => v - a[k]!), far = Math.hypot(...d); return far < .02 || !blocked(a[0]!, a[1]!, a[2]!, d[0]! / far, d[1]! / far, d[2]! / far, far - .01); };
  return job.rooms.map(({ min, max }) => {
    const inside: number[][] = [], n = min.map((v, k) => Math.max(1, Math.ceil((max[k]! - v) / step))), size = min.map((v, k) => (max[k]! - v) / n[k]!), out = Math.ceil(porch / step);
    const doorstep: number[][] = [];
    for (let x = -out; x < n[0]! + out; x++) for (let y = 0; y < n[1]!; y++) for (let z = -out; z < n[2]! + out; z++) {
      const p = [x, y, z].map((v, k) => min[k]! + (v + .5) * size[k]!), home = p.map((v, k) => Math.min(max[k]! - .2, Math.max(min[k]! + .2, v)));
      if (x >= 0 && z >= 0 && x < n[0]! && z < n[2]!) inside.push(p);
      else if (clear(home, p)) doorstep.push(p);
    }
    const points = [...inside, ...doorstep];
    return job.lamps.flatMap((l, i) => {
      if (l.sun) return points.some(p => !blocked(p[0]!, p[1]!, p[2]!, l.at[0], l.at[1], l.at[2], 80)) ? [i] : [];
      const { half } = l, bulbs = half ? [l.at, l.at.map((v, k) => v + half[k]!), l.at.map((v, k) => v - half[k]!)] : [l.at];
      return points.some(p => Math.hypot(...p.map((v, k) => v - l.at[k]!)) < l.range && bulbs.some(b => clear(b, p))) ? [i] : [];
    });
  });
}

/** One for each room, in their order. */
export function roomKeys(job: PlaceJob): string[] {
  const { boxes, colors, structureCount, shapes, shell, lamps, rooms } = job, reach = reaching(job);
  const spansOf = (boxes: Float32Array) => Array.from({ length: boxes.length / roomStride }, (_, i): Span => {
    const b = boxes.subarray(i * roomStride, (i + 1) * roomStride), c = Math.abs(b[6]!), s = Math.abs(b[7]!), r = [c * b[3]! + s * b[5]!, b[4]!, s * b[3]! + c * b[5]!];
    return { lo: r.map((v, k) => b[k]! - v), hi: r.map((v, k) => b[k]! + v) };
  });
  const spans = spansOf(boxes), outer = shell && spansOf(shell.boxes), pieces = trianglesOf(shapes);
  return rooms.map((room, index) => {
    const own = reach[index]!.map(i => lamps[i]!), hulls: Span[] = [{ lo: room.min.map(v => v - skin), hi: room.max.map(v => v + skin) }];
    // Whatever stands between a lamp and the room.
    for (const l of own) if (!l.sun) hulls.push({ lo: room.min.map((v, k) => Math.min(v, l.at[k]!) - .05), hi: room.max.map((v, k) => Math.max(v, l.at[k]!) + .05) });
    const sun = own.find(l => l.sun), counts = (b: Span) => hulls.some(h => h.lo.every((v, k) => b.hi[k]! >= v && b.lo[k]! <= h.hi[k]!)) || !!sun && shades(b, room, sun);
    let a = 5381, z = 52711;
    const add = (v: number) => { a = Math.imul(a, 33) ^ v; z = Math.imul(z, 37) ^ v; }, mm = (v: number) => add(Math.round(v * 500));
    // The order in which things were set up says nothing: sums of each row's own number don't depend on it.
    let rows = 0, sum = 0, mix = 0;
    const row = (from: ArrayLike<number>, at: number, stride: number, more: number) => {
      let h = 17;
      for (let k = 0; k < stride; k++) h = Math.imul(h, 31) + Math.round(from[at + k]! * 200) | 0;
      h = Math.imul(h, 31) + more | 0;
      rows++; sum = sum + h | 0; mix = mix + Math.imul(h, h ^ 0x9e3779b9) | 0;
    };
    spans.forEach((s, i) => { if (counts(s)) row(boxes, i * roomStride, roomStride, i < structureCount ? colors[i]! : 1); });
    outer?.forEach((s, i) => { if (counts(s)) row(shell!.boxes, i * roomStride, roomStride, shell!.colors[i]!); });
    for (const { span, from, to } of pieces) if (counts(span)) for (let t = from; t < to; t++) row(shapes.triangles, 9 * t, 9, 2);
    add(rows); add(sum); add(mix);
    room.min.forEach(mm); room.max.forEach(mm); mm(room.pitch); mm(room.step ?? 0); add(room.around ? 1 : 0);
    if (job.sky) for (const c of [job.sky.horizon, job.sky.zenith, job.sky.soil]) c.forEach(mm);
    for (const l of own) { l.at.forEach(mm); mm(l.sun ? 0 : l.range); l.rgb.forEach(mm); l.power.forEach(mm); l.half?.forEach(mm); if (l.cone) { l.cone.way.forEach(mm); mm(l.cone.inner); mm(l.cone.outer); } }
    return (a >>> 0).toString(16).padStart(8, "0") + (z >>> 0).toString(16).padStart(8, "0");
  });
}
function trianglesOf({ triangles, starts }: ShareShapes) {
  return starts.map((from, i) => {
    const to = starts[i + 1] ?? triangles.length / 9, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let t = 9 * from; t < 9 * to; t++) { const k = t % 3, v = triangles[t]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
    return { span: { lo, hi }, from, to };
  });
}
/** Whether a thing stands somewhere between a room and the sun: the room's box, moved along to it. */
function shades(b: Span, room: { min: readonly number[]; max: readonly number[] }, sun: PlaceLamp) {
  let near = 0, far = 80;
  for (let k = 0; k < 3; k++) {
    const lo = b.lo[k]! - room.max[k]!, hi = b.hi[k]! - room.min[k]!, d = sun.at[k]!;
    if (Math.abs(d) < 1e-6) { if (lo > 0 || hi < 0) return false; continue; }
    near = Math.max(near, Math.min(lo / d, hi / d)); far = Math.min(far, Math.max(lo / d, hi / d));
  }
  return near <= far;
}
