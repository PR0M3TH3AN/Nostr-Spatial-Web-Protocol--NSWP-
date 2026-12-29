/**
 * A leaf keeps its kind's true size, however tall the tree, however large it is placed and however few of its twigs are drawn (Decision 520).
 * A tree has far more leaves than triangles to draw. So a leaf quad carries a picture of a twig, and where the quad is larger than such a twig the
 * picture is repeated on it: more twigs, never larger leaves. How often comes from the quad's size in metres and, in the shader, the plant's own scale.
 * No second picture and no more triangles.
 *
 * The leaf half of the atlas has two by two fields. A quad with a twig holds in its texture coordinates (negative v: a leaf, as everywhere):
 *   u = 2 * (1 + field + 4 * across) + s        v = -(.001 + 2 * along + t)
 * with s, t in the field, and `across`, `along` the repeats at scale 1, in thirty-seconds. Below 2, u is an ordinary coordinate: fronds, petals, blades.
 */
const steps = 32, most = 1023;
/** Half as wide as high: how much of a field a twig may fill (sprayWidth in gum-spray.js). */
export const sprayWidth = .42;

type Mesh = { position: ArrayLike<number>; uv: Float32Array; index: ArrayLike<number> };
/** Every leaf quad with its height and width in metres, if its picture's field were whole. `each` gets its corners. */
export function leafQuads({ position: p, uv, index }: Mesh, from: number, each: (corners: Set<number>, along: number, across: number) => void) {
  const parent = new Map<number, number>();
  const root = (i: number): number => { let r = i; while (parent.get(r) !== r) r = parent.get(r)!; while (parent.get(i) !== r) { const next = parent.get(i)!; parent.set(i, r); i = next; } return r; };
  for (let t = from; t < index.length; t++) if (!parent.has(index[t])) parent.set(index[t], index[t]);
  for (let t = from; t < index.length; t += 3) { const a = root(index[t]); parent.set(root(index[t + 1]), a); parent.set(root(index[t + 2]), a); }
  const quads = new Map<number, Set<number>>();
  for (const i of parent.keys()) { const r = root(i); (quads.get(r) ?? quads.set(r, new Set()).get(r)!).add(i); }
  const mean = (list: number[]) => [0, 1, 2].map((k) => list.reduce((n, i) => n + p[i * 3 + k], 0) / list.length);
  for (const corners of quads.values()) {
    // The longest way along the picture's height and across it: from the row nearest the wood to the tip, and from flank to flank.
    const span = (k: 0 | 1) => {
      const at = [...corners].map((i) => [uv[i * 2 + k], i]), low = Math.min(...at.map((a) => a[0])), high = Math.max(...at.map((a) => a[0]));
      if (high - low < 1e-4) return 0;
      const a = mean(at.filter((v) => v[0] - low < 1e-4).map((v) => v[1])), b = mean(at.filter((v) => high - v[0] < 1e-4).map((v) => v[1]));
      // A field is half the picture.
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / ((high - low) * 2);
    };
    each(corners, span(1), span(0));
  }
}

/** `twig`: how tall a twig's picture is in metres when its leaves are true. `fields`: those of the picture that have twigs. The others have a flower or a single leaf. */
export type Twigs = { twig: number; fields: number[] };
/** Writes the repeats into a finished mesh. */
export function trueLeaves(mesh: Mesh, from: number, { twig, fields }: Twigs) {
  const { uv } = mesh, code = (metres: number, whole: number) => Math.max(1, Math.min(most, Math.round(metres / whole * steps)));
  leafQuads(mesh, from, (corners, along, across) => {
    const ka = code(along, twig), kb = code(across, twig * 2 * sprayWidth);
    let x = 0, y = 0;
    for (const i of corners) { x += uv[i * 2]; y += -.001 - uv[i * 2 + 1]; }
    const right = x / corners.size > .5 ? 1 : 0, upper = y / corners.size > .5 ? 1 : 0;
    if (!fields.includes(right + 2 * upper)) return;
    for (const i of corners) {
      const s = Math.max(0, Math.min(1, uv[i * 2] * 2 - right)), t = Math.max(0, Math.min(1, (-.001 - uv[i * 2 + 1]) * 2 - upper));
      uv[i * 2] = 2 * (1 + right + 2 * upper + 4 * kb) + s;
      uv[i * 2 + 1] = -(.001 + 2 * ka + t);
    }
  });
}
/**
 * Whole twigs, and up to a fifth more: the foot of a twig's picture and its two sides are bare, so no leaf is cut, and none is ever more than a
 * quarter too large or too small. Where the quad is smaller than a twig, a part of one: a sapling has fewer leaves, not smaller ones.
 */
