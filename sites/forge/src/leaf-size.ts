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
 * Whole twigs, none more than a quarter too large or too small. What is over, up to a fifth of one, is bare stem at the foot (`spare`): at the tip it
 * would be the start of another twig, hovering. A quad somewhat smaller than a twig has the whole of it, a much smaller one a part.
 */
const repeats = (n: number) => { const whole = Math.floor(n + .5); return n < 1 ? Math.max(.2, Math.min(1, n / .75)) : Math.max(whole, Math.min(n, whole + .2)); };
const spare = (n: number) => n < 1 ? 0 : repeats(n) - Math.floor(n + .5);
/** How light the stem of a shoot is beside the bark. */
export const stemTone = .4;
/**
 * How the twigs lie on a quad. Side by side in rows, as a wallpaper, only the middle row would grow from the branch: the others hover, and the quad's
 * straight edge shows. So a quad wide enough is a shoot as it grows: a stem from the foot, a twig at its tip and twigs off to both sides, one behind the
 * other where there is room for two. On a large one (a tall tree's) the side shoots are uneven, shorter towards the tip and with sky between them, or its
 * straight edges would show again from far off. No point is looked up twice, and every twig sits on the stem. A narrow quad is one shoot, twig after twig,
 * and a very long one (a willow's) hangs in strands.
 */
const strands = (a: number, b: number) => a < 1.25 || b < 1 || b > 2.5 * a;
export type Shoot = { /** From the middle, in widths of a twig. */ x: number; /** From the foot, in lengths of one. */ y: number; field: number; /** How wide, as a step of `sizeOf`, or how many strands. */ a: number; /** How long, as such a step; 0 for strands. */ b: number };
/** Up to 16 twigs in 31 steps, 57 in 63, fine at first. */
const sizeOf = (step: number) => step * (step + 10) / 80, stepOf = (size: number) => Math.floor(Math.sqrt(25 + 80 * size) - 5 + 1e-4);
/** One corner, as the shader unpacks it: where it is on the quad, in which field, and how large the quad is. */
export function unpackLeaf(u: number, v: number, scale = 1): Shoot {
  if (u < 2) return { x: u, y: -.001 - v, field: -1, a: 0, b: 0 };
  const cu = Math.floor(u / 2), cv = Math.floor((-.001 - v) / 2 + 1e-5), code = cu - 1;
  const a = Math.min(60, Math.floor(code / 4) * scale / steps), b = Math.min(60, cv * scale / steps), plain = strands(a, b);
  return {
    x: (u - 2 * cu - .5) * (plain && a < 1 ? repeats(a) : a), y: Math.max(0, -.001 - v - 2 * cv) * (plain ? repeats(b) : b) - (plain ? spare(b) : 0), field: code % 4,
    a: plain ? Math.max(1, Math.min(31, Math.floor(a + .5))) : Math.min(31, stepOf(a)), b: plain ? 0 : Math.min(63, stepOf(b)),
  };
}
/** From there to a point of the leaf picture, 0 to 1. "stem": wood. Nothing: no leaf here. Every second twig is turned over, so that a row of them doesn't show. */
export function leafAt(x: number, y: number, { field, a, b }: Pick<Shoot, "field" | "a" | "b">): [number, number] | "stem" | undefined {
  if (field < 0) return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
  let s: number, t: number, odd: number;
  if (!b) {
    const col = Math.floor(x + a / 2), row = Math.floor(y);
    if (col < 0 || col >= a) return;
    s = x + a / 2 - col;
    if (y < 0) return Math.abs(s - .5) < .014 ? "stem" : undefined;
    t = y - row; odd = col + row;
  } else {
    const half = sprayWidth * sizeOf(a), long = sizeOf(b), n = Math.max(1, Math.floor(half / .76 + .1)), g = Math.max(.8, Math.min(1.2, half / (.8 * n), long / 1.43));
    const sine = Math.min(.8, half / g / n), cosine = Math.sqrt(1 - sine * sine), loose = Math.min(1.45, 1 + .13 * (n - 1)), gap = 2 * sprayWidth * loose / sine, top = long / g - 1;
    const px = x * 2 * sprayWidth / g, py = y / g, off = px < 0 && top > 1 ? .3 : 0, out = Math.abs(px);
    if (out < .012 && py < top + .1) return "stem";
    const down = (top - py + out * cosine / sine) / gap - off;
    if (down < 0) { s = px / (2 * sprayWidth) + .5; t = py - top; odd = 0; if (s < 0 || s > 1 || t < 0 || t > 1) return; }
    else {
      const k = Math.floor(down), foot = top - (k + .5 + off) * gap, along = out * sine + (py - foot) * cosine, j = Math.floor(along);
      const uneven = (k * .618 + field * .27 + (px < 0 ? .41 : 0)) % 1;
      if (j < 0 || j >= Math.max(1, Math.round(n * (1 - .45 * uneven))) || j > k || foot < -.18) return;
      s = (k + .5 - down) * loose + .5; if (s < 0 || s > 1) return; t = along - j; odd = k + j + (px < 0 ? 1 : 0);
    }
  }
  if (odd % 2) s = 1 - s;
  return [(field % 2 + Math.max(.006, Math.min(.994, s))) / 2, (Math.floor(field / 2) + Math.max(.006, Math.min(.994, t))) / 2];
}
/** Back to one twig on each quad, for a file of another program. */
export function plainLeaves(uv: Float32Array) {
  for (let i = 0; i < uv.length; i += 2) if (uv[i + 1] < 0) {
    const { field } = unpackLeaf(uv[i], uv[i + 1]);
    // The corners of a quad: its near one is at the start of the picture, its far one at the end.
    if (field >= 0) { uv[i] = (field % 2 + (uv[i] % 2)) / 2; uv[i + 1] = -.001 - (Math.floor(field / 2) + (-.001 - uv[i + 1] + 1e-5) % 2) / 2; }
  }
}

