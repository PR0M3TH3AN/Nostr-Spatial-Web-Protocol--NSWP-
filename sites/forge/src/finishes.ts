import * as T from "three";
import type { Block } from "./voxel/studio.js";

// Four independent patterns in one mipmapped tile. One filtered sample on
// a dressed surface, none on the plain drafting grid.
let tile: T.DataTexture | undefined;
export function surfaceTile() {
  if (tile) return tile;
  const size = 128,
    bytes = new Uint8Array(size * size * 4);
  let state = 4631;
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const variation = Array.from({ length: 32 }, () => Math.floor(21 * rand()));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x),
        row = y >> 4,
        seam = y % 16;
      const grain = Math.sin(Math.PI * (y / 2 + Math.sin((x * Math.PI) / 32 + row) * 0.36));
      const noise = Math.floor(rand() * 11);
      bytes[i] = seam === 0 ? 103 : seam === 1 ? 251 : 201 + grain * 12 + variation[row] + noise;
      const joint = (x + (row % 2) * 16) % 32;
      bytes[i + 1] =
        !seam || !joint
          ? 137
          : seam === 1 || joint === 1
            ? 252
            : 198 + variation[row * 4 + Math.floor(((x + row * 16) % 128) / 32)] + noise;
      const edge = Math.min(x % 64, y % 64);
      bytes[i + 2] = !edge ? 89 : edge === 1 ? 248 : 211 + noise + (y % 64) / 5;
      bytes[i + 3] = !seam || joint % 16 === 0 ? 91 : Math.min(250, 151 + seam * 4 + variation[(x >> 4) + row] + noise);
    }
  tile = new T.DataTexture(bytes, size, size);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.needsUpdate = true;
  return tile;
}
export function surfaceKind(b: Block, detail = false, glow = false, roof = false) {
  if (glow) return 2;
  if (roof) return b.profile === "timber" ? 6 : 5;
  if (detail) return 1;
  if (b.cladding) return { boards: 3, stone: 4, panels: 5 }[b.cladding];
  if (!b.profile) return 0;
  return b.profile === "timber" ? 3 : b.profile === "civic" ? 4 : 5;
}
