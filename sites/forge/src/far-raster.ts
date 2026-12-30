import { vanViews, farTile, farWidth, type FarBook, type FarFrame } from "./far-sheet.js";

import { layout, layerPixel, stillViews, walkViews } from "./far-layout.js";

export interface FarMesh {
  glass?: Uint8Array;
  position: Float32Array;
  normal: Float32Array;
  index: Uint16Array | Uint32Array;
  color?: Uint8Array;
  glow?: Uint8Array;
  uv?: Float32Array;
  pixels?: Uint8Array;
}

const farGamma = Uint8Array.from({ length: 256 }, (_, i) => Math.round(31 * (i / 255) ** (1 / 2.2)));
const farChannel = (v: number) => Math.max(0, Math.min(31, Math.round((v * 31) / 255)));

// Reuse one 2x supersampled depth buffer for every side of every pose.
export function* farSheet(frames: FarMesh[], f: FarFrame, book: FarBook | Uint8Array) {
  const w = 2 * f.width, h = 2 * f.height;
  const tile = {
    w, h,
    screen: new Float32Array(frames[0].position.length),
    depth: new Float32Array(w * h),
    paint: new Uint16Array(w * h),
    face: new Uint8Array(w * h),
  };
  const views = book instanceof Uint8Array ? (f.stride ? walkViews : stillViews) : f.slot === 9 ? vanViews : walkViews;
  for (let step = 0; step < frames.length; step++) {
    for (let side = 0; side < views; side++) {
      yield* farRaster(frames[step], f, (side * 2 * Math.PI) / views, tile);
      yield* farExpose(tile, f, side, step, book);
    }
  }
}

interface FarTile {
  w: number;
  h: number;
  screen: Float32Array;
  depth: Float32Array;
  paint: Uint16Array;
  face: Uint8Array;
}

// Coordinates start at the bottom left. Every pass yields between small
// groups of vertices or faces. Normals are only read for covered pixels.
function* farRaster(mesh: FarMesh, f: FarFrame, angle: number, tile: FarTile) {
  const { position: p, normal, index, color, pixels, uv, glow } = mesh;
  const { screen, depth, paint, face, w, h } = tile;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  depth.fill(-Infinity);
  paint.fill(0);
  for (let i = 0; i < p.length; i += 3) {
    screen[i] = ((c * p[i] - s * p[i + 2]) / f.span + 0.5) * w;
    screen[i + 1] = ((p[i + 1] - f.bottom) * h) / f.tall;
    screen[i + 2] = s * p[i] + c * p[i + 2];
    if ((i & 1023) === 0) yield;
  }
  for (let t = 0; t < index.length; t += 3) {
    if (t % (pixels ? 24 : 192) === 0) yield;
    const a = 3 * index[t],
      b = 3 * index[t + 1],
      d = 3 * index[t + 2];
    const x = screen[a],
      y = screen[a + 1],
      bx = screen[b] - x,
      by = screen[b + 1] - y,
      dx = screen[d] - x,
      dy = screen[d + 1] - y;
    const area = bx * dy - dx * by;
    const glass = mesh.glass?.[index[t]];
    if (Math.abs(area) < 1e-7 || (area < 0 && !pixels && !glass)) continue;
    const left = Math.max(0, Math.ceil(Math.min(x, x + bx, x + dx) - 0.5));
    const right = Math.min(w - 1, Math.floor(Math.max(x, x + bx, x + dx) - 0.5));
    const bottom = Math.max(0, Math.ceil(Math.min(y, y + by, y + dy) - 0.5));
    const top = Math.min(h - 1, Math.floor(Math.max(y, y + by, y + dy) - 0.5));
    for (let v = bottom; v <= top; v++) {
      if (v > bottom && (v - bottom) % 4 === 0 && right - left > 24) yield;
      for (let u = left; u <= right; u++) {
        const i = v * w + u,
          x0 = u + 0.5 - x,
          y0 = v + 0.5 - y;
        const l = (x0 * dy - y0 * dx) / area,
          m = (bx * y0 - by * x0) / area,
          k = 1 - l - m;
        if (k < -1e-6 || l < -1e-6 || m < -1e-6) continue;
        const z = k * screen[a + 2] + l * screen[b + 2] + m * screen[d + 2];
        // One sample in four transmits the tint of thin Studio glass.
        // Keep the other three available to the frame and interior.
        if (z <= depth[i] || (glass && ((u | v) & 1))) continue;
        depth[i] = z;
        let rgb = 0;
        if (color) {
          for (let q = 0; q < 3; q++)
            rgb = (rgb << 5) | farGamma[Math.round(k * color[a + q] + l * color[b + q] + m * color[d + q])];
          if (glow?.[index[t]]) rgb |= 32768;
        } else if (pixels && uv) {
          const tx = k * uv[2 * index[t]] + l * uv[2 * index[t + 1]] + m * uv[2 * index[t + 2]];
          const ty = k * uv[2 * index[t] + 1] + l * uv[2 * index[t + 1] + 1] + m * uv[2 * index[t + 2] + 1];
          const j = 4 * (Math.min(255, Math.floor(ty * 256)) * 256 + Math.min(255, Math.floor(tx * 256)));
          rgb = farChannel(pixels[j]) * 1024 + farChannel(pixels[j + 1]) * 32 + farChannel(pixels[j + 2]);
        }
        paint[i] = rgb || 1;
        const nx = k * normal[a] + l * normal[b] + m * normal[d],
          ny = k * normal[a + 1] + l * normal[b + 1] + m * normal[d + 1],
          nz = k * normal[a + 2] + l * normal[b + 2] + m * normal[d + 2];
        // Equal-area projection of the visible hemisphere to a unit disc.
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const scale = 7.5 / Math.sqrt(len * (len + Math.abs(s * nx + c * nz)));
        face[i] = Math.round(7.5 + (c * nx - s * nz) * scale) + 16 * Math.round(7.5 + ny * scale);
      }
    }
  }
}

