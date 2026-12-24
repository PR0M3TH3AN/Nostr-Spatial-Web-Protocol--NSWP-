import { landscapeTexture, type Landform } from "./voxel/forms.js";
import type { Stroke } from "./voxel/recipe.js";

/** On foot a brush has the strength it was set to this far from the eyes, in metres. */
export const NEAR_M = 12;
/** Its share of that strength at a distance: half at 24 m, a fifth at 60 m, which is as far as one can point. */
export const pullAt = (metres: number) => (metres > NEAR_M ? NEAR_M / metres : 1);
/** Whether a stroke begun with one share may go on to where the brush would have another. */
export const reaches = (begun: number, here: number) => here >= begun / 2;
/** Volume and Level have no strength of their own to turn down: they get narrower. */
export const pulledRadius = (radiusM: number, pull: number, narrows: boolean) => (narrows ? Math.max(Math.min(0.25, radiusM), radiusM * pull) : radiusM);

type Profile = NonNullable<Stroke["profile"]>;
/** A brush's profile at that share of its height, its grain fitted to it again. */
export function pulledProfile<T extends Profile & { form?: Landform }>(p: T, pull: number): T {
  if (pull >= 1) return p;
  const height = Math.max(10, Math.round(p.height * pull));
  return { ...p, ...landscapeTexture(height, p.scale, p.noise, p.pitchMm), height };
}
export const pulledStrength = (strength: number, pull: number) => Math.max(1, Math.round(strength * pull));
