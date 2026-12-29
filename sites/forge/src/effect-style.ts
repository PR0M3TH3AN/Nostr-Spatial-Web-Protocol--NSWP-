import * as T from "three";
import { preset, type Burst, type Effects, type Layer, type Recipe, type Site } from "./fx-data.js";
import { hazeNumbers, layerNumbers, lightNumbers, type Floor, type HazeSettings, type LayerNumber, type LightSettings, type Look } from "./effect-fields.js";

/** A layer with every setting written out, as the engine plays it and the editor shows it. */
export type FullLayer = Omit<Layer, "look" | "floor" | LayerNumber> & Record<LayerNumber, number> & { look: Look; floor: Floor };
/** An effect with every setting written out. */
export type FullEffect = {
  layers: FullLayer[];
  stain: NonNullable<Recipe["stain"]>; sound: NonNullable<Recipe["sound"]>; volume: number;
  light?: LightSettings; haze?: HazeSettings; burns: boolean;
  /** Each particle is born on its own place along a painted stroke, as flames are. Otherwise a whole puff shares one. */
  each: boolean;
};

const usual = Object.fromEntries(Object.entries(layerNumbers).map(([k, r]) => [k, r[2]])) as Record<LayerNumber, number>;
export const usualLight = Object.fromEntries(Object.entries(lightNumbers).map(([k, r]) => [k, r[2]])) as LightSettings;
export const usualHaze = Object.fromEntries(Object.entries(hazeNumbers).map(([k, r]) => [k, r[2]])) as HazeSettings;
/** How wide a disc or a box was before its size could be set. */
const wide = { Point: 0, Disc: 350, Box: 1000, Cone: 0, Ring: 350, Ball: 0 } as const;

/**
 * What makes a flame a flame. All of it was fixed in the fire's own code until the particle editor. These are its settings,
 * and nothing else in the engine knows a fire from any other effect.
 */
export const flame = {
  look: "Flame", glow: 28, wide: 151, tall: 216, sway: 100, heart: 100, heartTint: 0x80a818,
  lift: 35, pull: 100, weave: 200, cool: 100,
} as const satisfies Partial<FullLayer>;
const crisp: readonly Burst[] = ["Chips", "Shards", "Sparks"];

/** What a layer has where it says nothing. A built-in effect has its own usual values, an effect of one's own the plain ones. */
export function usualLayer(shape: Layer["shape"], burst?: Burst): Omit<FullLayer, keyof ReturnType<typeof preset>> {
  const area = burst === "Fire" && shape === "Cone" ? 190 : wide[shape];
  return {
    ...usual, look: "Soft", floor: "None", area, high: shape === "Box" ? 250 : 0,
    ...(burst === "Fire" ? flame : burst && crisp.includes(burst) ? { edge: 68 } : {}),
  };
}
const fill = (l: Layer, burst?: Burst): FullLayer => ({ ...usualLayer(l.shape, burst), ...l });

/** The layers a built-in effect brings along when nobody has changed them: a fire throws embers and smokes. */
// Only the original, implicit Fire companions used the global random sequence.
const implicit = new WeakSet<FullEffect>();
export const legacyCompany = (style: FullEffect) => implicit.has(style);
/** Layers of a built-in effect that has none of the editor's own: what an older world may hold. */
const older = new WeakSet<FullLayer>();
export const fromBefore = (l: FullLayer) => older.has(l);
const company: Partial<Record<Burst, [Burst, number][]>> = { Fire: [["Embers", 8], ["Smoke", 16]] };

