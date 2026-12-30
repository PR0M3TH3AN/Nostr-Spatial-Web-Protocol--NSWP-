import type { ChrRig } from "../../../packages/sdk/src/characters/index.js";
import type { ChrFigure } from "./character-skin.js";

// Nine 512 × 1024 sheets. A wide frame occupies two columns and half a row.
// The stationary van uses the last four rows of eight 192 × 96 views.
export const farIds = ["villager", "dog", "spider", "mara", "child", "robot", "spirit", "wolf", "tobin"] as const;
export type FarId = (typeof farIds)[number];
export const farWidth = 1536,
  vanViews = 32,
  farHeight = 3072 + vanViews / 8 * 96,
  farSamples = 32;
export const farBytes = farWidth * farHeight * 3;
export type FarBook = { paint: Uint8Array; face: Uint8Array };
export function farBook(): FarBook {
  return { paint: new Uint8Array(farWidth * farHeight * 2), face: new Uint8Array(farWidth * farHeight) };
}
export interface FarFrame {
  slot: number;
  width: number;
  height: number;
  span: number;
  tall: number;
  bottom: number;
  stride: number;
  walk?: Float32Array;
  emptySides?: number;
  speed: number;
}
export interface FarBody extends FarFrame {
  figure: ChrFigure;
  rig: ChrRig;
  poses: Float32Array;
}
export interface FarVan extends FarFrame {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint16Array;
  pixels: Uint8Array;
}
export function farTile(f: FarFrame, side: number, step: number) {
  if (f.slot === 9) return [(side % 8) * f.width, 3072 + Math.floor(side / 8) * f.height];
  const n = side * 8 + (step & 7);
  return [
    (f.slot % 3) * 512 + ((n * f.width) % 512),
    Math.floor(f.slot / 3) * 1024 + Math.floor((n * f.width) / 512) * f.height,
  ];
}
export function farSide(bearing: number, yaw: number) {
  return Math.round(((bearing - yaw) * 4) / Math.PI) & 7;
}

// Shared with planting.ts. The same threshold discards opposite
// fragments of the two surfaces, independent of draw order or stencil.
export const farThreshold = "fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))";
export function farMix(distance: number, end = 30) {
  const begin = Math.max(15, .8 * end);
  return distance <= begin ? 0 : distance >= end ? 1 : (distance - begin) / (end - begin);
}

export class FarChoice {
  mix = 0;
  update(pixels: number, distance: number, _headset: boolean, _dt: number, mode: "auto" | "pictures" | "models") {
    // Diagnostic override still observes the 15 m exclusion on both displays.
    const end = mode === "pictures" ? 17 : Math.max(30, distance * pixels / 80);
    this.mix = mode === "models" ? 0 : farMix(distance, end);
    return this.mix;
  }
}

// The fractional part is retained for the distance travelled since the
// photograph. Adjacent frames sample the same planted foot in world space.
export function farPhase(distance: number, stride: number, start: number) {
  const cycles = start + distance / stride;
  return (cycles - Math.floor(cycles)) * 8;
}
