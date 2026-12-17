import { textures, type FinishLayer, type Noise, type Stop, type PaintLayer } from "./environment.js";

// One repeating 4 m square. RGBA = premultiplied linear color and coverage,
// then height, roughness, specular and sky reflection. No baked pixels in saves.
export const side = 128;
export function source(pattern: Noise[0] = 4, seed = 0): Noise {
  return [pattern, 100, seed, 50, 0, 0, 25];
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, t: number) => a + t * (b - a);
const smooth = (t: number) => t * t * (3 - 2 * t);
const fract = (t: number) => t - Math.floor(t);
function hash(i: number, j: number, s: number) {
  let n = Math.imul(i, 0x1f1f1f1f) ^ Math.imul(j, 0x45d9f3b) ^ Math.imul(s, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, seed: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j);
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), u), mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v);
}
export function sampler([pattern, size, seed, contrast, warp, angle, fine]: Noise) {
  const kind = textures[pattern],
    cos = (Math.cos((angle * Math.PI) / 180) * 400) / size,
    sin = (Math.sin((angle * Math.PI) / 180) * 400) / size;
  function field(u: number, v: number) {
    let x = u * cos - v * sin + seed * 0.137,
      y = u * sin + v * cos + seed * 0.31;
    const a = noise(x, y, seed),
      b = noise(x * 2.1, y * 2.1, seed + 19);
    x += (a - 0.5) * warp * 0.028;
    y += (b - 0.5) * warp * 0.028;
    const r = noise(x * 1.33, y * 1.33, seed + 8),
      g = noise(x * 4.1, y * 4.1, seed + 55);
    const q = r * 0.76 + g * 0.24;
    let f = q;
    switch (kind) {
      case "grain":
        f = noise(x * 11, y * 11, seed);
        break;
      case "veins":
        f = smooth(clamp((Math.abs(q - 0.5) - 0.012) * 14));
        break;
      case "strata":
        f = 0.5 + 0.48 * Math.sin(y * 12 + q * 4 + g * 0.8);
        break;
      case "scales":
        f = 1 - smooth(clamp((Math.hypot(fract(x * 3 + Math.floor(3 * y) * 0.5) - 0.5, fract(y * 3) - 0.5) - 0.35) * 6));
        break;
      case "turbulence":
        f = Math.abs(r - 0.5) * 1.55 + Math.abs(g - 0.5) * 0.65;
        break;
      case "marble":
        f = 0.5 + 0.49 * Math.sin(x * 5 + a * 10 + q * 7);
        break;
      case "brick": {
        const row = Math.floor(y * 4);
        const joint = Math.max(2 * Math.abs(fract(x * 2 + .5 * row) - .5) - .5, Math.abs(fract(y * 4) - .5));
        f = smooth(clamp((.47 - joint) * 18)) * (.7 + .23 * hash(Math.floor(x * 2 + .5 * row), row, seed) + .07*g);
        break;
      }
      case "planks": {
        const board = Math.floor(y * 4);
        const offset = hash(0,board,seed);
        const cut = Math.min(.5 - Math.abs(fract(y * 4) - .5), 4 * (.5 - Math.abs(fract(x + offset) - .5)));
        f = smooth(clamp(cut*16)) * (.5 + .22*offset + .19*Math.sin(y*76 + q*5 + 20*offset) + .08*g);
        break;
      }
      case "wood":
        f = 0.5 + 0.47 * Math.sin(Math.hypot(x, y * 0.26) * 21 + q * 6);
        break;
      case "cells": {
        const i = Math.floor(x * 2),
          j = Math.floor(y * 2);
        let dist = 2;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const px = i + dx,
              py = j + dz;
            dist = Math.min(dist, (x * 2 - px - hash(px, py, seed)) ** 2 + (y * 2 - py - hash(px, py, seed + 23)) ** 2);
          }
        f = Math.sqrt(dist);
        break;
      }
      case "ridged":
        f = 1 - Math.abs(q - 0.5) * 2.6;
        break;
    }
    if (fine) f += (noise(x * 14, y * 14, seed + 3) - 0.5) * fine * 0.008;
    return clamp(0.5 + ((f - 0.5) * contrast) / 50);
  }
  // Blend opposite borders in a narrow strip for arbitrary angles and sizes.
  return (x: number, y: number) => {
    const u = fract(x),
      v = fract(y);
    const row = (v: number) => (u <= 0.84 ? field(u, v) : mix(field(u, v), field(u - 1, v), smooth((u - 0.84) / 0.16)));
    return v <= 0.84 ? row(v) : mix(row(v), row(v - 1), smooth((v - 0.84) / 0.16));
  };
}
const linear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4));
function component(color: number, c: number) {
  return linear[(color >> ((2 - c) * 8)) & 255];
}
export function gradient(ramp: Stop[], t: number, c: number) {
  let i = 1;
  while (i < ramp.length - 1 && t * 100 > ramp[i][0]) i++;
  const [a, lo] = ramp[i - 1],
    [b, hi] = ramp[i];
  return mix(component(lo, c), component(hi, c), clamp((100 * t - a) / (b - a)));
}
export function blend(a: number, b: number, mode: PaintLayer["blend"]) {
  switch (mode) {
    case "Multiply":
      return a * b;
    case "Screen":
      return 1 - (1 - a) * (1 - b);
    case "Overlay":
      return a < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b);
    default:
      return b;
  }
}
export function maskWeight(m: NonNullable<PaintLayer["mask"]>, value: number) {
  const d = 100 * value - m[1];
  const w = m[2] ? smooth(clamp(0.5 + d / m[2])) : +(d >= 0);
  return m[3] ? 1 - w : w;
}
export function bake(f: FinishLayer, n = side) {
  const out = new Uint8Array(n * n * 8);
  bakeRows(f, out, 0, n, n);
  return out;
}
// A worker renders the whole tile at once. When workers are unavailable,
// use identical pixel coordinates and yield between short strips.
export function bakeRows(f: FinishLayer, out: Uint8Array, start: number, rows: number, n = side) {
  const offset = 4 * n * n,
    first = start * n * 4;
  const maps = new Map<string, Float32Array>();
  function raster(src: Noise) {
    const key = src.join(",");
    let data = maps.get(key);
    if (!data) {
      const sample = sampler(src);
      data = new Float32Array(n * rows);
      for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) data[x + y * n] = sample((x + 0.5) / n, (start + y + 0.5) / n);
      maps.set(key, data);
    }
    return data;
  }
  const initial = [(f.bump ?? 20) / 100, (f.rough ?? 68) / 100, (f.shine ?? 12) / 100, (f.reflect ?? 0) / 100];
  for (let i = first; i < first + rows * n * 4; i += 4)
    for (let c = 0; c < 4; c++) out[offset + i + c] = Math.round(255 * (c === 0 ? 0.5 : initial[c]));
  const base = [0, 1, 2].map((c) => component(f.color ?? 0x808080, c));
  for (const l of f.layers ?? []) {
    if (l.off || !l.opacity) continue;
    const source = raster(l.noise),
      mask = l.mask,
      gate = mask && raster(mask[0]);
    const channels = [l.bump, l.rough, l.shine, l.reflect].map(
      (a) => a && { field: raster(a[0]), lo: a[1] / 100, hi: a[2] / 100 },
    );
    for (let j = 0; j < n * rows; j++) {
      const i = first + j * 4,
        m = source[j];
      let t = l.opacity / 100;
      if (mask && gate) t *= maskWeight(mask, gate[j]);
      if (!t) continue;
      const a = out[i + 3] / 255;
      for (let c = 0; c < 3; c++) {
        const below = out[i + c] / 255;
        const value = blend(below + (1 - a) * base[c], gradient(l.ramp, m, c), l.blend);
        out[i + c] = Math.round(255 * mix(below, value, t));
      }
      out[i + 3] = Math.round(255 * mix(a, 1, t));
      for (let c = 0; c < 4; c++) {
        const ch = channels[c];
        if (!ch && c > 0) continue;
        const value = ch ? mix(ch.lo, ch.hi, ch.field[j]) : 0.5 + (m - 0.5) * initial[0];
        out[offset + i + c] = Math.round(mix(out[offset + i + c], value * 255, t));
      }
    }
  }
}