const lit = (light?: LightSettings, haze?: HazeSettings) => ({ ...(light?.power ? { light } : {}), ...(haze?.strength ? { haze } : {}) });
function builtIn(kit: Effects | undefined, burst: Burst): FullEffect {
  const usualOnes = preset(burst), r = kit?.recipes?.[burst];
  const first: Recipe = { ...(r ?? usualOnes) };
  // They follow the world's own embers and smoke, as they always did, until the maker gives the fire layers of its own.
  const also = r?.also?.map((l) => fill(l)) ??
    (company[burst] ?? []).map(([key, every]) => ({ ...builtIn(kit, key).layers[0], every, title: key }));
  const hot = burst === "Fire";
  const style = {
    layers: [fill(layerOf(first), burst), ...also],
    stain: r?.stain ?? usualOnes.stain, sound: r?.sound ?? usualOnes.sound, volume: r?.volume ?? usualOnes.volume,
    ...lit(r?.light ?? (hot ? usualLight : undefined), r?.haze ?? (hot ? usualHaze : undefined)),
    burns: (r?.burns ?? Number(hot)) > 0, each: hot || !!also.length,
  };
  if (hot && !r?.also) implicit.add(style);
  if (!r?.also) for (const l of style.layers) older.add(l);
  return style;
}
/** Only what belongs to the layer, without what belongs to the effect as a whole. */
export function layerOf(r: Recipe): Layer {
  const { stain: _s, sound: _o, volume: _v, light: _l, haze: _h, burns: _b, also: _a, id: _i, name: _n, ...layer } = r as Recipe & { id?: number; name?: string };
  return layer;
}
function ownEffect(r: Recipe): FullEffect {
  const also = r.also ?? [];
  return {
    layers: [fill(layerOf(r)), ...also.map((l) => fill(l))],
    stain: r.stain ?? "None", sound: r.sound ?? "Silent", volume: r.volume ?? 55,
    ...lit(r.light, r.haze), burns: !!r.burns, each: true,
  };
}
const known = new WeakMap<Effects, Map<Burst | number, FullEffect>>();
const plain: Effects = {};
/** The effect a placement plays, every setting written out. One whose effect was deleted plays the built-in one nearest to it. */
export function styleOf(kit: Effects | undefined, key: Burst | Pick<Site, "burst" | "own">): FullEffect {
  const palette = kit ?? plain, burst = typeof key === "string" ? key : key.burst;
  const own = typeof key === "string" || key.own === undefined ? undefined : palette.own?.find((e) => e.id === key.own);
  let map = known.get(palette);
  if (!map) known.set(palette, (map = new Map()));
  const id = own ? own.id : burst;
  let style = map.get(id);
  if (!style) map.set(id, (style = own ? ownEffect(own) : builtIn(palette, burst)));
  return style;
}

/** One effect written out as an effect of one's own: the same settings, with nothing left to a built-in one. */
export function writtenOut(style: FullEffect): Recipe {
  const layer = (l: FullLayer): Layer => slim(l);
  return {
    ...layer(style.layers[0]), stain: style.stain, sound: style.sound, volume: style.volume,
    ...(style.light ? { light: { ...style.light } } : {}), ...(style.haze ? { haze: { ...style.haze } } : {}),
    ...(style.burns ? { burns: 1 } : {}),
    ...(style.layers.length > 1 ? { also: style.layers.slice(1).map(layer) } : {}),
  };
}
/** Leaves out what an effect of one's own has anyway, so a saved world says only what a maker chose. */
export function slim(l: Layer): Layer {
  const usualOnes = usualLayer(l.shape) as Record<string, unknown>, out = { ...l } as Record<string, unknown>;
  for (const k of Object.keys(usualOnes)) if (out[k] === usualOnes[k] || out[k] === undefined) delete out[k];
  if (out.mid === undefined) { delete out.mid; delete out.midAt; }
  if (out.title === undefined) delete out.title;
  return out as unknown as Layer;
}
/** The built-in effect nearest to one of a maker's own, for pictures and lists that know only those. */
export function nearest(r: Recipe): Burst {
  if (r.burns || r.light?.power) return "Fire";
  const soft = r.start > 120 || r.end > 200;
  return soft ? (r.gravity < -3 ? "Splash" : "Smoke") : r.gravity < -3 ? "Chips" : "Embers";
}
/** The colors a particle passes, worked out once for each layer. */
const inks = new WeakMap<FullLayer, { from: T.Color; mid?: T.Color; to: T.Color }>();
export function inkOf(l: FullLayer) {
  let ink = inks.get(l);
  if (!ink) inks.set(l, (ink = { from: new T.Color(l.tint), to: new T.Color(l.fade), ...(l.mid !== undefined ? { mid: new T.Color(l.mid) } : {}) }));
  return ink;
}
