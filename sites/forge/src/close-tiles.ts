// The last layer of detail, for a surface within arm's reach: half a millimetre a point, repeating every 128 mm. Made by the
// device beside the fine sheets (surface-tiles.ts) and kept in the same texture array, so that it takes no texture slot.
//
// Each has the layout of a fine sheet: slopes in red and green, light and dark in blue, polish in alpha, 128 for none.
import { side } from "./surface-tiles.js";

/** Behind the four fine sheets, in the same order, and two that only damage shows. The last two are for whole walls: `wood` and `mineral` are what
 * furniture and cast concrete have, and stay as they are. */
export const closeSheets = ["wood", "mineral", "metal", "cloth", "brick", "broken", "boards", "plaster"] as const;
export type CloseSheet = (typeof closeSheets)[number];
export const fineSheets = 4, sheetBytes = side * side * 4;
/** The slice in the array that both share. */
export const closeSlice = (name: CloseSheet) => fineSheets + closeSheets.indexOf(name);
/** Metres before a close sheet repeats. */
export const closeSpan = .128;
/** The same for a wall's boards, along and across them, and for plaster. */
export const boardSpan = [.384, .128] as const, plasterSpan = .176;

const mask = side - 1, area = side * side, tau = Math.PI * 2;
const at = (x: number, y: number) => (y & mask) * side + (x & mask);
const smooth = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(128 + 127 * v)));