/**
 * After `#include <uv_vertex>`. A larger plant shows more twigs, by its own scale. No varying is added: the field and the quad's width go with u, its
 * length with v, 64 apart.
 */
export const leafVertex = `
  if (uv.y < 0. && uv.x >= 2.) {
    float leafCode = floor(uv.x * .5), leafAlong = floor((-.001 - uv.y) * .5 + .00001), leafScale = 1., leafStart = 0.;
    #ifdef USE_INSTANCING
      leafScale = length(instanceMatrix[1].xyz);
    #endif
    vec2 leafIn = vec2(uv.x - 2. * leafCode - .5, max(0., -.001 - uv.y - 2. * leafAlong));
    vec2 leafMany = min(vec2(60.), vec2(floor((leafCode - 1.) * .25), leafAlong) * leafScale / ${steps}.), leafSize = min(floor(sqrt(25. + 80. * leafMany) - 4.9999), vec2(31., 63.));
    if (leafMany.x < 1.25 || leafMany.y < 1. || leafMany.y > 2.5 * leafMany.x) {
      float leafWhole = floor(leafMany.y + .5), leafLong = leafMany.y;
      if (leafMany.x < 1.) leafMany.x = min(1., leafMany.x / .75);
      leafSize = vec2(clamp(floor(leafMany.x + .5), 1., 31.), 0.);
      leafMany.y = leafLong < 1. ? min(1., leafLong / .75) : max(leafWhole, min(leafLong, leafWhole + .2));
      // One more, or the spare stem at the foot would be a texture coordinate of bark.
      leafStart = leafLong < 1. ? 1. : 1. - leafMany.y + leafWhole;
    }
    leafMany = max(leafMany, .2);
    vMapUv = vec2(leafIn.x * leafMany.x + 32. + 64. * (1. + mod(leafCode - 1., 4.) + 4. * leafSize.x), -.001 - leafIn.y * leafMany.y - leafStart - 64. * leafSize.y);
  }
`;
/**
 * In place of the map's own lookup: bark in the lower half of the atlas, leaves in the upper. `oneLeaf`: no twig, so its back is a leaf's back.
 * The same steps as `leafAt`; a point without a leaf goes by its alpha.
 */
