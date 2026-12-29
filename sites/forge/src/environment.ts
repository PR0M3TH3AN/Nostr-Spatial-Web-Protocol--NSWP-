import { deposits, type Mineral } from "./geology.js";

import {streets} from "./road-data.js";
export const slots = ["grass", "soil", "rock", "sand", "accent", "shore", "bed", "gray", "orange", ...streets, "water", "deep"] as const;
export type Slot = (typeof slots)[number];
export const textures = [
  "grain",
  "veins",
  "strata",
  "scales",
  "clouds",
  "turbulence",
  "marble",
  "wood",
  "cells",
  "ridged",
  "brick",
  "planks",
  "image",
] as const;
// Compact, integer-only material recipe. Channels share an evaluator but never
// a mutable sampler. RGB stops are [position %, sRGB]. No executable nodes.
export const blends = ["Normal", "Multiply", "Screen", "Overlay"] as const;
export const mapKeys = ["bump", "rough", "shine", "reflect"] as const;
export type MapKey = (typeof mapKeys)[number];
export type Noise = [
  pattern: number,
  size: number,
  seed: number,
  contrast: number,
  warp: number,
  rotation: number,
  detail: number,
];
export type Stop = [position: number, color: number];
export type PaintLayer = {
  noise: Noise;
  ramp: Stop[];
  blend: (typeof blends)[number];
  opacity: number;
  off?: true;
  mask?: [source: Noise, threshold: number, feather: number, invert: 0 | 1];
} & Partial<Record<MapKey, [source: Noise, low: number, high: number]>>;
export const maxLayers = 4,
  maxStops = 6;
export type FinishLayer = {
  layers?: PaintLayer[];
  color?: number;
  seed?: number;
  contrast?: number;
  warp?: number;
  octave?: number;
  tint?: number;
  rotate?: number;
  pattern?: (typeof textures)[number];
  scale?: number;
  mix?: number;
  bump?: number;
  rough?: number;
  shine?: number;
  reflect?: number;
};
export const fronts = ["Rain", "Snow", "Fog", "Ash", "Dust"] as const;
export type Climate = { kind: (typeof fronts)[number]; fog?:number; amount: number; sound: number; channel: number };
export function climate(c: Climate) {
  keys(c, ["kind", "amount", "sound", "channel", "fog"]);
  check(fronts.includes(c.kind));
  bounds(c.amount);
  if(c.fog!==undefined)bounds(c.fog);
  bounds(c.sound);
  bounds(c.channel, 0, 16);
  return { ...c };
}
export type Waves = { height: number; size: number; speed: number; noise: number; foam: number };
export const waves = {
  Lake: { height: 0, size: 5, speed: 30, noise: 30, foam: 0 },
  Ocean: { height: 250, size: 9, speed: 65, noise: 60, foam: 55 },
  River: { height: 75, size: 3, speed: 105, noise: 80, foam: 35 },
  Stream: { height: 32, size: 2, speed: 85, noise: 60, foam: 15 },
};
/** The rolling sea on, or off again. A sea at rest gets the ocean's waves with it: with none, only its edge would move. */
export function rollingSea(fx: WaterFX = {}): WaterFX {
  const { surf, ...rest } = fx;
  if (surf !== undefined) return rest;
  return { ...rest, surf: 60, ...(rest.still?.height ? {} : { still: { ...waves.Ocean } }) };
}
/** How much of the light each metre of water takes, for a clarity in percent. The shaders have the same line. */
const taken = (clarity: number) => 3.8 + (0.105 - 3.8) * Math.sqrt(clarity / 100);
/** The depth fade in tenths of a metre: how deep the water is where 95 of 100 parts are the deep colour. */
export const fadeDepth = (clarity: number) => Math.round(30 / taken(clarity));
export const fades = { least: fadeDepth(0), most: fadeDepth(100) };
export const clarityFor = (tenths: number) => Math.round(100 * Math.min(1, Math.max(0, (3.8 - 30 / tenths) / 3.695)) ** 2);
export type WaterFX = {
  clarity?: number;
  edge?: number;
  reach?: number;
  scatter?: number;
  debris?: "Pebbles" | "Shells" | "Driftwood" | "Mixed";
  /** Waves that come in and break on the beach, in percent. Set at all, the sea rolls the new way. */
  surf?: number;
  /** Where the waves go, in degrees. Without it they follow the wind. */
  heading?: number;
  /** How steep the crests of the rolling sea are, in percent. Without it, 50. */
  steep?: number;
  still?: Waves;
  current?: Waves;
  bed?: Mineral;
  shore?: Mineral;
};
/**
 * Whether a shared material is a real one: a pattern, a picture or a painted layer that shows. The measured lines are for planning, so
 * they stand only on what is still plain. A color alone, or how rough and shiny it is, leaves it plain.
 */
