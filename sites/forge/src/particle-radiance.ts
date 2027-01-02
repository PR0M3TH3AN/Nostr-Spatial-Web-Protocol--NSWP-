import * as T from "three";
import type { PlaceLight } from "./place-light.js";

const local = new T.Vector3();
const light = new Float32Array(18);

/**
 * Isotropic scattering at the sprite centre. Each of the six faces contributes
 * equally, so the colour follows neither the camera nor the choice of eye.
 * Pass the room inverse for world coordinates. Without it p is in place space.
 * False leaves the caller's existing light intact.
 */
export function sampleBaked(place: PlaceLight, p: T.Vector3, out: T.Color, inverse?: T.Matrix4, fade = 1): boolean {
  if (!place.ready || !place.uniforms.fgPlaceOn.value || !(fade > 0)) return false;
  const at = inverse ? local.copy(p).applyMatrix4(inverse) : p;
  if (place.air(at, light, undefined, true) < 0) return false;
  let red = 0, green = 0, blue = 0;
  for (let i = 0; i < 18; i += 3) {
    red += light[i]!;
    green += light[i + 1]!;
    blue += light[i + 2]!;
  }
  // Neutral multiplier while the room's baked light comes up.
  const gain = Math.min(1, fade), base = 1 - gain;
  out.setRGB(base + red * gain / 6, base + green * gain / 6, base + blue * gain / 6);
  return true;
}
