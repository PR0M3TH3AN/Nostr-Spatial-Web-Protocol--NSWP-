import { Vector2, Vector4 } from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Planting } from "./planting.js";
import { WindAudio } from "./wind-audio.js";
import { calm, windSettings, woodlandSounds, type WindSettings, type WindSounds } from "./wind-settings.js";

// One recipe-space field shared by all consumers. No per-frame recipe edits.
// Uniforms contain direction (xz), baseline, gust and a local animation clock.
export class Wind {
  readonly vector = { value: new Vector4(1, 0, 0, 0) };
  readonly drift = { value: new Vector2() };
  readonly clock = { value: 0 };
  private elapsed = 0;
  private authored: WindSettings = calm;
  private override: Partial<WindSettings> | null = null;
  private current: WindSettings = calm;
  private audio = new WindAudio();
  private wait = 0;

  front = 0;
  private get force() { return this.power + (1 - this.power) * this.front * .87; }
  private angle = 90;
  private power = 0;
  private variation = 0;
  private audible = false;
  private touched = false;
  private initialized = false;

  get target(): Readonly<WindSettings> {
    return this.current;
  }
  setBase(settings: WindSettings = calm) {
    this.authored = windSettings(settings);
    this.direct(this.override);
  }
  // Runtime only. A Director supplies a partial override or null to release it.
  direct(value: Partial<WindSettings> | null) {
    const w = windSettings({ ...this.authored, ...value });
    this.current = w;
    this.override = value ? { ...value } : null;
  }
  reset(seed: number) {
    this.direct(null);
    this.drift.value.set(0, 0);
    this.elapsed = (seed % 997) * 0.026;
    this.initialized = false;
    this.wait = 0;
  }
  advance(dt: number, motion: boolean) {
    const w = this.current,
      blend = this.initialized ? 1 - Math.exp(-dt * 2.2) : 1;
    this.initialized = true;
    this.angle = (360 + this.angle + (((w.heading - this.angle + 540) % 360) - 180) * blend) % 360;
    this.power += (w.strength * 0.01 - this.power) * blend;
    this.variation += (w.gust * 0.01 - this.variation) * blend;
    const rad = (this.angle * Math.PI) / 180;
    this.elapsed += dt;
    this.vector.value.set(Math.sin(rad), -Math.cos(rad), motion ? this.force : 0, this.variation);
    if (motion) {
      this.clock.value = this.elapsed;
      const drift = this.drift.value,
        v = this.vector.value;
      const distance = dt * 0.073 * this.sample(0, 0);
      drift.x += v.x * distance;
      drift.y += v.y * distance;
    }
  }
  // Normalized local intensity. Keep the travelling wave identical to windGLSL.
  sample(x: number, z: number, power = this.force) {
    const v = this.vector.value;
    const phase = this.elapsed * 1.46 - 0.46 * (v.x * x + v.y * z);
    return power * (1 - this.variation * (0.5 - 0.5 * Math.sin(phase)));
  }
  get interacted(){return this.touched || !!navigator.userActivation?.hasBeenActive;}
  touch() {
    this.touched = true;
  }
  update(kit: WorldKit, dt: number, plants: Planting, overview: boolean, underwater: boolean, sounds: WindSounds = woodlandSounds) {
    this.advance(dt, kit.controls.theme.motion);
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.12;
    if (this.power < 0.005 && !this.audible) return;
    if (!this.interacted || kit.audio.context.state !== "running") return;
    const { x, z } = kit.head;
    // Keep the authored wind bed. The front brings its own delayed sound.
    const force = underwater ? 0 : overview ? this.sample(0, 0, this.power) * 0.32 : this.sample(x, z, this.power);
    this.audible = force > 0.005;
    if (this.audible && !overview) plants.proximity(x, z);
    this.audio.update(kit.audio, sounds, this.audible ? force : 0, overview ? 0 : plants.trees, overview ? 0 : plants.brush);
  }
}
export const windGLSL = `
 uniform vec4 forgeWind;
 uniform float forgeWindClock;
 float forgeWindAt(vec2 point){
   float phase=forgeWindClock*1.46-.46*dot(forgeWind.xy,point);
   return forgeWind.z*(1.-forgeWind.w*(.5-.5*sin(phase)));
 }`;
