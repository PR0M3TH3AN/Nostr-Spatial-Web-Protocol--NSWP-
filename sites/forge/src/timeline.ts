import * as T from "three";
import type { Site } from "./fx-data.js";

export type Track = {
  dx: number;
  dy: number;
  dz: number;
  duration: number;
  delay: number;
  ease: "Smooth" | "Linear";
  reverse: boolean;
};
export const lift: Track = { dx: 0, dy: 3000, dz: 0, duration: 2500, delay: 0, ease: "Smooth", reverse: true };
export function track(t: Track): Track {
  const num = (x: number, a: number, b: number) => {
    if (!Number.isSafeInteger(x) || x < a || x > b) throw Error("Invalid keyframe.");
    return x || 0;
  };
  if (!["Linear", "Smooth"].includes(t.ease) || typeof t.reverse !== "boolean") throw Error("Invalid animation.");
  return {
    dx: num(t.dx, -64000, 64000),
    dy: num(t.dy, -32000, 32000),
    dz: num(t.dz, -64000, 64000),
    duration: num(t.duration, 100, 60000),
    delay: num(t.delay, 0, 30000),
    ease: t.ease,
    reverse: t.reverse,
  };
}
export class Motion {
  time = 0;
  origin: T.Vector3;
  constructor(
    public site: Pick<Site, "feather" | "force" | "kind" | "yaw" | "w" | "d" | "h" | "track" | "channel">,
    readonly target: T.Vector3,
  ) {
    this.origin = target.clone();
  }
  update(dt: number, on: boolean, preview?: number) {
    const t = this.site.track;
    if (!t) return;
    const end = t.delay + t.duration;
    if (on || t.reverse || this.time > 0)
      this.time = T.MathUtils.clamp(this.time + dt * 1000 * (on || !t.reverse ? 1 : -1), 0, end);
    let u = preview ?? Math.max(0, (this.time - t.delay) / t.duration);
    if (t.ease === "Smooth") u = u * u * (3 - 2 * u);
    this.target.set(
      this.origin.x + t.dx * u * 0.001,
      this.origin.y + t.dy * u * 0.001,
      this.origin.z + t.dz * u * 0.001,
    );
  }
  clear(x: number, y: number, z: number, h: number) {
    const p = this.target,
      s = this.site;
    if (s.kind !== "Gate" || p.y + s.h * 0.0005 <= y || p.y - s.h * 0.0005 >= y + h + 0.06) return true;
    const dx = x - p.x,
      dz = z - p.z,
      a = (Math.PI * s.yaw) / 180;
    return (
      Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) > s.w * 0.0005 + 0.22 ||
      Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) > s.d * 0.0005 + 0.22
    );
  }
  weight(p: T.Vector3) {
    const s = this.site;
    const d = Math.max(
      (Math.abs(p.x - this.target.x) * 2000) / s.w,
      (Math.abs(p.y - this.target.y) * 2000) / s.h,
      (Math.abs(p.z - this.target.z) * 2000) / s.d,
    );
    return Math.min(1, Math.max(0, (1 - d) / Math.max(0.01, (s.feather ?? 35) * 0.01))) * (s.force ?? 70) * 0.01;
  }
}
