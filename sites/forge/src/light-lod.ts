import { MathUtils } from "three";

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
