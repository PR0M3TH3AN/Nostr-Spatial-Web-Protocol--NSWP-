/** Percent of Earth gravity and of normal player flotation. Stored only on edited worlds. */
export type Motion = { gravity: number; buoyancy: number; swim: boolean; ground: boolean };
/** A world that says nothing about it lets its visitors swim. One that says no keeps it off, whatever else it says. */
export const defaultMotion: Motion = { gravity: 100, buoyancy: 100, swim: true, ground: true };
/** How one moves in a world. The dive game is walked on the bed, and its published worlds don't say so themselves. */
export const motionOf = (s?: { motion?: Motion; dive?: number }): Motion =>
  s?.motion ?? (s?.dive === undefined ? defaultMotion : { ...defaultMotion, swim: false });
/** Water this deep takes a walker off their feet, and this shallow puts them back, in metres. */
export const SWIM_DEEP = 1.3, SWIM_SHALLOW = 1.15;

export function readMotion(m: Motion): Motion {
  if (!m || typeof m.ground !== "boolean" || typeof m.swim !== "boolean" ||
      ![m.gravity, m.buoyancy].every(n => Number.isInteger(n) && n >= 0 && n <= 200))
    throw Error("Invalid world movement settings.");
  return { gravity: m.gravity, buoyancy: m.buoyancy, swim: m.swim, ground: m.ground };
}

/** Artificial vertical travel in metres. Physical headset movement never drives this integrator. */
export class VerticalMotion {
  private speed = 0;
  private held = false;
  reset() {
    this.speed = 0;
    this.held = false;
  }

  step(m: Motion, seconds: number, feet: number, floor: number, water: number, up: boolean, down: boolean) {
    const dt = Math.max(0, Math.min(seconds, .05));
    const submerged = m.swim && water > feet + .45;
    const thrust = Number(up) - Number(down);
    if (submerged || !m.gravity) {
      // Damped trim at chest depth. Below half buoyancy a resting swimmer sinks.
      // An active stroke always wins over buoyancy, even at the extremes.
      const trim = m.buoyancy < 50 ? (m.buoyancy - 50) / 50 :
        Math.max(-1, Math.min(1, (water - feet - 1.2 + (m.buoyancy - 100) * .005) * 2));
      const target = thrust ? thrust * 2.5 : submerged ? trim : 0;
      this.speed += (target - this.speed) * (1 - Math.exp(-dt * 6));
    } else {
      if (up && !this.held && feet <= floor + .025) this.speed = 3;
      this.speed = Math.max(-16, this.speed - dt * 9.81 * m.gravity / 100);
    }
    this.held = up;
    const next = feet + this.speed * dt;
    if (next <= floor) {
      this.speed = 0;
      return floor;
    }
    return next;
  }
  stop() { this.speed = 0; }
  /** Into the water at this speed (m/s, up). */
  enter(speed: number) { this.speed = speed; }
}
