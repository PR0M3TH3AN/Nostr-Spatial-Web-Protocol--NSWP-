import * as T from "three";
import { OBB } from "three/examples/jsm/math/OBB.js";
import type { Site } from "./fx-data.js";

export type Key = { at: number; dx: number; dy: number; dz: number; signal?: number; turn?: number };
export type Track = {
  keys?: Key[];
  signal?: number;
  turn?: number;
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
  let prev = 0;
  if (t.keys !== undefined && (!Array.isArray(t.keys) || t.keys.length > 8))
    throw Error("Use up to eight intermediate keys.");
  const keys = t.keys?.map((k) => {
    prev = num(k.at, prev + 1, 99);
    return {
      at: prev,
      dx: num(k.dx, -640000, 640000),
      dy: num(k.dy, -32000, 32000),
      dz: num(k.dz, -640000, 640000),
      ...(k.signal !== undefined ? { signal: num(k.signal, 0, 16) } : {}),
      ...(k.turn !== undefined ? { turn: num(k.turn, -1080, 1080) } : {}),
    };
  });
  return {
    ...(keys?.length ? { keys } : {}),
    ...(t.signal !== undefined ? { signal: num(t.signal, 0, 16) } : {}),
    ...(t.turn !== undefined ? { turn: num(t.turn, -1080, 1080) } : {}),
    dx: num(t.dx, -640000, 640000),
    dy: num(t.dy, -32000, 32000),
    dz: num(t.dz, -640000, 640000),
    duration: num(t.duration, 100, 60000),
    delay: num(t.delay, 0, 30000),
    ease: t.ease,
    reverse: t.reverse,
  };
}
const start: Key = { at: 0, dx: 0, dy: 0, dz: 0 };
// The end remains inline so existing tracks keep their exact serialized form.
export function sample(t: Track, at: number, out: T.Vector3) {
  let from = start,
    to: Key | Track = t;
  if (t.keys)
    for (const k of t.keys) {
      if (k.at >= at) {
        to = k;
        break;
      }
      from = k;
    }
  let u = T.MathUtils.clamp((at - from.at) / (("at" in to ? to.at : 100) - from.at), 0, 1);
  if (t.ease === "Smooth") u = u * u * (3 - 2 * u);
  const mix = T.MathUtils.lerp;
  out.set(mix(from.dx, to.dx, u), mix(from.dy, to.dy, u), mix(from.dz, to.dz, u));
  return mix(from.turn ?? 0, to.turn ?? 0, u);
}
export function insertKey(t: Track, at: number) {
  if (!Number.isInteger(at) || at <= 0 || at >= 100 || (t.keys?.length ?? 0) >= 8 || t.keys?.some((k) => k.at === at))
    return;
  const p = new T.Vector3();
  const turn = Math.round(sample(t, at, p));
  return [...(t.keys ?? []), { at, dx: Math.round(p.x), dy: Math.round(p.y), dz: Math.round(p.z), turn }].sort(
    (a, b) => a.at - b.at,
  );
}
// Reused scratch boxes. Both transforms are local to the recipe, even in a
// scaled room. Include a small clearance before a kinematic door makes contact.
const door = new OBB(),
  load = new OBB(),
  rotation = new T.Matrix4();
export function obstructions(m: Motion, crates: readonly T.Object3D[]) {
  if (!crates.length) return 0;
  const { w, h, d } = m.site;
  door.center.copy(m.target);
  door.halfSize.set(w, h, d).multiplyScalar(0.0005).addScalar(0.008);
  door.rotation.setFromMatrix4(rotation.makeRotationY(m.yaw));
  let mask = 0;
  for (let i = 0; i < crates.length; i++) {
    const box = crates[i];
    if (!box.visible || Math.abs(box.position.y - door.center.y) > door.halfSize.y + 3.5) continue;
    load.center.copy(box.position);
    load.halfSize.copy(box.scale).multiplyScalar(0.5);
    load.rotation.setFromMatrix4(rotation.makeRotationFromQuaternion(box.quaternion));
    if (door.intersectsOBB(load)) mask |= 1 << i;
  }
  return mask;
}