export const leafFragment = `
  bool blade = vMapUv.y < 0., oneLeaf = blade && vMapUv.x < 32., leafStem = false;
  vec2 tile, tileStep = vec2(1., .5);
  float leafShown = 1.;
  if (blade) {
    tile = vec2(vMapUv.x, -.001 - vMapUv.y);
    float code = floor(tile.x / 64.) - 1.;
    if (code >= 0.) {
      float field = mod(code, 4.), odd, wide = floor(code * .25), high = floor(tile.y / 64. + .0001);
      vec2 at = vec2(tile.x - 64. * (code + 1.) - 32., tile.y - 64. * high);
      if (high < .5) {
        at += vec2(.5 * wide, -1.);
        vec2 cell = floor(at);
        leafShown = step(0., cell.x) * step(cell.x, wide - .5);
        tile = at - cell; odd = abs(cell.x + cell.y);
        if (at.y < 0.) { leafStem = leafShown > .5 && abs(tile.x - .5) < .014; leafShown = 0.; }
      } else {
        float wing = ${sprayWidth} * wide * (wide + 10.) / 80., span = high * (high + 10.) / 80., n = max(1., floor(wing / .76 + .1)), g = clamp(min(wing / (.8 * n), span / 1.43), .8, 1.2);
        float sine = min(.8, wing / g / n), cosine = sqrt(1. - sine * sine), loose = min(1.45, 1. + .13 * (n - 1.)), gap = ${2 * sprayWidth} * loose / sine, top = span / g - 1.;
        at *= vec2(${2 * sprayWidth}, 1.) / g;
        float off = at.x < 0. && top > 1. ? .3 : 0., out1 = abs(at.x), down = (top - at.y + out1 * cosine / sine) / gap - off;
        leafStem = out1 < .012 && at.y < top + .1;
        if (down < 0.) {
          tile = vec2(at.x / ${2 * sprayWidth} + .5, at.y - top); odd = 0.;
          leafShown = step(abs(tile.x - .5), .5) * step(abs(tile.y - .5), .5);
        } else {
          float k = floor(down), foot = top - (k + .5 + off) * gap, along = out1 * sine + (at.y - foot) * cosine, j = floor(along);
          float uneven = fract(k * .618 + field * .27 + (at.x < 0. ? .41 : 0.));
          leafShown = step(0., j) * step(j, min(max(1., floor(n * (1. - .45 * uneven) + .5)) - .5, k + .5)) * step(-.18, foot);
          tile = vec2((k + .5 - down) * loose + .5, along - j);
          leafShown *= step(abs(tile.x - .5), .5); odd = k + j + (at.x < 0. ? 1. : 0.);
        }
      }
      if (mod(odd, 2.) > .5) tile.x = 1. - tile.x;
      tile = .5 * (vec2(mod(field, 2.), floor(field * .5)) + clamp(tile, .006, .994));
      tileStep = vec2(.5, .25);
      if (leafStem) { tile = fract(at * vec2(8., 1.)); leafShown = 1.; }
    } else tile = clamp(tile, .002, .998);
  } else tile = fract(vMapUv);
  tile.y = (blade && !leafStem ? .5 : 0.) + .5 * clamp(tile.y, .002, .998);
  // Gradients must be taken before wrapping, or each seam reads the coarsest mip.
  diffuseColor *= textureGrad(map, tile, dFdx(vMapUv) * tileStep, dFdy(vMapUv) * tileStep);
  // Young wood is dark, a birch's too.
  if (leafStem) diffuseColor.rgb *= ${stemTone};
  diffuseColor.a *= leafShown;
`;
