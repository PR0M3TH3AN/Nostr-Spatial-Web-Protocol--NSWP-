// The light itself on a room's walls, floor and trim: what every fixed lamp gives there with its shadows, and what comes
// back from the other walls. Two small numbers for each two centimetres, in place of four lamps and a field of bounced
// light for each pixel. It takes the shares of room-share-bake.ts as they are, so a lamp that is switched or dimmed needs
// no ray: the page goes back to working out each lamp for as long as this takes.
import { H as high, W as wide } from "./probe-grid.js";
import { roomPitch, type RoomJob } from "./room-depth.js";
import { roomBounce, roomBoxes } from "./room-bounce.js";
import { roomOffset, roomStep } from "./room-support.js";
import { dilate, place, sharePitch, type ShareKeep } from "./room-share-bake.js";

/** Light is kept as a power, a few parts in a hundred to a step from dim to a wall right beside its lamp: `litLow` * (2 ** (`litSpan` * sample) - 1), up to 96. */
export const litSpan = 11, litLow = 96 / (2 ** litSpan - 1);
export type LitLamp = { at: [number, number, number]; range: number; rgb: [number, number, number]; /** Half a long bulb, along it. */ half?: [number, number, number] } | undefined;
export type LitJob = {
  lit: number;
  /** In the channels' order. None for a lamp that is off. */
  lamps: LitLamp[];
  /** The field of bounced light as the shader has it, and its middle. */
  flux: Uint8Array;
  origin: [number, number, number];
  /** One lamp whose brightness may change with every frame. `job` is the room's bounced light with this lamp out: the field holds no more than 1, so near a strong lamp its own part can't be had by itself. */
  blink?: { job: RoomJob; colors?: Uint32Array };
};
export type LitReply = { lit: number; data: Uint8Array; slices: number; ms: number; /** Of the bounced light on all walls, how much is the blinking lamp's. */ blink: number };

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * `fgRoomBounce` of room-radiance.ts for a face along an axis. Out: the root of the light, and how far this field counts here.
 * A probe knows one plane for each wall near it, so the end of a wall that stands behind this one cuts it off too, and leaves a dark
 * strip. `sees` tells how much of a probe is really in sight, 0 to 1, and is asked only where a wall takes something away.
 */
export function fieldAt(flux: Uint8Array, origin: readonly number[], p: readonly number[], dir: number, out: number[], sees?: (x: number, y: number, z: number) => number) {
  const axis = dir >> 1, sign = dir & 1 ? -1 : 1, offset = roomOffset / roomPitch, dims = [wide, high, wide];
  out[0] = out[1] = out[2] = out[3] = 0;
  const g = [0, 1, 2].map(k => (p[k]! - origin[k]!) / roomPitch + (k === axis ? sign * offset : 0) + dims[k]! * .5 - .5);
  if (g.some((v, k) => v < 0 || v >= dims[k]! - 1)) return;
  const cell = g.map(Math.floor), f = g.map((v, k) => v - cell[k]!), sum = [0, 0, 0, 0];
  for (let i = 0; i < 8; i++) {
    const o = [i & 1, i >> 1 & 1, i >> 2], x = cell[0]! + o[0]!, y = cell[1]! + o[1]!, z = cell[2]! + o[2]!;
    const at = (slab: number) => 4 * (x + wide * (y + high * (z + slab * wide))), b = at(6);
    const pos = flux[b]! + 256 * flux[b + 1]!, neg = flux[b + 2]! + 256 * flux[b + 3]!;
    let weight = 1, free = 1;
    for (let k = 0; k < 3; k++) {
      const delta = f[k]! - o[k]!, v = (delta - (k === axis ? sign * offset : 0)) * roomPitch;
      const reach = ((v < 0 ? neg : pos) >> 5 * k & 31) * roomStep;
      free *= 1 - Math.abs(delta);
      weight *= (1 - Math.abs(delta)) * smooth(0, .05, reach - Math.abs(v));
    }
    const from = at(dir);
    if (sees && weight < .98 * free && flux[from + 3]) weight = Math.max(weight, free * sees(origin[0]! + (x + .5 - wide * .5) * roomPitch, origin[1]! + (y + .5 - high * .5) * roomPitch, origin[2]! + (z + .5 - wide * .5) * roomPitch));
    if (weight <= 0) continue;
    for (let c = 0; c < 4; c++) sum[c]! += flux[from + c]! / 255 * weight;
  }
  let edge = 1 - smooth(4, 5.5, Math.max(Math.abs(g[0]! - 5.5), Math.abs(g[2]! - 5.5)));
  edge *= 1 - smooth(2.1, 2.5, Math.abs(g[1]! - 2.5));
  const root = Math.sqrt(smooth(0, .19, sum[3]!));
  for (let c = 0; c < 3; c++) out[c] = sum[c]! / Math.max(sum[3]!, .01) * root;
  out[3] = edge;
}

