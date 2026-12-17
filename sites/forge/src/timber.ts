import * as T from "three";

// One shared tile for all six faces. No extra meshes for braces or nails.
const textures: T.DataTexture[] = [];
export function crateTile(boardOnly = false) {
  const slot = Number(boardOnly);
  if (textures[slot]) return textures[slot];
  const n = 256,
    rgba = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = Math.min(x, n - 1 - x),
        b = Math.min(y, n - 1 - y),
        rim = Math.min(a, b);
      const edge = !boardOnly && rim < 26,
        diagonal = Math.abs(x - y),
        brace = !boardOnly && !edge && diagonal < 18;
      const u = brace ? (x + y) * 0.707 : edge && a < b ? y : x;
      const v = brace ? (x - y) * 0.707 : edge && a < b ? x : y;
      const board = Math.floor(v / 51);
      const grain = v + 0.95 * Math.sin(0.06 * u + board) + 0.38 * Math.sin(0.14 * u + v * 0.03);
      const salt = Math.imul((x * 8121 + y * 28411) ^ 1871, 1597334677) >>> 0;
      let value =
        (edge || brace ? 212 : 165 + 16 * Math.cos(board * 4.2)) +
        9 * Math.sin(1.4 * grain) +
        11 * Math.sin(0.55 * grain) +
        18 * (salt / 4294967296 - 0.5);
      if (!edge && !brace) {
        if ((y - 26) % 51 <= 2) value *= 0.28;
        if (rim < (boardOnly ? 4 : 32) || (!boardOnly && diagonal < 24)) value *= 0.62;
      }
      if (edge && (rim < 2 || rim > 23 || a === b)) value *= 0.43;
      if ((edge && rim === 2) || (brace && diagonal === 16)) value = 255;
      const bolt = Math.hypot(a - 13, b - 13);
      if (bolt < 5) value = bolt > 3.6 ? 42 : 144 - 18 * (b - 13);
      const i = 4 * (y * n + x);
      rgba[i] = rgba[i + 1] = rgba[i + 2] = Math.min(255, Math.round(value));
      rgba[i + 3] = 255;
    }
  const timber = (textures[slot] = new T.DataTexture(rgba, n, n));
  timber.generateMipmaps = true;
  timber.magFilter = T.LinearFilter;
  timber.minFilter = T.LinearMipmapLinearFilter;
  timber.colorSpace = T.SRGBColorSpace;
  timber.needsUpdate = true;
  return timber;
}
