import * as T from "three";
import { mix, shape, stream } from "./plant-recipe.js";
import type { Growth } from "./growth.js";

// A mountain spruce: a slim cone of thin, ragged layers that hang, with sky between them, thin dead twigs lower down, and
// a bare foot of rough bark. Every branch is a folded sheet with a needle spray on it, never a solid cone.

const V = T.Vector3, SIZE = 1024, HALF = SIZE / 2;
/** Parts of the picture, as shares of it: the full spray, the thin one, the dead twigs and the bark. */
const parts = { full: [0, 0, 0.5, 0.5], thin: [0, 0.5, 0.25, 0.5], dead: [0.25, 0.5, 0.25, 0.5], bark: [0.5, 0, 0.5, 1] } as const;

/** Noise that meets itself at the edges: `nx` by `ny` cells over the whole patch. */
function noise(nx: number, ny: number, roll: () => number) {
  const at = Float32Array.from({ length: nx * ny }, roll), ease = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * nx, y = (((v % 1) + 1) % 1) * ny, i = Math.floor(x) % nx, j = Math.floor(y) % ny, a = ease(x - Math.floor(x)), b = ease(y - Math.floor(y)), k = (i + 1) % nx, l = (j + 1) % ny;
    return mix(mix(at[i + j * nx], at[k + j * nx], a), mix(at[i + l * nx], at[k + l * nx], a), b);
  };
}
/** The distance to the nearest edge between the cells of an uneven net that meets itself, and a number for the cell. */
function plates(nx: number, ny: number, roll: () => number, level: number) {
  const seeds = Float32Array.from({ length: nx * ny * 3 }, roll);
  return (px: number, py: number): [number, number] => {
    const cx = Math.floor(px), cy = Math.floor(py);
    let first = 9, second = 9, own = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = ((((cx + i) % nx) + nx) % nx + ((((cy + j) % ny) + ny) % ny) * nx) * 3, d = Math.abs(cx + i + 0.1 + 0.8 * seeds[q] - px) + Math.abs(cy + j + 0.1 + 0.8 * seeds[q + 1] - py) * level;
      if (d < first) { second = first; first = d; own = seeds[q + 2]; } else if (d < second) second = d;
    }
    return [second - first, own];
  };
}
/** Bark: long rough ridges with deep cracks between them, each broken into small flakes. Its sides meet, and so do its top and foot. */
function bark(data: Uint8Array, roll: () => number) {
  const w = HALF, h = SIZE, height = new Float32Array(w * h), shade = new Float32Array(w * h);
  const ridge = plates(11, 7, roll, 0.45), flake = plates(30, 34, roll, 0.7), bend = noise(5, 7, roll), kink = noise(22, 30, roll), rough = noise(90, 110, roll), grain = noise(170, 60, roll), broad = noise(4, 6, roll);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, du = 0.05 * (bend(u, v) - 0.5) + 0.02 * (kink(u, v) - 0.5), dv = 0.05 * (bend(u + 0.4, v) - 0.5) + 0.02 * (kink(u + 0.5, v) - 0.5), small = 0.006 * (rough(u, v) - 0.5);
    const [gap, own] = ridge((u + du + small) * 11, (v + dv) * 7), [crack, piece] = flake((u + du * 0.6 + small) * 30, (v + dv * 0.7 + small) * 34);
    const q = x + y * w, deep = Math.min(1, gap / 0.4) ** 0.7;
    height[q] = deep * (0.62 + 0.16 * Math.min(1, crack / 0.3) + 0.2 * piece) + 0.12 * rough(u, v) + 0.1 * grain(u, v);
    shade[q] = 0.8 + 0.12 * own + 0.16 * (piece - 0.5) + 0.34 * (broad(u, v) - 0.5);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Lit a little from above and one side, so the ridges stand out also where the sun doesn't reach.
    const q = x + y * w, slope = height[q] - height[((x + 2) % w) + y * w] + 0.9 * (height[q] - height[x + ((y + 2) % h) * w]), deep = Math.min(1, height[q] / 0.95);
    const light = Math.max(0.1, (0.2 + 0.8 * deep ** 1.3) * shade[q] * (1 - 1.1 * slope)) * 205, o = (x + HALF + y * SIZE) * 4;
    // Cracks are redder than the grey ridges.
    data[o] = Math.min(255, light * mix(1.14, 1, deep)); data[o + 1] = Math.min(255, light * mix(0.92, 1, deep)); data[o + 2] = Math.min(255, light * mix(0.78, 1.02, deep)); data[o + 3] = 255;
  }
}
/**
 * Beside the trunk the picture alone would be soft. So bark takes itself again, five times as fine, and stands out by its
 * own light and dark. Both even out by themselves further off.
 */
