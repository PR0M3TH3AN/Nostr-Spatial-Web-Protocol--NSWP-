import type { FarFrame } from "./far-sheet.js";
import type { Model } from "./studio-model.js";
import type { ChrDraft } from "./character-commands.js";

export const stillSide = 56, walkSide = 36;
export const stillViews = 16, walkViews = 8, layersPerModel = 8;
export function layout(walking: boolean) {
  const width = walking ? 8 * walkSide : 2 * stillSide;
  const height = walking ? 2 * walkSide : stillSide;
  return { width, height, bytes: width * height * 4 * layersPerModel };
}
export type Capture = { model: Model } | { draft: ChrDraft };
export type Picture = { frame: FarFrame; pixels: Uint8Array };
// Mirror the shader's nearest bearing, with a half-view transition on
// each good neighbor. Reach zero before the shader can round to an empty tile.
export function bearingWeight(f: FarFrame, dx: number, dz: number, yaw: number) {
  const mask=f.emptySides;
  if (!mask) return 1;
  const n=f.stride ? walkViews : stillViews;
  const at=(Math.atan2(dx,dz)-yaw)*n/(2*Math.PI), side=Math.round(at);
  if (mask & (1<<(side & (n-1)))) return 0;
  const neighbor=side+(at>side ? 1 : -1);
  if (!(mask & (1<<(neighbor & (n-1))))) return 1;
  const t=Math.max(0,1-Math.abs(at-side)*2.01);
  return t*t*(3-2*t);
}
// Eight independent uploads. Two successive bearings for a still model,
// or an entire stride from one bearing for a walker.
export function layerPixel(f: FarFrame, side: number, step: number) {
  if (!f.stride) return (side >> 1) * 2 * f.width * f.height + (side & 1) * f.width;
  const across = 8 * walkSide;
  return side * across * walkSide * 2 + (step * f.width) % across +
    Math.floor(step * f.width / across) * f.height * across;
}
