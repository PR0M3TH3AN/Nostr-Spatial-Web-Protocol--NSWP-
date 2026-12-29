import { MathUtils, ShaderChunk } from "three";
// First its change to the lights, then the copy of them below.
import "./shadow-edge.js";
import "./flashlight-shader.js";

// One smooth viewer attenuation in model metres for both eyes. Keep full
// contribution until well outside the pool of light on the ground.
export function lightGain(distance: number, range: number) {
  return 1 - MathUtils.smoothstep(distance, range + 14, range + 26);
}

// Fire has one shared light. Relocate it only at zero gain, never sweep
// a bright light through the room while switching between two fires.
export class FireEnvelope {
  owner = -1;
  gain = 0;
  reset() {
    this.owner = -1;
    this.gain = 0;
  }
  follow(next: number, gain: number, dt: number) {
    const step = Math.min(.2, Math.max(0, dt) * 7);
    if (next !== this.owner && this.gain > 0) {
      this.gain = Math.max(0, this.gain - step);
      return;
    }
    this.owner = next;
    this.gain += MathUtils.clamp((next < 0 ? 0 : gain) - this.gain, -step, step);
  }
}

// Large regions keep four lamp slots across page changes to avoid shader
// recompilation. Skip the contribution of empty slots and out-of-range
// fragments before attenuation and BRDF work. Leave Three's shadow sampling
// in uniform control flow. A range of zero means unlimited.
function localLighting(source:string){
  const start=source.indexOf("getPointLightInfo( pointLight, geometryPosition, directLight );");
  const end=source.indexOf("#pragma unroll_loop_end",start);
  const close=source.lastIndexOf("}",end);
  if(start<0 || end<0 || close<=start || !source.slice(start,close).includes("RE_Direct("))return source;
  return source.slice(0,start)+`
    #if !defined( USE_SHADOWMAP ) || ( UNROLLED_LOOP_INDEX >= NUM_POINT_LIGHT_SHADOWS )
    {
      vec3 deltaLight = pointLight.position - geometryPosition;
      if (any(notEqual(pointLight.color,vec3(0.))) &&
          (pointLight.distance <= 0. || dot(deltaLight,deltaLight) < pointLight.distance * pointLight.distance)) {
    #endif
    `+source.slice(start,close)+`
    #if !defined( USE_SHADOWMAP ) || ( UNROLLED_LOOP_INDEX >= NUM_POINT_LIGHT_SHADOWS )
      }
    }
    #endif
  `+source.slice(close);
}
export const forgeLighting=localLighting(ShaderChunk.lights_fragment_begin);