export function closeTiles() {
  const out = new Uint8Array(closeSheets.length * sheetBytes), height = new Float32Array(area), tone = new Float32Array(area);
  let seed = 0x2f6e2b1;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const field = Float32Array.from({ length: area }, () => random() - .5);
  /** Smooth and periodic, `n` lumps across the sheet: a power of two. */
  const lumps = (x: number, y: number, n: number, shift = 0) => {
    x = x * n / side; y = y * n / side;
    const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
    const cell = (p: number, q: number) => field[((q & (n - 1)) * side + (p & (n - 1)) + shift * 977) & (area - 1)]!;
    return mix(mix(cell(i, j), cell(i + 1, j), u), mix(cell(i, j + 1), cell(i + 1, j + 1), u), v);
  };
  /** Round things strewn on the sheet: `put` gets the place and 0 in the middle to 1 at the rim. */
  const strew = (count: number, size: () => number, put: (i: number, q: number, dx: number, dy: number) => void, squash = 1) => {
    for (let k = 0; k < count; k++) {
      const cx = random() * side, cy = random() * side, r = size(), turn = random() * tau, c = Math.cos(turn), s = Math.sin(turn), flat = 1 - squash * random() * .5;
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const u = (x - cx) * c + (y - cy) * s, v = ((y - cy) * c - (x - cx) * s) / flat, q = Math.hypot(u, v) / r + .22 * field[at(x, y)]!;
        if (q < 1) put(at(x, y), Math.max(0, q), u / r, v / r);
      }
    }
  };
  const pack = (name: CloseSheet, relief: number, contrast: number, polish: number) => {
    let h0 = 0, t0 = 0;
    for (let i = 0; i < area; i++) { h0 += height[i]! / area; t0 += tone[i]! / area; }
    const start = closeSheets.indexOf(name) * sheetBytes;
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const i = at(x, y), p = start + 4 * i;
      out[p] = byte((height[at(x + 1, y)]! - height[at(x - 1, y)]!) * relief);
      out[p + 1] = byte((height[at(x, y + 1)]! - height[at(x, y - 1)]!) * relief);
      out[p + 2] = byte((tone[i]! - t0) * contrast + (height[i]! - h0) * .35);
      out[p + 3] = byte((height[i]! - h0) * polish);
    }
  };
  const fill = (f: (x: number, y: number, i: number) => [number, number]) => { for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const i = at(x, y); [height[i], tone[i]] = f(x, y, i) as [number, number]; } };

  // Wood: open pores as short dark strokes along the grain, and the fuzz of a planed face.
  fill((x, y, i) => {
    const line = y + 1.6 * lumps(x, y, 4) * 4, fibre = field[(Math.floor(line) & mask) * 7 & (area - 1)]!;
    return [.34 * fibre + .10 * field[i]! + .2 * lumps(x, y, 32), .5 * fibre + .16 * field[i]!];
  });
  for (let k = 0; k < 420; k++) {
    const y = Math.floor(random() * side), x0 = Math.floor(random() * side), n = 6 + random() * 26, deep = .3 + .5 * random();
    for (let j = 0; j < n; j++) { const f = Math.sin(Math.PI * j / n), i = at(x0 + j, y); height[i]! -= deep * f; tone[i]! -= .7 * deep * f; height[at(x0 + j, y + 1)]! -= .4 * deep * f; }
  }
  pack("wood", 1.0, .8, .8);

  // Mineral: sand in a cement skin, pin holes, and here and there a grain that has come out.
  fill((x, y, i) => [.30 * lumps(x, y, 64) + .20 * lumps(x, y, 128, 3) + .16 * field[i]! + .26 * lumps(x, y, 16), .42 * lumps(x, y, 64, 5) + .26 * field[i]! + .3 * lumps(x, y, 8, 2)]);
  strew(700, () => 1.1 + 1.7 * random(), (i, q) => { const f = smooth(1 - q); height[i]! += .22 * f; tone[i]! += (field[(i * 31) & (area - 1)]! > 0 ? .16 : -.14) * f; });
  strew(150, () => .9 + 2.6 * random() ** 3, (i, q) => { const f = smooth(Math.min(1, (1 - q) * 1.6)); height[i]! -= .75 * f; tone[i]! -= .62 * f; });
  pack("mineral", .92, 1.0, .9);

  // Metal: orange peel of old enamel, dust in the paint, and hair scratches every way.
  fill((x, y, i) => [.42 * lumps(x, y, 32) + .22 * lumps(x, y, 64, 1) + .05 * field[i]!, .10 * field[i]! + .18 * lumps(x, y, 16, 4)]);
  strew(60, () => 1 + 1.4 * random(), (i, q) => { height[i]! += .5 * smooth(1 - q); });
  for (let k = 0; k < 90; k++) {
    let x = random() * side, y = random() * side;
    const a = random() * tau, n = 12 + 90 * random() ** 2, deep = .16 + .34 * random();
    for (let j = 0; j < n; j++) { x += Math.cos(a); y += Math.sin(a); const i = at(Math.floor(x), Math.floor(y)), f = Math.sin(Math.PI * j / n); height[i]! -= deep * f; tone[i]! += .55 * deep * f; }
  }
  pack("metal", .85, .8, 1.3);

  // Cloth: single threads, over and under, 2 mm apart, with loose hairs.
  fill((x, y, i) => {
    const u = x / 4, v = y / 4, over = (Math.floor(u) + Math.floor(v)) & 1, a = Math.sin(Math.PI * (u - Math.floor(u))), b = Math.sin(Math.PI * (v - Math.floor(v)));
    const h = over ? a * (.6 + .4 * b) : b * (.6 + .4 * a), twist = Math.sin((over ? y + x * .5 : x + y * .5) * 1.9);
    return [.55 * h + .07 * twist + .1 * field[i]!, .4 * h + .12 * field[i]!];
  });
  pack("cloth", .7, .8, .4);

  // Brick: a sandy, torn face with drag marks from the wire, burnt specks and pits.
  fill((x, y, i) => [.34 * lumps(x, y, 32) + .30 * lumps(x, y, 64, 2) + .24 * field[i]! + .22 * field[((y >> 1) & mask) * 13 & (area - 1)]!, .36 * lumps(x, y, 16, 1) + .34 * field[i]! + .2 * lumps(x, y, 64, 7)]);
  strew(260, () => 1 + 3 * random() ** 2, (i, q) => { const f = smooth(1 - q); height[i]! -= .6 * f; tone[i]! -= .5 * f; });
  strew(120, () => 1 + 2 * random(), (i, q) => { const f = smooth(1 - q); height[i]! += .3 * f; tone[i]! += .5 * f; });
  pack("brick", 1.0, 1.0, .6);

  // Broken concrete: stones of all sizes in rough cement, some light, some dark, and the beds of those that fell out.
  fill((x, y, i) => [.36 * lumps(x, y, 32, 6) + .34 * lumps(x, y, 64, 4) + .3 * field[i]!, .3 * lumps(x, y, 32, 8) + .34 * field[i]!]);
  for (const [n, r0, r1] of [[70, 7, 9], [190, 3, 5], [520, 1.2, 1.8]] as const)
    strew(n, () => r0 + r1 * random() ** 2, (() => { let last = 2, kind = 0, tint = 0; return (i: number, q: number, dx: number, dy: number) => {
      // A new stone starts at its own upper left corner, so its rim comes first.
      if (Math.abs(q - last) > .5) { kind = random(); tint = (random() - .45) * 1.1; }
      last = q;
      if (kind < .22) { height[i] = Math.min(height[i]!, -.5 * smooth(1 - q)); tone[i]! -= .3 * smooth(1 - q); }
      else { height[i] = .28 + .42 * Math.sqrt(1 - q * q) + .16 * (dx - dy) + .08 * field[i]!; tone[i] = tint + .12 * field[i]!; }
    }; })());
  pack("broken", .95, .85, .5);

  // Boards: rings that stand up a little where the wood is hard, fibres, pores as short deep strokes, and a few long cracks from drying.
  // Three times longer along the board than across it, so a stroke of 10 points is 15 mm.
  const fibre = (x: number, y: number, long: number, shift: number) => {
    const u = x / long, i = Math.floor(u), n = side / long, cell = (k: number) => field[((y & mask) * 31 + ((k % n + n) % n) * 1987 + shift) & (area - 1)]!;
    return mix(cell(i), cell(i + 1), smooth(u - i));
  };
  fill((x, y, i) => {
    const ring = Math.sin(tau * (y / side * 13 + 2.6 * lumps(x, y, 2, 9) + 1.1 * lumps(x, y, 4, 3))), hard = Math.max(0, ring) ** 3;
    return [.62 * hard + .34 * fibre(x, y, 16, 0) + .16 * fibre(x, y, 4, 77) + .06 * field[i]!, -.26 * hard + .42 * fibre(x, y, 32, 5) + .22 * fibre(x, y, 8, 311) + .06 * field[i]!];
  });
  const stroke = (n: number, deep: number, dark: number, wander: number) => {
    let y = random() * side;
    const x0 = Math.floor(random() * side);
    for (let j = 0; j < n; j++) {
      const f = Math.sin(Math.PI * Math.min(1, (j + .5) / n)) ** .6, row = Math.floor(y), part = y - row;
      y += (random() - .5) * wander;
      // Between two rows it is shared by both: no steps along the stroke.
      for (const [k, w] of [[row, 1 - part], [row + 1, part]] as const) { const i = at(x0 + j, k); height[i]! -= deep * f * w; tone[i]! -= dark * f * w; }
    }
  };
  for (let k = 0; k < 330; k++) stroke(4 + random() * 12, .35 + .6 * random(), .3 + .45 * random(), .12);
  for (let k = 0; k < 9; k++) stroke(36 + random() * 90, 1.5 + .7 * random(), 1.1 + .5 * random(), .55);
  pack("boards", .68, .66, .9);

  // Plaster: sand of two sizes in a skin of lime, some grains rubbed out again, others standing up.
  fill((x, y, i) => [.20 * lumps(x, y, 128, 11) + .14 * field[i]! + .12 * lumps(x, y, 32, 13), .20 * lumps(x, y, 128, 15) + .16 * field[i]! + .16 * lumps(x, y, 16, 17)]);
  strew(900, () => .8 + .9 * random(), (i, q) => { const f = smooth(1 - q); height[i]! += .34 * f; tone[i]! += (field[(i * 17) & (area - 1)]! > .1 ? -.22 : .12) * f; });
  strew(110, () => .8 + 1.5 * random() ** 2, (i, q) => { const f = smooth(Math.min(1, (1 - q) * 1.6)); height[i]! -= .7 * f; tone[i]! -= .4 * f; });
  pack("plaster", .95, .8, .8);
  return out;
}

/** What the page's worker answers with: the fine sheets and these behind them. */
export function allTiles(fine: Uint8Array) {
  const close = closeTiles(), out = new Uint8Array(fine.length + close.length);
  out.set(fine);
  out.set(close, fine.length);
  return out;
}