function* farExpose(tile: FarTile, f: FarFrame, side: number, step: number, book: FarBook | Uint8Array) {
  const packed = book instanceof Uint8Array;
  const [x, y] = packed ? [0, 0] : farTile(f, side, step);
  const first = layerPixel(f, side, step);
  const pitch = layout(!!f.stride).width;
  let covered=false;
  for (let row = 0; row < f.height; row++) {
    if (row % 4 === 0) yield;
    for (let col = 0; col < f.width; col++) {
      const t = 2 * (row * tile.w + col);
      let count = 0,
        r = 0,
        g = 0,
        b = 0,
        nx = 0,
        ny = 0,
        glow = 0;
      for (let j = 0; j < 4; j++) {
        const i = t + (j & 1) + (j >> 1) * tile.w,
          c = tile.paint[i];
        if (!c) continue;
        count++;
        r += (c >> 10) & 31;
        g += (c >> 5) & 31;
        b += c & 31;
        glow += c >> 15;
        nx += tile.face[i] & 15;
        ny += tile.face[i] >> 4;
      }
      if (count < (packed ? 1 : 2)) continue;
      const at = (y + row) * farWidth + x + col;
      const rgb =
        (Math.round(r / count) << 10) |
        (Math.round(g / count) << 5) |
        Math.round(b / count) |
        (Math.round(glow / count) << 15);
      if (packed) {
        covered=true;
        const i = 4 * (first + row * pitch + col);
        book[i] = rgb;
        book[i+1] = rgb >> 8;
        book[i+2] = Math.round(nx / count) + 16 * Math.round(ny / count);
        book[i+3] = Math.round(count * 255 / 4);
        continue;
      }
      book.paint[at * 2] = rgb || 1;
      book.paint[at * 2 + 1] = rgb >> 8;
      book.face[at] = Math.round(nx / count) + 16 * Math.round(ny / count);
    }
  }
  // One missing phase makes this whole bearing unsafe during playback.
  if (packed && !covered) f.emptySides=(f.emptySides??0)|(1<<side);
}