export const roughBark = (shader: { fragmentShader: string }) => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
    float barkHigh = 0.;
    if (vMapUv.x > .5) {
      vec2 fineAt = vec2(.502 + .496 * fract(vMapUv.x * 10.), vMapUv.y * 5.);
      float fine = textureGrad(map, fineAt, dFdx(vMapUv) * 5., dFdy(vMapUv) * 5.).g;
      barkHigh = sampledDiffuseColor.g + .3 * fine;
      diffuseColor.rgb *= .45 + 1.1 * fine;
    }`).replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
    if (vMapUv.x > .5) {
      vec3 barkX = dFdx(-vViewPosition), barkY = dFdy(-vViewPosition), sideX = cross(barkY, normal), sideY = cross(normal, barkX);
      float flat2 = dot(barkX, sideX), size = length(barkX) + length(barkY);
      // As deep as a crack is, but never steeper than the pixels can show.
      vec2 rise = clamp(vec2(dFdx(barkHigh), dFdy(barkHigh)) * .035, -size, size);
      normal = normalize(abs(flat2) * normal - sign(flat2) * (rise.x * sideX + rise.y * sideY));
    }`);
};
/** The picture for every evergreen: sprays and twigs with nothing between them, and bark. */
export function evergreenAtlas() {
  const data = new Uint8Array(SIZE * SIZE * 4), roll = stream(29);
  let left = 0, foot = 0, wide = HALF, tall = HALF;
  const dot = (x: number, y: number, r: number, g: number, b: number) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 2 || x >= wide - 2 || y < 0 || y >= tall - 2) return;
    const o = (left + x + (foot + y) * SIZE) * 4; data[o] = Math.min(255, r); data[o + 1] = Math.min(255, g); data[o + 2] = Math.min(255, b); data[o + 3] = 255;
  };
  const line = (x: number, y: number, dx: number, dy: number, thick: number, thin: number, tone: (s: number) => [number, number, number]) => {
    const long = Math.hypot(dx, dy) || 1, nx = -dy / long, ny = dx / long;
    for (let i = 0; i <= long; i += 0.5) {
      const s = i / long, half = mix(thick, thin, s) / 2, [r, g, b] = tone(s);
      for (let k = -half; k <= half; k += 0.5) dot(x + dx * s + nx * k, y + dy * s + ny * k, r, g, b);
    }
  };
  // The picture is multiplied with a green, so wood is what a green turns brown: more red and blue than green.
  const wood = (light: number) => (): [number, number, number] => [150 * light, 84 * light, 120 * light];
  /** Needles on both sides of a twig, short and close, leaning to its tip. The young ones at the end are lighter. */
  const needled = (x: number, y: number, dx: number, dy: number, needle: number, light: number) => {
    const long = Math.hypot(dx, dy), way = Math.atan2(dy, dx);
    for (let i = 0; i < long; i += 1.15) {
      const s = i / long;
      for (const side of [-1, 1]) {
        const a = way + side * mix(0.95, 0.4, s) + 0.3 * (roll() - 0.5), n = needle * (0.7 + 0.5 * roll()) * Math.min(1, 1.5 * (1 - s) + 0.35), tone = light * mix(0.62, 1.12, s) * (0.72 + 0.5 * roll());
        line(x + dx * s, y + dy * s, Math.cos(a) * n, Math.sin(a) * n, 2.3, 1, (t) => { const v = tone * mix(0.72, 1.1, t); return [v * 0.95, v, v * 0.88]; });
      }
    }
    line(x, y, dx, dy, 1.7, 0.8, wood(0.72));
  };
  const spray = (twigs: number, reach: number, needle: number, gap: number) => {
    const middle = wide / 2, h = tall - 26, bow = (t: number) => middle + 5 * Math.sin(t * 5);
    for (let layer = 0; layer < 2; layer++) for (let j = 0; j < twigs; j++) for (const side of [-1, 1]) {
      const t = (j + 0.25 + (side > 0 ? 0.5 : 0) + 0.3 * (roll() - 0.5)) / twigs;
      if (roll() < gap) continue;
      // Longest a third of the way out. The outer twigs lean more to the tip.
      const long = reach * Math.min(1, 0.3 + 2.5 * t) * Math.min(1, 0.16 + 1.35 * (1 - t)) * (0.72 + 0.34 * roll()), a = mix(0.32, 0.95, t) + 0.16 * (roll() - 0.5), dx = side * Math.cos(a) * long, dy = Math.min(h - t * h, Math.sin(a) * long), light = (layer ? 205 : 128) * (0.86 + 0.24 * roll());
      const x = bow(t), y = t * h;
      needled(x, y, dx, dy, needle, light);
      // Side twigs of its own, so the edge is ragged and not a comb.
      for (let k = 0; k < long / 34; k++) {
        const s = 0.28 + (0.62 * (k + roll())) / (long / 34), turn = Math.atan2(dy, dx) + (k % 2 ? 1 : -1) * (0.55 + 0.25 * roll()), part = long * 0.34 * (1 - 0.55 * s) * (0.7 + 0.5 * roll());
        needled(x + dx * s, y + dy * s, Math.cos(turn) * part, Math.sin(turn) * part, needle * 0.85, light * 1.05);
      }
    }
    needled(bow(0.7), 0.7 * h, bow(1) - bow(0.7), 0.3 * h, needle, 210);
    for (let y = 0; y < h * 0.96; y += 0.5) { const t = y / h, half = mix(3.6, 1, t); for (let k = -half; k <= half; k += 0.5) dot(bow(t) + k, y, ...wood(1 - 0.12 * Math.abs(k))()); }
  };
  const place = ([u, v, w, h]: readonly number[]) => { left = u * SIZE; foot = v * SIZE; wide = w * SIZE; tall = h * SIZE; };
  place(parts.full); spray(15, 262, 15, 0.05);
  place(parts.thin); spray(12, 124, 13, 0.24);
  place(parts.dead);
  const twig = (x: number, y: number, way: number, long: number, thick: number, deep: number) => {
    let a = way;
    const steps = Math.max(2, Math.round(long / 22));
    for (let i = 0; i < steps; i++) {
      const part = long / steps, s = i / steps, light = 150 + 60 * roll();
      line(x, y, Math.cos(a) * part, Math.sin(a) * part, thick * (1 - 0.8 * s), thick * (1 - 0.8 * (s + 1 / steps)), () => [light, light * 0.97, light * 0.92]);
      x += Math.cos(a) * part; y += Math.sin(a) * part;
      if (deep && i) for (const side of [-1, 1]) if (roll() < 0.72) twig(x, y, a + side * (0.55 + 0.4 * roll()), long * (0.44 - 0.2 * s) * (0.6 + 0.6 * roll()), Math.max(2, thick * 0.5), deep - 1);
      a += 0.3 * (roll() - 0.5);
    }
  };
  twig(wide / 2, 0, Math.PI / 2, tall - 40, 7, 2);
  bark(data, roll);
  // Empty points take the colour of what is beside them, or the smaller copies would get dark edges.
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < HALF; x++) { const o = (x + y * SIZE) * 4; if (!data[o + 3]) { const twigs = y >= HALF && x >= HALF / 2; data[o] = twigs ? 170 : 128; data[o + 1] = twigs ? 164 : 134; data[o + 2] = twigs ? 156 : 118; } }
  const t = new T.DataTexture(data, SIZE, SIZE);
  t.mipmaps = smaller(data); t.generateMipmaps = false;
  t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** The picture at half the size, a quarter and so on. Needles are thin, so theirs stay fuller, or a tree would go bald with distance. */
