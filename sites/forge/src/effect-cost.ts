import { capacity } from "./particles.js";
import type { FullEffect, FullLayer } from "./effect-style.js";
import { bulkOf } from "./particles.js";

/**
 * What an effect asks of a headset, worked out from its settings. A Quest pays for see-through layers by how much of the view
 * they cover: a particle twice as wide costs four times as much. Forge never draws more than one full view of them for each
 * eye, for everything on screen together. Past that it leaves some out, and past `capacity` the oldest particles make way.
 */
export const watched = 2; // metres from the effect, where a visitor stops to look at it
/** Projection of one Quest 3 eye at its usual size: 1 / tan of half its view, across and up, multiplied. */
const eye = 0.95 * 0.95;
export type Cost = { alive: number; cover: number; /** Of all that Forge can show at once, 1 being everything. */ share: number; level: Level };
export const levels = ["Light", "Fine", "Heavy", "Too heavy"] as const;
export type Level = (typeof levels)[number];
/** The share of the view each level ends at: six light ones, or two fine ones, still fit in one view together. */
export const limits = { Light: 1 / 6, Fine: 1 / 2, Heavy: 1 } as const;

/** How many of one layer are alive at once when it has run for a while, and how much of the view they fill. */
export function layerCost(f: FullLayer, rate: number): Pick<Cost, "alive" | "cover"> {
  const mean = 0.65 * (f.varyLife / 100) + (1 - f.varyLife / 100) + 0.275 * (f.varyLife / 100);
  const life = (f.life / 1000) * mean;
  // A puff brings everything at once.
  const alive = Math.min(capacity, f.puff ? Math.max(rate * life, (rate * f.puff) / 1000) : rate * life);
  const { cover: bulk } = bulkOf(f);
  let area = 0;
  for (let i = 0; i < 16; i++) {
    const t = (i + 0.5) / 16;
    let width = ((f.start + (f.end - f.start) * t) / 1000) * (1 + (f.swell / 100) * Math.sin(Math.PI * t));
    width = Math.min(0.24, width / watched);
    const trail = f.trail ? (((f.speed / 1000) * f.trail) / 1000 / watched) * width * (f.wide / 100) : 0;
    area += (width * width * bulk + trail) / 16;
  }
  return { alive, cover: (alive * area * eye) / 4 };
}
export function costOf(style: FullEffect): Cost {
  const first = style.layers[0];
  let alive = 0, cover = 0;
  style.layers.forEach((f, i) => {
    const it = layerCost(f, i && f.every ? first.rate / f.every : f.rate);
    alive += it.alive;
    cover += it.cover;
  });
  const share = Math.max(cover, alive / capacity);
  return { alive: Math.round(alive), cover, share, level: share <= limits.Light ? "Light" : share <= limits.Fine ? "Fine" : share <= limits.Heavy ? "Heavy" : "Too heavy" };
}
/** The same in a few words for the maker. */
export function costWords({ alive, cover, level }: Cost) {
  const view = cover < 0.01 ? "less than 1%" : Math.round(cover * 100) + "%";
  return { level, numbers: alive.toLocaleString("en-US") + " particles · fills " + view + " of a headset's view from " + watched + " m",
    advice: level === "Too heavy" ? "Forge will leave some out. Fewer or smaller particles fix it."
      : level === "Heavy" ? "Two of these near each other get thinned out." : "" };
}