const repeats = (k: number, scale: number) => { const n = k / steps * scale, whole = Math.floor(n + .5); return n < 1 ? Math.max(.2, n) : Math.max(whole, Math.min(n, whole + .2)); };
/** One corner, as the shader unpacks it: where it is on the repeated picture, and in which field. */
export function unpackLeaf(u: number, v: number, scale = 1): { x: number; y: number; field: number } {
  if (u < 2) return { x: u, y: -.001 - v, field: -1 };
  const a = Math.floor(u / 2), b = Math.floor((-.001 - v) / 2 + 1e-5), code = a - 1;
  const across = repeats(Math.floor(code / 4), scale);
  // The part of a twig comes from its middle, where the stem is, and what is over goes to both sides.
  return { x: (u - 2 * a) * across + (across < 1 ? .5 - across / 2 : 1 - (across % 1) / 2), y: Math.max(0, -.001 - v - 2 * b) * repeats(b, scale), field: code % 4 };
}
/** From there to a point of the leaf picture, 0 to 1. Every second twig is turned over, so that a row of them doesn't show. */
export function leafAt(x: number, y: number, field: number): [number, number] {
  if (field < 0) return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
  const i = Math.floor(x), j = Math.floor(y), s = (i + j) % 2 ? 1 - (x - i) : x - i;
  return [(field % 2 + Math.max(.006, Math.min(.994, s))) / 2, (Math.floor(field / 2) + Math.max(.006, Math.min(.994, y - j))) / 2];
}
/** Back to one twig on each quad, for a file of another program. */
export function plainLeaves(uv: Float32Array) {
  for (let i = 0; i < uv.length; i += 2) if (uv[i + 1] < 0) {
    const { field } = unpackLeaf(uv[i], uv[i + 1]);
    // The corners of a quad: its near one is at the start of the picture, its far one at the end.
    if (field >= 0) { uv[i] = (field % 2 + (uv[i] % 2)) / 2; uv[i + 1] = -.001 - (Math.floor(field / 2) + (-.001 - uv[i + 1] + 1e-5) % 2) / 2; }
  }
}

/** After `#include <uv_vertex>`. A larger plant shows more twigs, by its own scale. No varying is added: the field goes with u, 64 apart. */
export const leafVertex = `
  if (uv.y < 0. && uv.x >= 2.) {
    float leafCode = floor(uv.x * .5), leafAlong = floor((-.001 - uv.y) * .5 + .00001), leafScale = 1.;
    #ifdef USE_INSTANCING
      leafScale = length(instanceMatrix[1].xyz);
    #endif
    vec2 leafIn = vec2(uv.x - 2. * leafCode, max(0., -.001 - uv.y - 2. * leafAlong));
    vec2 leafMany = vec2(floor((leafCode - 1.) * .25), leafAlong) * leafScale / ${steps}.;
    vec2 leafWhole = floor(leafMany + .5);
    leafMany = mix(max(leafMany, .2), max(leafWhole, min(leafMany, leafWhole + .2)), step(1., leafMany));
    vMapUv = vec2(leafIn.x * leafMany.x + (leafMany.x < 1. ? .5 - .5 * leafMany.x : 1. - .5 * fract(leafMany.x)) + 64. * (1. + mod(leafCode - 1., 4.)), -.001 - leafIn.y * leafMany.y);
  }
`;
/** In place of the map's own lookup: bark in the lower half of the atlas, leaves in the upper. `oneLeaf`: no twig, so its back is a leaf's back. */
export const leafFragment = `
  bool blade = vMapUv.y < 0., oneLeaf = blade && vMapUv.x < 32.;
  vec2 tile, tileStep = vec2(1., .5);
  if (blade) {
    tile = vec2(vMapUv.x, -.001 - vMapUv.y);
    float field = floor(tile.x / 64.) - 1.;
    if (field >= 0.) {
      tile.x -= 64. * (field + 1.);
      vec2 cell = floor(tile);
      tile -= cell;
      if (mod(cell.x + cell.y, 2.) > .5) tile.x = 1. - tile.x;
      tile = .5 * (vec2(mod(field, 2.), floor(field * .5)) + clamp(tile, .006, .994));
      tileStep = vec2(.5, .25);
    } else tile = clamp(tile, .002, .998);
  } else tile = fract(vMapUv);
  tile.y = (blade ? .5 : 0.) + .5 * clamp(tile.y, .002, .998);
  // Gradients must be taken before wrapping, or each seam reads the coarsest mip.
  diffuseColor *= textureGrad(map, tile, dFdx(vMapUv) * tileStep, dFdy(vMapUv) * tileStep);
`;
