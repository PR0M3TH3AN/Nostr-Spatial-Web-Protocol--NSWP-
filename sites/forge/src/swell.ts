// The waves, once for the graphics card and once for whatever floats. Both read the same tile of noise and the same beat,
// so a boat stands on the water that is drawn. The beat is real time: in a shared room everyone sees the same wave.
import { MathUtils, Vector2, Vector4 } from "three";
import { weatherTile } from "./weathering.js";

/** `wave` is height in metres, length in metres, speed and noise. `beat` is where its two rolls and its ripple are now. */
export const swellGLSL = `
      float swell(vec2 pos,vec4 wave,vec4 beat){
        vec2 q=pos/wave.y;
        float ripple=texture2D(grain,q*.24-beat.zw).r;
        return wave.x*mix(.69*sin(dot(q,heading)*6.283-beat.x)+.31*sin(dot(q,heading.yx*vec2(-1.,1.))*9.-beat.y),ripple*2.-1.,wave.w*.78);
      }`;
const turn = 2 * Math.PI;
/** Kept within one turn, so that real time doesn't cost the graphics card its precision. */
export function beatAt(seconds: number, wave: Vector4, heading: Vector2, beat: Vector4) {
  const t = seconds * wave.z, part = (v: number) => v - Math.floor(v);
  return beat.set(turn * part(t / turn), turn * part((t * 1.32) / turn), part(heading.x * t * 0.042), part(heading.y * t * 0.042));
}
let tile: Uint8Array | undefined, mask = 0;
/** The tile's first channel, 0 to 1, read the way the graphics card reads it: between the middles of four points. */
function ripple(u: number, v: number) {
  if (!tile) {
    const image = weatherTile().image as unknown as { data: Uint8Array; width: number };
    tile = image.data;
    mask = image.width - 1; // The width is a power of two.
  }
  const x = u * (mask + 1) - 0.5, y = v * (mask + 1) - 0.5, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j;
  const l = i & mask, r = (i + 1) & mask, top = (j & mask) * (mask + 1), low = ((j + 1) & mask) * (mask + 1);
  return ((tile[4 * (l + top)] * (1 - s) + tile[4 * (r + top)] * s) * (1 - t) + (tile[4 * (l + low)] * (1 - s) + tile[4 * (r + low)] * s) * t) / 255;
}
/** Metres above the level water. The same sum as the shader's. */
export function swellAt(x: number, z: number, wave: Vector4, heading: Vector2, beat: Vector4) {
  if (!wave.x) return 0;
  const a = x / wave.y, b = z / wave.y;
  const rolls = 0.69 * Math.sin((a * heading.x + b * heading.y) * 6.283 - beat.x) + 0.31 * Math.sin((-a * heading.y + b * heading.x) * 9 - beat.y);
  return wave.x * MathUtils.lerp(rolls, ripple(a * 0.24 - beat.z, b * 0.24 - beat.w) * 2 - 1, wave.w * 0.78);
}
/** How far the waves lift one point of the drawn water, by the rules in the vertex shader of `water.ts`. */
export function liftAt(x: number, z: number, river: boolean, wide: boolean, wave: Vector4, heading: Vector2, beat: Vector4) {
  if (!river && wide && x % 32 === 0 && z % 4 !== 0) {
    const from = Math.floor(z / 4) * 4;
    return MathUtils.lerp(swellAt(x, from, wave, heading, beat), swellAt(x, from + 4, wave, heading, beat), (z - from) / 4);
  }
  const from = Math.floor(x);
  return river || from === x ? swellAt(x, z, wave, heading, beat) : MathUtils.lerp(swellAt(from, z, wave, heading, beat), swellAt(from + 1, z, wave, heading, beat), x - from);
}
