import { closeKind } from "./ground-kinds.js";
import { cliffAngle, original, regionPaint, waters, type Paint } from "./catalog.js";
import { highland, mineralColors } from "./geology.js";
import { pavements } from "./road-data.js";
import { groundMaterialOf, type Grain, type GroundMaterial } from "./terrain-library.js";
import { maxGroundLayers, type GroundLayer } from "./terrain-layers.js";
export { maxGroundLayers, groundLayers, heightLimits, type GroundLayer } from "./terrain-layers.js";

/** What a layer does when it doesn't say. */
export const layerDefaults = { slopeFade: 6, heightFade: 1000, breakup: 20, coverage: 100, worn: 0 } as const;

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
type RGB = [number, number, number];
const fromHex = (h: number): RGB => [linear(((h >> 16) & 255) / 255), linear(((h >> 8) & 255) / 255), linear((h & 255) / 255)];
export const toHex = (c: readonly number[]) =>
  c.reduce((v, x) => v * 256 + Math.round(255 * Math.min(1, Math.max(0, gamma(Math.max(0, x))))), 0);
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const thousandths = (c: number[]): RGB => [c[0]! / 1000, c[1]! / 1000, c[2]! / 1000];

export type Look = { rgb: RGB; grain: Grain; slot?: GroundMaterial["slot"] };
/** The colour and grain a layer draws with in this world. */
export function lookOf(p: Paint, layer: Pick<GroundLayer, "material" | "color">): Look {
  const m = groundMaterialOf(layer.material)!;
  if (!m.slot) return { rgb: fromHex(layer.color ?? m.color), grain: m.grain };
  const own = p.finishes?.[m.slot]?.color,
    g = p.geology;
  let rgb: RGB, grain: Grain = m.grain;
  // As weathering.ts mixes them for a world without layers of its own, so switching to layers keeps the look.
  if (m.slot === "grass") {
    const turf = thousandths(p.grass);
    if (g) {
      const carpet = fromHex(mineralColors[g.cover]);
      rgb = g.cover === "meadow" ? mix(turf, carpet, 0.36) : carpet;
      grain = groundMaterialOf(g.cover)?.grain ?? grain;
    } else rgb = turf;
  } else if (m.slot === "soil") {
    const soil: RGB = p.soil ? thousandths(p.soil) : [(p.rock[0]! * 0.64) / 1000, (p.rock[1]! * 0.44) / 1000, (p.rock[2]! * 0.3) / 1000];
    rgb = g ? mix(fromHex(mineralColors[g.soil]), soil, 0.15) : soil;
    if (g) grain = groundMaterialOf(g.soil)?.grain ?? grain;
  } else if (m.slot === "rock") {
    const rock = thousandths(p.rock);
    rgb = g ? mix(fromHex(mineralColors[g.stone]), rock, 0.19) : rock;
    if (g) grain = groundMaterialOf(g.stone)?.grain ?? grain;
  } else if (m.slot === "sand") rgb = fromHex(waters[p.water ?? "Lagoon"][2]);
  else if (m.slot === "accent") rgb = fromHex(mineralColors[(g ?? highland).accent]);
  else rgb = fromHex(pavements[m.slot as keyof typeof pavements]);
  if (own !== undefined) rgb = fromHex(own);
  if (layer.color !== undefined) rgb = fromHex(layer.color);
  return { rgb, grain, slot: m.slot };
}
/** The average of each pattern over open ground, for a flat swatch of a material. */
const typical: Record<string, number> = { turf: 0.4, grit: 0.5, chip: 0.5, grain: 0, ridges: 0.57, beds: 0.78, cracks: 0.57, ripples: 0, bed: 0.4 };
/** What a layer looks like on average, as an sRGB number, for swatches, the chart and small maps. */
export function swatchOf(p: Paint, layer: Pick<GroundLayer, "material" | "color">) {
  const { rgb, grain } = lookOf(p, layer);
  let v = grain.base;
  for (const [k, t] of Object.entries(typical)) v += t * (grain[k as keyof Grain] ?? 0);
  return toHex(rgb.map((c) => c * v));
}