export class Motion {
  turn = 0;
  state = "";
  // Test the next gate pose without firing events. Pause a closing or
  // rotating gate if it would move into the local player.
  gate(
    dt: number,
    on: boolean,
    unlocked: boolean,
    eye: T.Vector3,
    send?: (channel: number, on: boolean) => void,
    height = 1.65,
    crates?: readonly T.Object3D[],
    snapshot?: number,
  ) {
    const t = this.site.track;
    if (!t) {
      this.state = "NO TRACK";
      return;
    }
    if (!unlocked && snapshot === undefined) {
      this.state = "LOCKED";
      return;
    }
    const end = t.delay + t.duration,
      prior = this.time;
    const next = T.MathUtils.clamp(
      snapshot ?? prior + dt * 1000 * (on ? 1 : t.reverse ? -1 : prior > 0 ? 1 : 0),
      0,
      end,
    );
    if (next !== prior) {
      const playerClear = this.clear(eye.x, eye.y - height, eye.z, height + 0.1);
      const touching = crates ? obstructions(this, crates) : 0;
      // Sweep a bounded number of intermediate poses for rapid motion. A
      // door already overlapping an object must still be able to retreat.
      const samples = Math.min(12, Math.max(1, Math.ceil((Math.abs(next - prior) * 80) / t.duration)));
      for (let i = 1; i <= samples; i++) {
        const offset = prior + ((next - prior) * i) / samples;
        this.update(0, on, Math.max(0, (offset - t.delay) / t.duration));
        const player = playerClear && !this.clear(eye.x, eye.y - height, eye.z, height + 0.1);
        if (player || (crates && obstructions(this, crates) & ~touching)) {
          this.update(0, on, Math.max(0, (prior - t.delay) / t.duration));
          this.state = player ? "BLOCKED" : "JAMMED";
          return;
        }
      }
    }
    if (snapshot !== undefined) this.time = next;
    this.update(snapshot === undefined ? dt : 0, on, undefined, snapshot === undefined ? send : undefined);
    this.state =
      this.time === 0
        ? ""
        : this.time === end
          ? on
            ? ""
            : "OPEN"
          : this.time <= t.delay
            ? "WAIT"
            : next >= prior
              ? "OPENING"
              : "CLOSING";
  }
  private cos = 1;
  private sin = 0;
  get yaw() {
    return ((this.site.yaw + this.turn) * Math.PI) / 180;
  }
  time = 0;
  origin: T.Vector3;
  constructor(
    public site: Pick<Site, "unlock" | "feather" | "force" | "kind" | "yaw" | "w" | "d" | "h" | "track" | "channel">,
    readonly target: T.Vector3,
    readonly rotation?: T.Euler,
  ) {
    this.origin = target.clone();
  }
  update(dt: number, on: boolean, preview?: number, send?: (channel: number, on: boolean) => void) {
    const t = this.site.track;
    if (!t) return;
    const end = t.delay + t.duration;
    const prior = this.time;
    if (on || t.reverse || this.time > 0)
      this.time = T.MathUtils.clamp(this.time + dt * 1000 * (on || !t.reverse ? 1 : -1), 0, end);
    if (send && preview === undefined && this.time !== prior) {
      const forward = this.time > prior;
      if (!forward && prior === end && t.signal) send(t.signal, false);
      if (t.keys)
        for (let j = 0; j < t.keys.length; j++) {
          const k = t.keys[forward ? j : t.keys.length - 1 - j];
          if (!k.signal) continue;
          const at = t.delay + t.duration * (k.at / 100);
          if (forward ? prior < at && at <= this.time : this.time < at && at <= prior) send(k.signal, forward);
        }
      if (forward && this.time === end && t.signal) send(t.signal, true);
    }
    const u = preview ?? Math.max(0, (this.time - t.delay) / t.duration);
    this.turn = sample(t, u * 100, this.target);
    this.target.multiplyScalar(0.001).add(this.origin);
    if (this.site.kind === "Gust") {
      this.cos = Math.cos((this.turn * Math.PI) / 180);
      this.sin = Math.sin((this.turn * Math.PI) / 180);
    }
    if (this.rotation) this.rotation.y = this.site.kind === "Gust" ? (this.turn * Math.PI) / 180 : this.yaw;
  }
  /** At rest where the recipe puts it, which is closed for a door. False from the first moment of its way until it is back. */
  get resting() {
    return this.time === 0 && this.turn === 0 && this.target.equals(this.origin);
  }
  clear(x: number, y: number, z: number, h: number) {
    const p = this.target,
      s = this.site;
    if (s.kind !== "Gate" || p.y + s.h * 0.0005 <= y || p.y - s.h * 0.0005 >= y + h + 0.06) return true;
    const dx = x - p.x,
      dz = z - p.z,
      a = this.yaw;
    return (
      Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) > s.w * 0.0005 + 0.22 ||
      Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) > s.d * 0.0005 + 0.22
    );
  }
  weight(p: T.Vector3) {
    const s = this.site;
    const dx = p.x - this.target.x,
      dz = p.z - this.target.z;
    const { cos, sin } = this;
    const d = Math.max(
      (Math.abs(dx * cos - dz * sin) * 2000) / s.w,
      (Math.abs(p.y - this.target.y) * 2000) / s.h,
      (Math.abs(dx * sin + dz * cos) * 2000) / s.d,
    );
    return Math.min(1, Math.max(0, (1 - d) / Math.max(0.01, (s.feather ?? 35) * 0.01))) * (s.force ?? 70) * 0.01;
  }
}