export const isReal = (f?: FinishLayer) => !!f && ((f.pattern !== undefined && (f.mix !== 0 || f.bump !== 0)) || !!f.layers?.some((l) => !l.off && l.opacity));
export type Finishes = { waterFX?: WaterFX; finishes?: Partial<Record<Slot, FinishLayer>>; tile?: string };
export const noon = { minutes: 720, clouds: 48, scale: 65, speed: 35, haze: 30, shadows: false };
export const skyBodies = ["None", "Moon", "Planet"] as const;
export const orbitLimits = {
  stars: [0, 100], phase: [0, 100], cycle: [0, 120],
  diameter: [1, 40], bearing: [0, 359], altitude: [0, 90],
} as const;
export type Day = typeof noon & Partial<Record<keyof typeof orbitLimits, number>> & {
  stretch?: number; pattern?: number;
  space?: boolean; body?: (typeof skyBodies)[number]; rings?: boolean; globe?: string;
};

function check(ok: boolean): asserts ok {
  if (!ok) throw Error("Invalid environment settings.");
}
function bounds(x: number, min = 0, max = 100) {
  check(Number.isSafeInteger(x) && !Object.is(x, -0) && x >= min && x <= max);
}
function keys(o: object, names: readonly string[]) {
  check(!!o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).every((k) => names.includes(k)));
}
export function day(d: Day) {
  keys(d, [...Object.keys(noon), "stretch", "pattern", "space", "body", "rings", "globe", ...Object.keys(orbitLimits)]);
  if (d.space !== undefined) check(typeof d.space === "boolean");
  if (d.rings !== undefined) check(typeof d.rings === "boolean");
  if (d.body !== undefined) check(skyBodies.includes(d.body));
  for (const key of Object.keys(orbitLimits) as (keyof typeof orbitLimits)[]) {
    const n = d[key];
    if (n !== undefined) bounds(n, orbitLimits[key][0], orbitLimits[key][1]);
  }
  // Exactly 64 × 64 RGB565 pixels. Reject arbitrary files, URLs and non-canonical padding.
  if (d.globe !== undefined)
    check(typeof d.globe === "string" && d.globe.length === 10924 && /^[a-zA-Z0-9+/]{10922}[AEIMQUYcgkosw048]=$/.test(d.globe));
  if (d.stretch !== undefined) bounds(d.stretch);
  if (d.pattern !== undefined) bounds(d.pattern);
  bounds(d.minutes, 0, 1439);
  bounds(d.clouds);
  bounds(d.scale, 1);
  bounds(d.speed);
  bounds(d.haze);
  check(typeof d.shadows === "boolean");
  return { ...d };
}
function tuple(a: unknown, n: number): asserts a is unknown[] {
  check(Array.isArray(a) && a.length === n);
}
function noise(a: Noise) {
  tuple(a, 7);
  // The optional PNG is a separate base finish. Layer sources are always procedural.
  bounds(a[0], 0, textures.length - 2);
  bounds(a[1], 10, 400);
  bounds(a[2], 0, 255);
  bounds(a[3]);
  bounds(a[4]);
  bounds(a[5], 0, 359);
  bounds(a[6]);
}
function checkLayers(list: PaintLayer[]) {
  check(Array.isArray(list) && list.length > 0 && list.length <= maxLayers);
  for (const l of list) {
    keys(l, ["noise", "ramp", "blend", "opacity", "off", "mask", ...mapKeys]);
    check(blends.includes(l.blend) && (!("off" in l) || l.off === true));
    bounds(l.opacity);
    noise(l.noise);
    check(Array.isArray(l.ramp) && l.ramp.length >= 2 && l.ramp.length <= maxStops);
    let prev = -1;
    for (const stop of l.ramp) {
      tuple(stop, 2);
      bounds(stop[0], prev + 1, 100);
      bounds(stop[1], 0, 0xffffff);
      prev = stop[0];
    }
    check(l.ramp[0][0] === 0 && prev === 100);
    if ("mask" in l) {
      const m = l.mask!;
      tuple(m, 4);
      noise(m[0]);
      bounds(m[1]);
      bounds(m[2]);
      bounds(m[3], 0, 1);
    }
    for (const name of mapKeys)
      if (name in l) {
        const a = l[name]!;
        tuple(a, 3);
        noise(a[0]);
        bounds(a[1]);
        bounds(a[2]);
      }
  }
}