/**
 * The layers of an area, bottom first: 0 is the world, 1–3 the painted areas. An area without layers of its own has
 * the four rules every world had before (cover, earth, rock and snow), written as layers.
 */
export function layersOf(p: Paint | undefined, area = 0): GroundLayer[] {
  const q = regionPaint(p ?? original, area);
  if (q.layers) return q.layers;
  const set = area > 0 ? p?.regions?.[area - 1] : undefined;
  const rock = cliffAngle(q),
    earth = q.earthAngle ?? Math.max(0, rock - 8),
    slopeFade = Math.max(1, q.blend ?? 12),
    breakup = q.variation ?? 50;
  // A painted area may have had colours of its own for the three.
  const tint = (key: "cover" | "earth" | "rock") => (set?.[key] !== undefined ? { color: set[key] } : {});
  const out: GroundLayer[] = [
    { material: "world-grass", ...tint("cover") },
    { material: "world-soil", ...tint("earth"), slope: [Math.min(earth, 89), 90], slopeFade, breakup, worn: 27 },
    { material: "world-rock", ...tint("rock"), slope: [Math.min(rock, 89), 90], slopeFade, breakup, worn: 71 },
  ];
  if (q.geology && q.geology.snow < 25000)
    out.push({ material: "snow", slope: [0, 62], slopeFade: 15, height: [q.geology.snow, 384000], heightFade: 800, breakup: 50 });
  return out;
}
/** Whether any area has layers of its own. Until one does, the ground draws exactly as it did before there were any. */
export const hasLayers = (p?: Paint) => !!p?.layers || !!p?.regions?.some((r) => r.layers);

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
/** How much of a layer shows at a slope (degrees) and a height (mm), before the noise: 0 to 1. The shader has the same lines. */
export function layerWeight(l: GroundLayer, slope: number, height: number) {
  let w = l.coverage === undefined ? 1 : l.coverage / 100;
  if (l.slope) {
    const [a, b] = l.slope,
      f = 2 * Math.max(0.5, l.slopeFade ?? layerDefaults.slopeFade);
    w *= smooth(clamp(Math.min(a <= 0 ? 1e4 : slope - a, b >= 90 ? 1e4 : b - slope) / f + 0.5));
  }
  if (l.height) {
    const [a, b] = l.height,
      f = 2 * Math.max(50, l.heightFade ?? layerDefaults.heightFade);
    w *= smooth(clamp(Math.min(height - a, b >= 384000 ? 1e9 : b - height) / f + 0.5));
  }
  return w;
}
/** The share of each layer at a slope and height, in the order of the list. They sum to 1. */
export function layerShares(list: readonly GroundLayer[], slope: number, height: number) {
  const out = list.map(() => 0);
  let left = 1;
  for (let i = list.length - 1; i >= 0 && left > 0; i--) {
    if (list[i]!.off) continue;
    // The bottom layer is under everything, whatever its settings say.
    const w = i ? layerWeight(list[i]!, slope, height) * left : left;
    out[i] = w;
    left -= w;
  }
  return out;
}
/** The colour of the natural ground at a slope and height, for pictures drawn without the ground's own shader. */
export function groundColor(p: Paint, slope: number, height: number, area = 0) {
  const list = layersOf(p, area),
    q = regionPaint(p, area),
    rgb = [0, 0, 0];
  layerShares(list, slope, height).forEach((w, i) => {
    if (!w) return;
    const c = fromHex(swatchOf(q, list[i]!));
    for (let k = 0; k < 3; k++) rgb[k] += w * c[k]!;
  });
  return toHex(rgb);
}