function smaller(data: Uint8Array) {
  const all = [{ data, width: SIZE, height: SIZE }];
  for (let last = all[0]; last.width > 1; all.push(last)) {
    const w = last.width >> 1, next = new Uint8Array(w * w * 4), from = last.data, down = last.width * 4;
    for (let y = 0, o = 0; y < w; y++) for (let x = 0, i = y * 2 * down; x < w; x++, o += 4, i += 8) for (let n = 0; n < 4; n++) {
      const sum = from[i + n] + from[i + 4 + n] + from[i + down + n] + from[i + down + 4 + n];
      next[o + n] = n < 3 || x >= w / 2 ? (sum + 2) >> 2 : Math.min(255, (sum * 1.12) / 4);
    }
    last = { data: next, width: w, height: w };
  }
  return all;
}

const HEIGHT = 5.35;
/** One evergreen in the first trees' own units: 5.35 high, which is 29 metres for a real one. */
export function evergreen(form?: Growth) {
  const seed = form?.seed ?? 359, density = (form?.density ?? 4) / 4, roll = stream(seed), { put, index, done } = shape();
  const spin = ((form?.twist ?? 0) * Math.PI) / 180, way = roll() * 6.283, wave = 0.05 + 0.07 * roll(), phase = roll() * 6.283;
  const stem = (y: number) => { const s = wave * Math.sin((y / HEIGHT) * 4.2 + phase) - wave * Math.sin(phase); return new V(Math.cos(way) * s, y, Math.sin(way) * s); };
  const thick = (y: number) => 0.086 * (1 - Math.max(0, y) / (HEIGHT + 0.12)) ** 0.82 + 0.006;
  const sway = (y: number) => Math.max(0, y / HEIGHT) ** 2 * 0.5;
  const tone = new T.Color(0xb39c85), roots = Math.min(1.8, (form?.roots ?? 0) / 100), [bu, , bw] = parts.bark;
  /** A stretch of trunk with its rings closest at its foot. The first ring is deep in the ground, for a tree on a slope. */
  const tube = (from: number, to: number, sides: number, rings: number, close: number) => {
    for (let i = 0; i <= rings; i++) {
      const y = i || from ? mix(from, to, (i / rings) ** close) : -0.3, at = stem(Math.max(0, y)), t = Math.max(0, y) / HEIGHT; at.y = y;
      for (let j = 0; j <= sides; j++) {
        // It swells into roots at the foot, and is a little uneven all the way.
        const a = (j / sides) * 2 * Math.PI, lobe = 0.5 + 0.5 * Math.cos(a * 5 + phase + 0.5 * Math.sin(a * 2)), swell = Math.exp(-Math.max(0, y) * 6) * (0.2 + (0.75 + 2.6 * roots) * lobe ** 2), lump = 0.05 * Math.sin(a * 3 + y * 7 + phase) + 0.035 * Math.sin(a * 4 - y * 13);
        const n = new V(Math.cos(a), 0.05 + swell * 0.5, Math.sin(a)).normalize(), r = thick(y) * (1 + swell + lump);
        const id = put(new V(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r), n, tone, mix(0.62, 1, Math.min(1, 0.3 + y * 1.4)) * mix(1, 0.72, t), bu + bw * (0.002 + (0.996 * j) / sides), y / 1.5, sway(y));
        if (i && j) index.push(id - sides - 2, id - 1, id - sides - 1, id - sides - 1, id - 1, id);
      }
    }
  };
  // Most of the trunk's shape is where one stands beside it.
  tube(0, 1.1, 20, 12, 1.6); tube(1.1, HEIGHT - 0.12, 8, 7, 1);
  /** How much of its rectangle a spray fills, from the trunk to its tip. The sheet is cut to it, since empty points cost as much to draw as needles. */
  const outline = (t: number) => Math.min(1, mix(0.4, 2.2, t), mix(2.2, 0.36, t));
  /** A sheet that hangs from the trunk along a bent line, folded down on both sides of it. */
  const sheet = (place: readonly [number, number, number, number], y: number, a: number, long: number, wide: number, lift: number, hang: number, fold: number, steps: number, colour: T.Color, dim: number, bright: number) => {
    const out = new V(Math.cos(a), 0, Math.sin(a)), right = new V(-Math.sin(a), 0, Math.cos(a)), p = stem(y).addScaledVector(out, thick(y) * 0.5), [u, v, w, h] = place, whole = place === parts.dead || steps < 2, roof = Math.cos(fold), drop = Math.sin(fold);
    let before = -1;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, e = lift - hang * t;
      if (k) { const m = lift - hang * (t - 0.5 / steps); p.addScaledVector(out, (Math.cos(m) * long) / steps); p.y += (Math.sin(m) * long) / steps; }
      const up = new V().copy(out).multiplyScalar(-Math.sin(e)).setY(Math.cos(e)), light = mix(dim, bright, Math.min(1, t * 1.25)), bend = sway(p.y);
      // Lit as a part of a round crown: by its own face, and by the way out and up.
      const n = (side: number) => up.clone().multiplyScalar(0.75).addScaledVector(right, side * 0.4).addScaledVector(out, 0.5).normalize();
      const part = whole ? 1 : outline(t), half = wide * 0.5 * part;
      const corner = (side: number) => put(p.clone().addScaledVector(right, side * half * roof).addScaledVector(up, -half * drop), n(side), colour, light, u + w * (0.5 + side * 0.496 * part), v + h * mix(0.004, 0.992, t), bend, 0.4 * t);
      const l = corner(-1), c = put(p, n(0), colour, light, u + w * 0.5, v + h * mix(0.004, 0.992, t), bend, 0.4 * t), r = corner(1);
      if (k) index.push(before, before + 1, c, before, c, l, before + 1, before + 2, r, before + 1, r, c);
      before = l;
    }
  };
  // Layers from the lowest living branch to the tip, closer together higher up. No two are alike in length, and some are thin.
  const layers = Math.round(21 * (0.5 + 0.5 * density)), low = 1.3 + 0.4 * roll(), reach = 1.16 + 0.14 * roll(), lower = new T.Color(0x6a9058), upper = new T.Color(0x97b368), dry = new T.Color(0x77624e), colour = new T.Color();
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1), y = mix(low, HEIGHT - 0.3, t ** 0.93), count = Math.round(mix(5.4, 3, t)), ring = i * 2.39996 + spin * t + roll() * 0.6, size = reach * (1 - t) ** 0.78 * (0.84 + 0.3 * roll()) + 0.16;
    for (let j = 0; j < count; j++) {
      const long = size * (0.6 + 0.6 * roll()), thin = roll() < mix(0.42, 0.16, t), a = ring + ((j + 0.5 * (roll() - 0.5)) * 6.283) / count, at = y + 0.12 * (roll() - 0.5);
      sheet(thin ? parts.thin : parts.full, at, a, long, long * (thin ? 0.52 : 0.78) + 0.06, mix(-0.12, 0.62, t ** 1.5) + 0.22 * (roll() - 0.5), mix(0.62, 0.85, t), mix(0.62, 0.85, roll()), long > 0.55 ? 3 : 2, colour.copy(lower).lerp(upper, Math.min(1, t * 0.8 + 0.25 * roll())), 0.56, mix(0.98, 1.12, t));
    }
  }
  // The tip: two upright sprays across each other.
  for (const a of [0, Math.PI / 2]) sheet(parts.thin, HEIGHT - 0.5, a + spin, 0.52, 0.2, 1.5, 0.02, 0, 1, upper, 0.8, 1.12);
  // Dead twigs under and between the lowest layers, and on the bare trunk down to about a man's height.
  for (let i = 0; i < 18; i++) sheet(parts.dead, mix(0.42, low + 0.9, (i + roll()) / 18), i * 2.39996 + roll(), mix(0.36, 0.95, roll()) * mix(0.6, 1.1, i / 18), mix(0.3, 0.5, roll()), 0.1 - 0.35 * roll(), 0.5 * roll(), 0.35, 1, dry, 0.7, 1);
  return done();
}
