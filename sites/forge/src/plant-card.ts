// A far plant is a picture of the near one, so it can never look like a different plant. The pictures are taken from
// eight sides at three heights and drawn on one upright card. No graphics card is needed to take them.
export const sides = 8;
/** Degrees above level: standing on the ground, on a hill, and over the editor's table. */
export const heights = [6, 36, 68] as const;
/** A grown plant as plain lists, so a worker can take its pictures. */
export type Shape = { position: ArrayLike<number>; color: ArrayLike<number>; uv?: ArrayLike<number>; index: ArrayLike<number> };
export type Leaf = { data: ArrayLike<number>; width: number; height: number; cut: number };
export type Card = { data: Uint8Array; tile: number; above: number; width: number; height: number; centre: [number, number, number]; radius: number;
  /** For each height, the part of the plant's ball any of its sides fills: left, bottom, right and top, from -1 to 1. */
  boxes: [number, number, number, number][];
  /** The same for each picture by itself, side by side and row after row: the card is no bigger than what is on it. */
  fits: [number, number, number, number][];
  /** For each height, where its row of pictures is: its left end and foot, one picture's width and its height, as parts of the whole. */
  rows: [number, number, number, number][] };

/** How bright the underside of a leaf is beside its top, how fast it darkens on the way there, and how light the whole plant is. */
export type Shade = { under: number; fall: number; light?: number };
const srgb = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);
// Bark repeats up a trunk.
const along = (v: number) => (v > 1 ? v % 1 : v);
/** Someone on foot sees the lowest row, and from close by. So a sharp picture is sharp there, and the two rows from above are plainer. */
export const tileAt = (tile: number, row: number, above = 128) => (row ? Math.min(tile, above) : tile);
/** The way from the plant to the eye, and the card's right and up, for one picture. */
export function facing(side: number, height: number) {
  const a = (side * 2 * Math.PI) / sides, e = (heights[height] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { out: [Math.cos(e) * c, Math.sin(e), Math.cos(e) * s], right: [s, 0, -c], up: [-Math.sin(e) * c, Math.cos(e), -Math.sin(e) * s] };
}

export function takePictures({ position: p, color, uv, index }: Shape, leaf?: Leaf, full = 128, { under, fall, light: gain = 1 }: Shade = { under: 0.3, fall: 1 }, above = 128, away = Infinity): Card {
  const count = p.length / 3, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { low[i % 3] = Math.min(low[i % 3], p[i]); high[i % 3] = Math.max(high[i % 3], p[i]); }
  const centre = low.map((v, i) => (v + high[i]) / 2) as Card["centre"];
  let radius = 0;
  for (let i = 0; i < p.length; i += 3) radius = Math.max(radius, Math.hypot(p[i] - centre[0], p[i + 1] - centre[1], p[i + 2] - centre[2]));
  // Near branches look bigger than far ones. So the picture is taken from as far away as the plant is when it changes into it.
  if (away < Infinity) radius *= away / Math.sqrt(away * away - radius * radius);
  radius *= 1.03;
  const cut = leaf ? leaf.cut * 255 : 0, tint = [1, 1, 1];
  const x = new Float32Array(count), y = new Float32Array(count), z = new Float32Array(count);
  const strips = heights.map((_, row) => {
    const tile = tileAt(full, row, above), fine = tile * 2, width = tile * sides, data = new Uint8Array(width * tile * 4);
    const depth = new Float32Array(fine * fine), rgb = new Float32Array(fine * fine * 3);
    for (let side = 0; side < sides; side++) {
      const { out, right, up } = facing(side, row), to = fine / (2 * radius);
      for (let i = 0; i < count; i++) {
        const a = p[i * 3] - centre[0], b = p[i * 3 + 1] - centre[1], c = p[i * 3 + 2] - centre[2];
        z[i] = a * out[0] + b * out[1] + c * out[2];
        const near = to / (1 - z[i] / away);
        x[i] = (a * right[0] + c * right[2]) * near + fine / 2;
        y[i] = (a * up[0] + b * up[1] + c * up[2]) * near + fine / 2;
      }
      depth.fill(-Infinity);
      for (let t = 0; t < index.length; t += 3) {
        const i = index[t], j = index[t + 1], k = index[t + 2];
        const area = (x[j] - x[i]) * (y[k] - y[i]) - (x[k] - x[i]) * (y[j] - y[i]);
        if (Math.abs(area) < 1e-6) continue;
        const u0 = Math.max(0, Math.ceil(Math.min(x[i], x[j], x[k]) - 0.5)), u1 = Math.min(fine - 1, Math.floor(Math.max(x[i], x[j], x[k]) - 0.5));
        const v0 = Math.max(0, Math.ceil(Math.min(y[i], y[j], y[k]) - 0.5)), v1 = Math.min(fine - 1, Math.floor(Math.max(y[i], y[j], y[k]) - 0.5));
        // The side of a leaf that is seen from here. Undersides are dark on the near plant, so they are dark here too.
        // Wood is redder than it is green, and it stands: its sides are as light as the near trunk's.
        const ax = p[j * 3] - p[i * 3], ay = p[j * 3 + 1] - p[i * 3 + 1], az = p[j * 3 + 2] - p[i * 3 + 2], bx = p[k * 3] - p[i * 3], by = p[k * 3 + 1] - p[i * 3 + 1], bz = p[k * 3 + 2] - p[i * 3 + 2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, long = Math.hypot(nx, ny, nz) || 1;
        const lift = ((nx * out[0] + ny * out[1] + nz * out[2] < 0 ? -ny : ny) / long) * 0.5 + 0.5, wood = color[i * 3] > color[i * 3 + 1], shade = wood ? 0.8 + 0.2 * lift : under + (1 - under) * lift ** fall;
        // Steps along a row and between rows, so each point costs three additions.
        const bu = (y[k] - y[i]) / area, bv = -(x[k] - x[i]) / area, cu = -(y[j] - y[i]) / area, cv = (x[j] - x[i]) / area;
        for (let v = v0; v <= v1; v++) {
          const dy = v + 0.5 - y[i], dx = u0 + 0.5 - x[i];
          let b = dx * bu + dy * bv, c = dx * cu + dy * cv;
          for (let u = u0; u <= u1; u++, b += bu, c += cu) {
            const a = 1 - b - c;
            if (a < 0 || b < 0 || c < 0) continue;
            const at = u + v * fine, d = a * z[i] + b * z[j] + c * z[k];
            if (d <= depth[at]) continue;
            let light = shade * gain;
            if (leaf && uv) {
              const s = Math.min(leaf.width - 1, Math.max(0, Math.floor((a * uv[i * 2] + b * uv[j * 2] + c * uv[k * 2]) * leaf.width)));
              const r = Math.min(leaf.height - 1, Math.max(0, Math.floor(along(a * uv[i * 2 + 1] + b * uv[j * 2 + 1] + c * uv[k * 2 + 1]) * leaf.height)));
              const q = (s + r * leaf.width) * 4;
              if (leaf.data[q + 3] < cut) continue;
              for (let n = 0; n < 3; n++) tint[n] = leaf.data[q + n] / 255;
            }
            depth[at] = d;
            for (let n = 0; n < 3; n++) rgb[at * 3 + n] = light * tint[n] * (a * color[i * 3 + n] + b * color[j * 3 + n] + c * color[k * 3 + n]);
          }
        }
      }
      // Two by two points make one. Empty points beside the plant take its colour, so smaller copies get no dark rim.
      const sum = new Float32Array(tile * tile * 4);
      for (let v = 0; v < fine; v++) for (let u = 0; u < fine; u++) {
        const from = u + v * fine, q = ((u >> 1) + (v >> 1) * tile) * 4;
        if (depth[from] === -Infinity) continue;
        for (let n = 0; n < 3; n++) sum[q + n] += rgb[from * 3 + n];
        sum[q + 3]++;
      }
      const filled = new Uint8Array(tile * tile), shades = new Float32Array(tile * tile * 3);
      for (let q = 0; q < tile * tile; q++) if (sum[q * 4 + 3]) { filled[q] = 1; for (let n = 0; n < 3; n++) shades[q * 3 + n] = sum[q * 4 + n] / sum[q * 4 + 3]; }
      for (let pass = 2; pass < 8; pass++) for (let v = 0; v < tile; v++) for (let u = 0; u < tile; u++) {
        const q = u + v * tile; if (filled[q]) continue;
        let n = 0, r = 0, gr = 0, b = 0;
        for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const s = u + du, w = v + dv, o = s + w * tile;
          if (s < 0 || w < 0 || s >= tile || w >= tile || !filled[o] || filled[o] === pass) continue;
          n++; r += shades[o * 3]; gr += shades[o * 3 + 1]; b += shades[o * 3 + 2];
        }
        if (n) { filled[q] = pass; shades[q * 3] = r / n; shades[q * 3 + 1] = gr / n; shades[q * 3 + 2] = b / n; }
      }
      for (let v = 0; v < tile; v++) for (let u = 0; u < tile; u++) {
        const q = u + v * tile, to4 = (side * tile + u + v * width) * 4;
        for (let n = 0; n < 3; n++) data[to4 + n] = Math.round(srgb(shades[q * 3 + n]));
        data[to4 + 3] = Math.round(sum[q * 4 + 3] * 63.75);
      }
    }
    // Empty points cost a headset as much as full ones, in drawing and in memory. So only the part the plant fills is kept.
    // Three points stay free around it, and the edges fall on whole points of the smaller copies too.
    const step = Math.max(1, tile / 16), rim = (from: number, to: number) => [Math.max(0, Math.floor((from - 3) / step) * step), Math.min(tile, Math.ceil((to + 3) / step) * step)];
      let l = tile, b = tile, r = 0, t = 0;
      for (let v = 0; v < tile; v++) for (let u = 0; u < width; u++) if (data[(v * width + u) * 4 + 3]) { const x = u % tile; l = Math.min(l, x); r = Math.max(r, x + 1); b = Math.min(b, v); t = Math.max(t, v + 1); }
      const [left, right] = rim(l, r), [bottom, top] = rim(b, t);
      const fits = Array.from({ length: sides }, (_, side): Card["fits"][number] => {
        let l = tile, b = tile, r = 0, t = 0;
        for (let v = 0; v < tile; v++) for (let u = 0; u < tile; u++) if (data[(v * width + side * tile + u) * 4 + 3]) { l = Math.min(l, u); r = Math.max(r, u + 1); b = Math.min(b, v); t = Math.max(t, v + 1); }
        return [Math.max(left, l - 3), Math.max(bottom, b - 3), Math.min(right, r + 3), Math.min(top, t + 3)].map((n) => (n / tile) * 2 - 1) as Card["fits"][number];
      });
      return { data, tile, left, bottom, right, top, fits };
  });
  const wide = Math.max(...strips.map((c) => c.right - c.left)) * sides;
  // The rows lie above each other, or side by side where two fit.
  let end = 0, foot = 0, tall = 0;
  const places = strips.map(({ left, bottom, right, top }) => {
    const long = (right - left) * sides;
    if (end + long > wide) { end = 0; foot = tall; }
    const place = [end, foot]; end += long; tall = Math.max(tall, foot + top - bottom);
    return place;
  });
  const kept = new Uint8Array(wide * tall * 4);
  const rows = strips.map(({ data, tile, left, bottom, right, top }, row): Card["rows"][number] => {
    const w = right - left, h = top - bottom, [from, at] = places[row], width = tile * sides;
    for (let v = 0; v < h; v++) for (let side = 0; side < sides; side++) {
      const q = ((bottom + v) * width + side * tile + left) * 4;
      kept.set(data.subarray(q, q + w * 4), ((at + v) * wide + from + side * w) * 4);
    }
    return [from / wide, at / tall, w / wide, h / tall];
  });
  const boxes = strips.map((c) => [c.left, c.bottom, c.right, c.top].map((n) => (n / c.tile) * 2 - 1) as Card["boxes"][number]);
  return { data: kept, tile: full, above, width: wide, height: tall, centre, radius, boxes, rows, fits: strips.flatMap((c) => c.fits) };
}
