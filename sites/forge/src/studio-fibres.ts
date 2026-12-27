// One tile per finish, shared by all parts of the model. The same UVs and
// pixels travel in the GLB. No shader or random seed is needed at playback.
import * as T from "three";

type Surface = "Oak" | "Walnut" | "Cloth" | "Linen" | "Embers";
const size = 128;
const tiles = new Map<Surface, Uint8Array>();
const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(x, 1));
function tile(kind: Surface) {
  const pixels = new Uint8Array(size * size * 4);
  const base = kind === "Oak" ? [139, 103, 62] : kind === "Walnut" ? [86, 54, 40] : kind === "Linen" ? [200,188,165] : [104, 122, 116];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size, v = (y + .5) / size, i = 4 * (y * size + x);
    const speck = ((Math.imul(x + 173 * y, 2654435761) >>> 24) / 255 - .5);
    pixels[i + 3] = 255;
    if (kind === "Embers") {
      const a = u * 2 - 1, b = v * 2 - .76;
      const edge = clamp(1 - a*a - b*b);
      const tongue = .18 * Math.sin(26*a + Math.sin(9*b)) + .13 * Math.cos(15*a - 3*b);
      const coals = Math.abs(Math.sin(17*a + Math.cos(21*b)) * Math.cos(15*b - a));
      const heat = edge * (.76 + tongue + coals * .36 + speck * .13);
      pixels[i] = 36 + 219 * clamp(heat * 1.65);
      pixels[i+1] = 8 + 188 * clamp(heat ** 1.9);
      pixels[i+2] = 3 + 53 * clamp(heat ** 4);
      continue;
    }
    let value: number;
    if (kind === "Cloth" || kind === "Linen") {
      // Every 4x4 repeat averages to the same yarn colour at the second mip.
      // Cross the threads on alternate pairs, with no low-frequency modulation.
      const warp = [1,-1,-1,1][x % 4], weft = [1,-1,-1,1][y % 4];
      value = ((x ^ y) & 2) ? 4*warp + weft : 4*weft + warp;
    } else if (y < 96) {
      const line = y + .63 * Math.sin(tau*u + y*.08) + .21 * Math.cos(3*tau*u + y*.27);
      value = 4 * Math.sin(line*.38) + 3 * Math.cos(line*1.71) + 6 * speck
        - 6 * Math.pow(.5 + .5 * Math.sin(line*2.25), 6) + 5 * Math.cos(y*.079);
    } else {
      const ring = Math.hypot(31*(u-.5), y-112);
      value = -4 + 10 * Math.sin(2.02*ring + .36*Math.sin(ring) + .16*Math.cos(y)) + 5 * speck;
    }
    for (let c = 0; c < 3; c++) pixels[i+c] = base[c] + value;
  }
  return pixels;
}

export function fibres(kind: Surface, material: T.MeshStandardMaterial) {
  if (!tiles.has(kind)) tiles.set(kind, tile(kind));
  const map = new T.DataTexture(tiles.get(kind)!, size, size);
  map.colorSpace = T.SRGBColorSpace;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  material.map = map;
  material.roughness = kind === "Cloth" || kind === "Linen" ? .96 : .68;
  material.userData.enamelBase = { Oak: 0x8b673e, Walnut: 0x563628, Cloth: 0x687a74, Linen: 0xc8bca5, Embers: 0xca4111 }[kind];
  if (kind === "Embers") {
    material.color.setScalar(.08);
    material.emissive.setScalar(.94);
    material.emissiveMap = map;
  }
}