export type StarterSet = { name: string; layers: GroundLayer[] };
/** Whole sets to begin from. They replace the area's list as one step, so one Undo brings the old one back. */
export const starterSets: readonly StarterSet[] = [
  { name: "Alpine", layers: [{ material: "meadow" }, { material: "talus", slope: [26, 90] }, { material: "granite", slope: [34, 90] },
    { material: "snow", slope: [0, 52], height: [16000, 384000], heightFade: 2000, breakup: 35 }] },
  { name: "Red canyon", layers: [{ material: "desert" }, { material: "clay", slope: [16, 90], breakup: 25 }, { material: "sandstone", slope: [28, 90], breakup: 15 }] },
  { name: "Coast", layers: [{ material: "meadow" }, { material: "sand", height: [-128000, 5500], heightFade: 700, breakup: 30 }, { material: "limestone", slope: [32, 90] }] },
  { name: "Volcano", layers: [{ material: "lichen" }, { material: "volcanic", height: [8000, 384000], heightFade: 3000, breakup: 40 }, { material: "basalt", slope: [28, 90], breakup: 15 }] },
  { name: "Winter valley", layers: [{ material: "straw" }, { material: "needles", slope: [14, 90] }, { material: "mossrock", slope: [30, 90] }] },
];

/** Floats of one layer and of the whole block, as the shader lays them out (terrain-shader.ts). */
export const LAYER_FLOATS = 28, LAND_FLOATS = 4 + 4 * maxGroundLayers * LAYER_FLOATS;
/** Every area's layers as the shader reads them, top first. */
export function packLand(p: Paint, slotIndex: (slot: NonNullable<GroundMaterial["slot"]>) => number, into = new Float32Array(LAND_FLOATS)) {
  into.fill(0);
  for (let area = 0; area < 4; area++) {
    const q = regionPaint(p, area),
      all = layersOf(p, area),
      list = all.filter((l, i) => !i || !l.off);
    into[area] = list.length;
    list.reverse().forEach((l, n) => {
      const at = 4 + (area * maxGroundLayers + n) * LAYER_FLOATS,
        bottom = n === list.length - 1,
        slope = (!bottom && l.slope) || [0, 90],
        height = (!bottom && l.height) || [-128000, 384000],
        look = lookOf(q, l),
        g = bedded(look.grain, q, l);
      const far = 1e4;
      into.set([
        slope[0] <= 0 ? -far : slope[0], slope[1] >= 90 ? far : slope[1], 1 / (2 * Math.max(0.5, l.slopeFade ?? layerDefaults.slopeFade)), bottom ? 1 : (l.coverage ?? 100) / 100,
        height[0] <= -128000 ? -far : height[0] / 1000, height[1] >= 384000 ? far : height[1] / 1000, 500 / Math.max(50, l.heightFade ?? layerDefaults.heightFade), bottom ? 0 : (l.worn ?? 0) / 100,
        ...look.rgb, (l.breakup ?? layerDefaults.breakup) / 50,
        g.turf ?? 0, g.grit ?? 0, g.chip ?? 0, g.grain ?? 0,
        g.ridges ?? 0, g.beds ?? 0, g.cracks ?? 0, g.ripples ?? 0,
        g.base, g.bump, look.slot ? slotIndex(look.slot) : -1, g.bed ?? 0,
      ], at);
      {
        const id=l.material==="world-grass"?q.geology?.cover:
          l.material==="world-soil"?q.geology?.soil:
          l.material==="world-accent"?q.geology?.accent:undefined;
        into[at+24]=closeKind(id??l.material);
        into[at+25]=(l.depth??100)/100;
      }
    });
  }
  return into;
}
// The world's own rock shows its layered bands as much as the terrain rules say, as before.
function bedded(g: Grain, p: Paint, l: GroundLayer): Grain {
  if (l.material !== "world-rock" || !p.geology) return g;
  const t = 0.45 * ((p.bedding ?? 65) / 100),
    layered: Grain = { base: 0.2, beds: 0.24, bed: 0.35, cracks: 0.52, grit: 0.25, turf: 0.1, bump: 1 },
    out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(g), ...Object.keys(layered)])) out[k] = (g[k as keyof Grain] ?? 0) * (1 - t) + (layered[k as keyof Grain] ?? 0) * t;
  return out as Grain;
}
