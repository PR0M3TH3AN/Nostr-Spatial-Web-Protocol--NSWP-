import { deposits, type Mineral } from "./geology.js";

export const slots = ["grass", "soil", "rock", "sand", "accent", "shore", "bed", "gray", "orange", "water", "deep"] as const;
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
  "image",
] as const;
export type FinishLayer = {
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
export type Climate = { kind: (typeof fronts)[number]; amount: number; sound: number; channel: number };
export function climate(c: Climate) {
  keys(c, ["kind", "amount", "sound", "channel"]);
  check(fronts.includes(c.kind));
  bounds(c.amount);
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
export type WaterFX = {
  clarity?: number;
  edge?: number;
  reach?: number;
  scatter?: number;
  debris?: "Pebbles" | "Shells" | "Driftwood" | "Mixed";
  still?: Waves;
  current?: Waves;
  bed?: Mineral;
  shore?: Mineral;
};
export type Finishes = { waterFX?: WaterFX; finishes?: Partial<Record<Slot, FinishLayer>>; tile?: string };
export const noon = { minutes: 720, clouds: 48, scale: 65, speed: 35, haze: 30, shadows: false };
export type Day = typeof noon;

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
  keys(d, Object.keys(noon));
  bounds(d.minutes, 0, 1439);
  bounds(d.clouds);
  bounds(d.scale, 1);
  bounds(d.speed);
  bounds(d.haze);
  check(typeof d.shadows === "boolean");
  return { ...d };
}
export function coatings(p: Finishes) {
  const out: Finishes = {};
  if (p.tile !== undefined) {
    check(typeof p.tile === "string" && /^[a-f0-9]{256}$/.test(p.tile));
    out.tile = p.tile;
  }
  if (p.waterFX !== undefined) {
    const w = p.waterFX;
    keys(w, ["shore", "bed", "still", "current", "clarity", "edge", "reach", "scatter", "debris"]);
    out.waterFX = {};
    for (const k of ["clarity", "edge", "reach", "scatter"] as const)
      if (w[k] !== undefined) {
        bounds(w[k]);
        out.waterFX[k] = w[k];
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
        if (key === "pattern") check(textures.some((t) => t === value) && (value !== "image" || !!p.tile));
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
      out.finishes[k] = { ...v };
    }
  }
  return out;
}
export function banks(style: string) {
  switch (style) {
    case "Glacier":
      return { shore: "limestone", bed: "slate" } as const;
    case "Marsh":
      return { shore: "moss", bed: "mud" } as const;
    case "Plasma":
      return { shore: "volcanic", bed: "basalt" } as const;
    default:
      return { shore: "ripples", bed: "gravel" } as const;
  }
}
