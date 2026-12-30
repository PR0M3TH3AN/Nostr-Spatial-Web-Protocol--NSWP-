import * as T from "three";

/**
 * How dark it is inside a wood. For each two metres of the map: how much of the sky the trees around it leave open, not only the one
 * above, and how tall they stand. It is worked out once with the plants, in the worker where there is one, and read once for each corner
 * of the ground and once for each plant. So no point of the picture reads a texture more, and it holds with the sun's shadows off.
 */
export type WoodMap = { side: number; width: number; data: Float32Array };
export type WoodTree = { x: number; z: number; y: number; height: number };
/** Metres from the middle of a place to the farthest tree that counts for it. */
export const woodReach = 12;
const cell = 2, tallest = 40;

/** A running mean over `n` cells to each side, along rows or columns. Beyond the edge of the map there is open sky. */
function spread(from: Float32Array, to: Float32Array, side: number, n: number, step: number, line: number) {
  for (let j = 0; j < side; j++) {
    let sum = 0;
    for (let i = 0; i < Math.min(n, side); i++) sum += from[j * line + i * step]!;
    for (let i = 0; i < side; i++) {
      if (i + n < side) sum += from[j * line + (i + n) * step]!;
      if (i - n - 1 >= 0) sum -= from[j * line + (i - n - 1) * step]!;
      to[j * line + i * step] = Math.max(0, sum) / (2 * n + 1);
    }
  }
}

/** `width` in metres, places and heights in metres. Four numbers a cell: open sky at the foot, height of the wood, height of its ground, 1. */
export function woodMap(trees: Iterable<WoodTree>, width: number): WoodMap | undefined {
  const steps = woodSteps(trees, width);
  for (;;) { const { done, value } = steps.next(); if (done) return value; }
}
/** The same map, a piece at a time: in a large world all at once holds up a picture. */
export function* woodSteps(trees: Iterable<WoodTree>, width: number): Generator<void, WoodMap | undefined> {
  const side = Math.max(16, Math.round(width / cell)), size = width / side, cells = side * side;
  const leaves = new Float32Array(cells), tall = new Float32Array(cells), ground = new Float32Array(cells);
  let any = false, many = 0;
  for (const { x, z, y, height } of trees) {
    if (!(++many % 1024)) yield;
    if (!(height > 1) || !Number.isFinite(y)) continue;
    // The crown's own ground, shared between the four cells it stands nearest to, so that the map doesn't jump with the grid.
    const crown = Math.min(7, height * .3), area = Math.PI * crown * crown / (size * size);
    const u = x / size + side / 2 - .5, v = z / size + side / 2 - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    for (const [p, q, w] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]] as const) {
      if (p < 0 || q < 0 || p >= side || q >= side) continue;
      const at = q * side + p, share = area * w;
      leaves[at] += share; tall[at] += share * Math.min(tallest, height); ground[at] += share * y;
      any = true;
    }
  }
  if (!any) return;
  // Two running means after each other weigh near trees more than far ones, at the price of one read for each cell.
  const n = Math.max(1, Math.round(woodReach / 2 / size)), back = new Float32Array(cells);
  for (const field of [leaves, tall, ground]) for (let pass = 0; pass < 2; pass++) {
    spread(field, back, side, n, 1, side);
    yield;
    spread(back, field, side, n, side, 1);
    yield;
  }
  const data = new Float32Array(cells * 4);
  // A tree by itself, or two, make no wood: their own shade is drawn already.
  for (let k = 0; k < cells; k++) {
    if (!(k % 16384)) yield;
    const d = leaves[k]!, some = d > 1e-5;
    data[4 * k] = some ? Math.exp(-5.5 * Math.max(0, d - .18)) : 1;
    data[4 * k + 1] = some ? tall[k]! / d : 0;
    data[4 * k + 2] = some ? ground[k]! / d : 0;
    data[4 * k + 3] = 1;
  }
  return { side, width, data };
}

