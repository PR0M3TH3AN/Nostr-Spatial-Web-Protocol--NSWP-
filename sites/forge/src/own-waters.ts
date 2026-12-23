import { coatings, type WaterFX } from "./environment.js";
import { waters as looks, type WaterStyle } from "./catalog.js";

/**
 * One water of the map with settings of its own (world format 18): the lake, river or sea at a point. What an entry leaves
 * out is the world's own. Dug apart, the part with the point keeps them; where two waters join, the first in the list
 * counts; a point on dry ground waits for water. The open sea follows only an entry that says it is a sea: a lake that was
 * opened to it becomes a part of it, and its own settings wait until it is closed again.
 */
export type OwnWater = {
  x: number;
  z: number;
  /** "sea" with a point at the map's edge is the open sea; elsewhere it is closed-in water at the sea's level that rolls with it. */
  kind?: "sea" | "lake";
  look?: WaterStyle;
  /** sRGB, in shallow and in deep water. They stand over the look's. */
  shallow?: number;
  deep?: number;
  fx?: Pick<WaterFX, (typeof settings)[number]>;
};
// What lies on the ground (scatter, sand, a river's bed) is painted there, and stays the world's.
const settings = ["clarity", "edge", "reach", "surf", "heading", "steep", "still", "current"] as const;
export const maxOwnWaters = 32;

/** Checked and written out. An entry that sets nothing changes nothing, and is left out. */
export function ownWaters(input: unknown, half: number): OwnWater[] | undefined {
  const bad = () => Error("Invalid water settings.");
  if (!Array.isArray(input) || input.length > maxOwnWaters) throw bad();
  const n = (v: number, min: number, max: number) => {
    if (!Number.isSafeInteger(v) || v < min || v > max) throw bad();
    return v || 0;
  };
  const only = (o: unknown, names: readonly string[]) => {
    if (!o || typeof o !== "object" || Array.isArray(o) || Object.keys(o).some((k) => !names.includes(k))) throw bad();
  };
  const list = input.map((w: OwnWater): OwnWater => {
    only(w, ["x", "z", "kind", "look", "shallow", "deep", "fx"]);
    if (w.kind !== undefined && w.kind !== "sea" && w.kind !== "lake") throw bad();
    if (w.look !== undefined && (typeof w.look !== "string" || !Object.hasOwn(looks, w.look))) throw bad();
    if (w.fx !== undefined) only(w.fx, settings);
    const fx = w.fx && coatings({ waterFX: w.fx }).waterFX!;
    return {
      x: n(w.x, -half, half),
      z: n(w.z, -half, half),
      ...(w.kind ? { kind: w.kind } : {}),
      ...(w.look ? { look: w.look } : {}),
      ...(w.shallow !== undefined ? { shallow: n(w.shallow, 0, 0xffffff) } : {}),
      ...(w.deep !== undefined ? { deep: n(w.deep, 0, 0xffffff) } : {}),
      ...(fx && Object.keys(fx).length ? { fx } : {}),
    };
  }).filter((w) => Object.keys(w).length > 2);
  return list.length ? list : undefined;
}
