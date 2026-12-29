import type { Paint } from "./catalog.js";
import { layerShares, lookOf, swatchOf, type GroundLayer } from "./terrain-rules.js";
import type { LandShape } from "./terrain-editor.js";

const hash = (x: number, y: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y + 57, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise that repeats every `wrap` cells. */
function noise(x: number, y: number, wrap: number) {
  const i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j),
    at = (a: number, b: number) => hash(((a % wrap) + wrap) % wrap, ((b % wrap) + wrap) % wrap);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
const picture = (w: number, h: number, colour: (x: number, y: number) => readonly number[], into = document.createElement("canvas")) => {
  into.width = w;
  into.height = h;
  const g = into.getContext("2d");
  if (!g) return into;
  const pic = g.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = colour(x, y), k = 4 * (x + y * w);
      pic.data[k] = c[0]!;
      pic.data[k + 1] = c[1]!;
      pic.data[k + 2] = c[2]!;
      pic.data[k + 3] = 255;
    }
  g.putImageData(pic, 0, 0);
  return into;
};
const bytes = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

const kept = new Map<string, HTMLCanvasElement>();
/** A small picture of a material: its colour with the grain the ground gives it. Made once for each colour and size. */
export function materialPicture(p: Paint, l: Pick<GroundLayer, "material" | "color">, size = 40) {
  const flat = swatchOf(p, l), key = l.material + flat + "/" + size, old = kept.get(key);
  if (old) return old;
  const { grain: g } = lookOf(p, l), rgb = bytes(flat), n = 40 / size;
  const made = picture(size, size, (px, py) => {
    const x = px * n, y = py * n, broad = noise(x / 5, y / 5, 8) - 0.5, fine = noise(x / 1.6, y / 1.6, 25) - 0.5,
      crack = Math.max(0, 1 - Math.abs(noise(x / 8 + 3, y / 5, 8) - 0.5) * 14),
      band = Math.sin((y + 5 * broad) * 0.95), ripple = Math.sin((y + x * 0.35 + 4 * broad) * 1.15);
    const v = 1 + 0.75 * (g.turf ?? 0) * broad + (0.45 * (g.turf ?? 0) + 0.7 * (g.grit ?? 0) + 0.8 * (g.chip ?? 0) + 0.7 * (g.grain ?? 0)) * fine -
      0.55 * (g.cracks ?? 0) * crack + 0.5 * (g.beds ?? 0) * band + 0.13 * (g.ripples ?? 0) * ripple - 0.7 * (g.ridges ?? 0) * Math.max(0, broad);
    return rgb.map((c) => Math.max(0, Math.min(255, c * v)));
  });
  if (kept.size > 200) kept.clear();
  kept.set(key, made);
  return made;
}

/** A copy that can stand in a page more than once. */
export function copyPicture(from: HTMLCanvasElement) {
  const c = document.createElement("canvas");
  c.width = from.width;
  c.height = from.height;
  c.getContext("2d")?.drawImage(from, 0, 0);
  return c;
}

/**
 * Slope across, height up: what lies at each, dimmed where this land has no such ground. `low` and `high` are the heights
 * at its edges, in mm. Small on purpose, and stretched by the page: it is drawn again while a handle moves.
 */
export function layersPicture(p: Paint, list: readonly GroundLayer[], low: number, high: number, land?: LandShape, w = 90, h = 56, into?: HTMLCanvasElement) {
  const colours = list.map((l) => bytes(swatchOf(p, l)));
  const here = (x: number, y: number) => {
    if (!land) return 1;
    // Spread each cell a little, so that the shape reads as ground and not as squares.
    const s = (x / w) * land.slopes - 0.5, u = ((y - land.low) / (land.high - land.low || 1)) * land.heights - 0.5;
    let v = 0;
    for (let b = Math.floor(u) - 1; b <= Math.floor(u) + 2; b++)
      for (let a = Math.floor(s) - 1; a <= Math.floor(s) + 2; a++) {
        if (a < 0 || b < 0 || a >= land.slopes || b >= land.heights) continue;
        v += land.cells[a + b * land.slopes]! * Math.max(0, 1 - Math.hypot(a - s, b - u) / 2.2);
      }
    return Math.min(1, v * 4000);
  };
  return picture(w, h, (x, y) => {
    const height = high - ((y + 0.5) / h) * (high - low), shares = layerShares(list, ((x + 0.5) / w) * 90, height), out = [0, 0, 0];
    shares.forEach((s, i) => { if (s) for (let k = 0; k < 3; k++) out[k]! += s * colours[i]![k]!; });
    const light = 0.42 + 0.58 * here(x + 0.5, height);
    return out.map((c) => c * light + 14 * (1 - light));
  }, into);
}