/** The open sky at the foot of a place and the height of the wood there, for one plant. */
export function woodAt(map: WoodMap | undefined, x: number, z: number, out = { open: 1, height: 0 }) {
  out.open = 1; out.height = 0;
  if (!map) return out;
  const { side, width, data } = map, last = side - 1;
  const u = Math.min(last, Math.max(0, (x / width + .5) * side - .5)), v = Math.min(last, Math.max(0, (z / width + .5) * side - .5));
  const i = Math.min(last - 1, Math.floor(u)), j = Math.min(last - 1, Math.floor(v)), a = u - i, b = v - j;
  const mix = (k: number) => {
    const at = 4 * (j * side + i) + k, below = at + 4 * side;
    return (data[at]! * (1 - a) + data[at + 4]! * a) * (1 - b) + (data[below]! * (1 - a) + data[below + 4]! * a) * b;
  };
  out.open = mix(0); out.height = mix(1);
  return out;
}

const half = T.DataUtils.toHalfFloat;
/** What the ground and the plants share: the map, how wide it is, and how strong the shade of a wood is by this sky. */
export class WoodShade {
  map?: WoodMap;
  readonly uniforms = { woodField: { value: WoodShade.texture() }, woodWidth: { value: 0 }, woodPower: { value: 0 } };
  /** The builder's own amount for the shade of trees, and the sky's. */
  private trees = 1; private sky = 1;
  private static texture(map?: WoodMap, data = new Uint16Array(4 * (map?.side ?? 1) ** 2)) {
    const side = map?.side ?? 1;
    if (!map) data[0] = data[3] = half(1);
    const t = new T.DataTexture(data, side, side, T.RGBAFormat, T.HalfFloatType);
    t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
    return t;
  }
  set(map?: WoodMap) { for (const _ of this.renew(map)); }
  /** Puts this map in place of the one before, a piece at a time. The one before is drawn until the last piece is done. */
  *renew(map?: WoodMap): Generator<void, void> {
    if (!map && !this.map) return;
    const data = map && new Uint16Array(map.data.length);
    if (map && data) for (let i = 0; i < data.length; i++) { if (i && !(i % 32768)) yield; data[i] = half(map.data[i]!); }
    this.map = map;
    this.uniforms.woodField.value.dispose();
    this.uniforms.woodField.value = WoodShade.texture(map, data);
    this.uniforms.woodWidth.value = map?.width ?? 0;
  }
  /** `trees` as a builder sets it, 68 of 100 by itself, which is the full amount here. */
  amount(trees = 68) { this.trees = Math.min(1.25, trees / 68); this.power(); }
  under(sky: number) { this.sky = sky; this.power(); }
  private power() { this.uniforms.woodPower.value = this.trees * this.sky; }
}

/** Open sky at a height: that of the foot far up into the crowns, whose undersides are dark, and all of it at the top of the wood. */
export const woodVertex = `
  float forgeOpen(float foot, float tall, float up) { float t = clamp(up / max(tall, .5), 0., 1.); t *= t; return mix(foot, 1., t * t); }
`;
/** What of the light is left. The sky's light goes most; part of the sun always reaches the ground of a wood, and it is never black. */
const left = `
  float woodDark = clamp((1. - vForgeOpen) * woodPower, 0., 1.) * (1. - INSIDE);
  float woodSky = 1. - .72 * woodDark, woodSun = 1. - .82 * woodDark, woodLeaf = 1. - min(1., 1.3 * woodDark);`;
export const woodPars = "uniform float woodPower; varying float vForgeOpen;\n";

/**
 * The same light, less of it inside a wood. Where the sun's own shadow is drawn the darker of the two counts, not both. Lamps
 * keep all of theirs, and rooms stay as they are: `inside` says how far a point is in one.
 */
export function inWood(lighting: string, inside = "0.") {
  const info = "getDirectionalLightInfo( directionalLight, directLight );", from = lighting.indexOf(info), re = lighting.indexOf("RE_Direct(", from), sky = "irradiance *= skyHere;";
  const start = "float sunHere = 1.0, skyHere = 1.0;";
  if (from < 0 || re < 0 || !lighting.includes(sky) || !lighting.includes(start)) throw Error("The light shader has changed.");
  return left.replace("INSIDE", inside) + (lighting.slice(0, re) + "directLight.color *= min(1., woodSun / max(sunHere, .01));\n\t\t" + lighting.slice(re)).replace(sky, "irradiance *= min(skyHere, woodSky);");
}