export function coatings(p: Finishes) {
  const out: Finishes = {};
  if (p.tile !== undefined) {
    check(typeof p.tile === "string" && /^[a-f0-9]{256}$/.test(p.tile));
    out.tile = p.tile;
  }
  if (p.waterFX !== undefined) {
    const w = p.waterFX;
    keys(w, ["shore", "bed", "still", "current", "clarity", "edge", "reach", "scatter", "surf", "heading", "steep", "debris"]);
    out.waterFX = {};
    for (const k of ["clarity", "edge", "reach", "scatter", "surf", "steep"] as const)
      if (w[k] !== undefined) {
        bounds(w[k]);
        out.waterFX[k] = w[k];
      }
    if (w.heading !== undefined) {
      bounds(w.heading, 0, 359);
      out.waterFX.heading = w.heading;
    }
    if (w.debris !== undefined) {
      check(["Pebbles", "Shells", "Driftwood", "Mixed"].includes(w.debris));
      out.waterFX.debris = w.debris;
    }
    for (const k of ["shore", "bed"] as const)
      if (w[k] !== undefined) {
        check(deposits.includes(w[k]));
        out.waterFX[k] = w[k];
      }
    for (const k of ["still", "current"] as const) {
      const v = w[k];
      if (v === undefined) continue;
      keys(v, Object.keys(waves.Lake));
      bounds(v.height, 0, k === "still" ? 600 : 200);
      bounds(v.size, k === "still" ? 4 : 1, 20);
      bounds(v.speed, 0, 200);
      bounds(v.noise);
      bounds(v.foam);
      out.waterFX[k] = { ...v };
    }
  }
  if (p.finishes !== undefined) {
    keys(p.finishes, slots);
    out.finishes = {};
    for (const k of slots) {
      const v = p.finishes[k];
      if (v === undefined) continue;
      keys(v, [
        "layers",
        "seed",
        "contrast",
        "warp",
        "octave",
        "tint",
        "rotate",
        "color",
        "pattern",
        "scale",
        "mix",
        "bump",
        "rough",
        "shine",
        "reflect",
      ]);
      for (const [key, value] of Object.entries(v)) {
        if (key === "layers") {
          check(k !== "water" && k !== "deep");
          checkLayers(v.layers!);
        } else if (key === "pattern") check(textures.some((t) => t === value) && (value !== "image" || !!p.tile));
        else
          bounds(
            value as number,
            key === "scale" ? 1 : 0,
            key === "scale"
              ? 400
              : key === "color" || key === "tint"
                ? 0xffffff
                : key === "rotate"
                  ? 359
                  : key === "seed"
                    ? 255
                    : 100,
          );
      }
      out.finishes[k] = v.layers ? structuredClone(v) : { ...v };
    }
  }
  return out;
}
export function banks(style: string) {
  switch (style) {
    case "Alpine": case "Karst": case "Spring":
    case "Glacier":
      return { shore: "limestone", bed: "slate" } as const;
    case "Peat": case "Silt":
    case "Marsh":
      return { shore: "moss", bed: "mud" } as const;
    case "Plasma":
      return { shore: "volcanic", bed: "basalt" } as const;
    default:
      return { shore: "ripples", bed: "gravel" } as const;
  }
}
