// Pictures to hold in front of a light: leaves, window bars, blinds. Small, soft and worked out here, so none is loaded.
// White lets light through. The edge is always dark, because a light reads its mask up to the edge and not beyond it.
import * as T from "three";

export const masks = ["none", "leaves", "bars", "blinds", "grille"] as const;
export type Mask = (typeof masks)[number];
const SIDE = 128;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Always the same leaves, for everybody. */
function rolls(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; }; }
type Leaf = [x: number, y: number, long: number, wide: number, cos: number, sin: number];
function branch(): Leaf[] {
  const roll = rolls(11), out: Leaf[] = [];
  // Twigs from one side, with leaves in pairs along them.
  for (let twig = 0; twig < 6; twig++) {
    let x = -1.1, y = -.95 + twig * .38 + roll() * .12, a = -.25 + roll() * .55;
    for (let k = 0; k < 11; k++) {
      x += .19 * Math.cos(a); y += .19 * Math.sin(a); a += (roll() - .5) * .35;
      for (const side of [-1, 1]) {
        if (roll() < .2) continue;
        const turn = a + side * (.65 + roll() * .5), long = .1 + roll() * .07;
        out.push([x + Math.cos(turn) * long, y + Math.sin(turn) * long, long, long * (.36 + roll() * .14), Math.cos(turn), Math.sin(turn)]);
      }
    }
  }
  return out;
}
/** How much light gets through at (x, y), both from -1 to 1. */
export function maskValue(kind: Mask, x: number, y: number, leaves: readonly Leaf[] = []) {
  if (kind === "bars") {
    const bar = (v: number, at: number, half: number) => smooth(half, half + .035, Math.abs(v - at));
    return bar(x, -.36, .045) * bar(x, .36, .045) * bar(y, 0, .06);
  }
  if (kind === "blinds") return smooth(.16, .3, Math.abs(((y * 4.5 + 40) % 1) - .5)) * smooth(.012, .03, Math.abs(Math.abs(x) - .55));
  // The thin blades under an office tube, which part its light into rays.
  if (kind === "grille") return smooth(0, .3, Math.abs(((x * 5.5 + 40) % 1) - .5) * 1.6);
  if (kind === "leaves") {
    let light = 1;
    for (const [lx, ly, long, wide, cos, sin] of leaves) {
      const dx = x - lx, dy = y - ly, u = (dx * cos + dy * sin) / long, v = (dy * cos - dx * sin) / wide;
      // Pointed at both ends.
      if (Math.abs(u) < 1.15) light = Math.min(light, smooth(-.16, .2, Math.abs(v) - (1 - u * u)));
    }
    return light;
  }
  return 1;
}
const kept = new Map<Mask, T.DataTexture>();
export function maskTexture(kind: Mask) {
  const had = kept.get(kind);
  if (had) return had;
  const side = kind === "none" ? 1 : SIDE, data = new Uint8Array(side * side), leaves = kind === "leaves" ? branch() : [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++)
    data[j * side + i] = Math.round(255 * maskValue(kind, ((i + .5) / side) * 2 - 1, ((j + .5) / side) * 2 - 1, leaves));
  const map = new T.DataTexture(data, side, side, T.RedFormat);
  map.minFilter = side > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = side > 1;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  kept.set(kind, map);
  return map;
}