/** The lamps' light goes first, slice for slice as the sheets lie, then the bounced. */
export function composeLight(keep: ShareKeep, job: LitJob): LitReply {
  const began = performance.now(), [W, H] = keep.size, slices = Array.from({ length: 2 * keep.slices }, () => new Uint8Array(4 * W * H));
  const p = [0, 0, 0], back = [0, 0, 0, 0], rest = [0, 0, 0, 0], without = job.blink && roomBounce(job.blink.job, roomBoxes(keep.boxes, job.blink.colors));
  let all = 0, part = 0;
  // The field holds roots of light.
  const bright = (x: number[]) => .21 * x[0]! ** 2 + .72 * x[1]! ** 2 + .07 * x[2]! ** 2;
  let seed = 5;
  // Half a step of noise, so that a slow fade over a wall shows no bands.
  const shaken = (v: number) => { seed = seed * 16807 % 2147483647; return Math.max(0, Math.min(255, Math.floor(255 * v + seed / 2147483647))); };
  for (const s of keep.sheets) {
    const a = s.dir >> 1, u = (a + 1) % 3, v = (a + 2) % 3, sign = s.dir & 1 ? -1 : 1;
    const direct = new Uint8Array(4 * s.w * s.h), bounced = new Uint8Array(4 * s.w * s.h);
    for (let j = 0, k = 0; j < s.h; j++) for (let i = 0; i < s.w; i++, k++) {
      if (!s.open[k]) continue;
      p[a] = s.offsets[s.open[k]! - 1]!; p[u] = (s.u0 + i + .5) * sharePitch; p[v] = (s.v0 + j + .5) * sharePitch;
      let r = 0, g = 0, b = 0;
      job.lamps.forEach((l, channel) => {
        const share = s.data[4 * k + channel]!;
        if (!l || !share) return;
        let e = 0;
        const n = l.half ? 8 : 1;
        for (let m = 0; m < n; m++) {
          const at = l.half ? l.at.map((v, c) => v + l.half![c]! * ((2 * m + 1) / n - 1)) : l.at;
          const toward = (at[a]! - p[a]!) * sign, d = Math.hypot(at[0]! - p[0]!, at[1]! - p[1]!, at[2]! - p[2]!);
          if (toward > 0 && d < l.range) e += share / 255 / n * toward / d / Math.max(d * d, .01) * (1 - (d / l.range) ** 4) ** 2;
        }
        if (!e) return;
        r += e * l.rgb[0]; g += e * l.rgb[1]; b += e * l.rgb[2];
      });
      direct[4 * k] = shaken(Math.log2(1 + r / litLow) / litSpan); direct[4 * k + 1] = shaken(Math.log2(1 + g / litLow) / litSpan); direct[4 * k + 2] = shaken(Math.log2(1 + b / litLow) / litSpan);
      fieldAt(job.flux, job.origin, p, s.dir, back);
      if (without) {
        // The one number left beside the lamps' colour.
        fieldAt(without, job.origin, p, s.dir, rest);
        const total = bright(back), mine = Math.max(0, total - bright(rest));
        all += total; part += mine;
        direct[4 * k + 3] = total ? Math.round(255 * mine / total) : 0;
      }
      bounced[4 * k] = shaken(back[0]!); bounced[4 * k + 1] = shaken(back[1]!); bounced[4 * k + 2] = shaken(back[2]!); bounced[4 * k + 3] = Math.round(255 * back[3]!);
    }
    dilate(direct, s.open, s.w, s.h); dilate(bounced, s.open, s.w, s.h);
    place(s, direct, W, H, slices, -1); place(s, bounced, W, H, slices, keep.slices - 1);
  }
  const data = new Uint8Array(4 * W * H * slices.length);
  slices.forEach((x, i) => data.set(x, 4 * W * H * i));
  return { lit: job.lit, data, slices: slices.length, blink: all ? part / all : 0, ms: Math.round(performance.now() - began) };
}
