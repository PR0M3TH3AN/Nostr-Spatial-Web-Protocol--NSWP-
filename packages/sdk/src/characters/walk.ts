// Promoted from NSWP Agents walker/walker and the kit's docent-walk.
// Same gait and two-link arithmetic, with caller-owned results and static ground samples.
import { chrClamp, chrPoint, chrSet, type ChrPoint, type ChrRig } from "./rig.js";

export const chrManners = {
  plain: { rate: 1, lift: 1, ground: 0, sway: 1, arms: 1 },
  careful: { rate: 1.3, lift: 1.6, ground: 0.08, sway: 1, arms: 0.7 },
  hurried: { rate: 0.85, lift: 0.7, ground: -0.04, sway: 1.3, arms: 1.4 },
  sneaking: { rate: 1.25, lift: 0.5, ground: 0.1, sway: 0.3, arms: 0.3 },
};
export type ChrDials = typeof chrManners.plain & { weight?: number; limp?: number; pace?: number };
export type ChrRoot = ChrPoint & { yaw: number };
export type ChrGait = { frequency: number; duty: number; travel: number };
export const chrEase = (t: number) => t * t * (3 - 2 * t);
export function chrGait(g: ChrGait, speed: number, length: number, m: ChrDials) {
  const scale = Math.sqrt(0.92 / length);
  g.frequency = (0.7 + 0.4 * speed) * scale * m.rate * Math.sqrt(m.pace ?? 1);
  g.duty = chrClamp(0.62 - 0.24 * chrEase(chrClamp((speed * scale * scale - 1.6) / 1.4, 0, 1)) + m.ground, 0.3, 0.75);
  g.travel = (speed * g.duty) / g.frequency;
}

// The opposite bend limit is enforced by the pole. If it lies along the limb,
// choose a perpendicular instead of stretching either bone.
export function chrTwoBone(
  root: ChrPoint,
  goal: ChrPoint,
  a: number,
  b: number,
  pole: ChrPoint,
  mid: ChrPoint,
  end: ChrPoint,
  limit = Math.PI,
) {
  let x = goal.x - root.x,
    y = goal.y - root.y,
    z = goal.z - root.z;
  const far = Math.sqrt(x * x + y * y + z * z);
  const d = chrClamp(
    far,
    Math.max(Math.abs(a - b) + 1e-4, Math.sqrt(Math.max(0, a * a + b * b + 2 * a * b * Math.cos(limit)))),
    a + b - 1e-4,
  );
  if (far > 1e-6) {
    x /= far;
    y /= far;
    z /= far;
  } else {
    x = 0;
    y = -1;
    z = 0;
  }
  const along = (a * a - b * b + d * d) / (2 * d),
    dot = pole.x * x + pole.y * y + pole.z * z;
  let u = pole.x - dot * x,
    v = pole.y - dot * y,
    w = pole.z - dot * z;
  if (u * u + v * v + w * w < 1e-12) {
    if (Math.abs(z) > 0.7) {
      u = 0;
      v = z;
      w = -y;
    } else {
      u = y;
      v = -x;
      w = 0;
    }
  }
  const k = Math.sqrt(Math.max(0, a * a - along * along) / (u * u + v * v + w * w));
  chrSet(mid, root.x + x * along + u * k, root.y + y * along + v * k, root.z + z * along + w * k);
  chrSet(end, root.x + x * d, root.y + y * d, root.z + z * d);
  return Math.abs(far - d);
}

export type ChrSupport = { at: ChrPoint; normal: ChrPoint };
// Fill a sole contact, optionally nudging the landing clear of a tread edge.
// A zero margin is a point query under a swinging foot.
export type ChrGround = (x: number, z: number, yHint: number, margin: number, out: ChrSupport) => boolean;
export const chrFlat: ChrGround = (x, z, y, _, out) => {
  chrSet(out.at, x, y, z);
  chrSet(out.normal, 0, 1, 0);
  return true;
};
const chrSupport = () => ({ at: chrPoint(), normal: chrPoint(0, 1, 0) });
export class ChrWalk {
  readonly gait = { frequency: 0, duty: 0, travel: 0 };
  readonly feet;
  readonly last = { x: 0, y: 0, z: 0, yaw: 0 };
  readonly length: number;
  readonly radius: number;
  private floor = chrSupport();
  private standing = 0;
  phase = 0;
  speed = 0;
  vx = 0;
  vz = 0;
  spin = 0;
  arm = 0;
  lean = 0;
  drop = 0;
  fresh = true;
  constructor(readonly rig: ChrRig) {
    this.feet = rig.legs.map(() => ({
      ...chrSupport(),
      from: chrPoint(),
      goal: chrSupport(),
      swing: 0,
      hurry: false,
      planted: true,
      contact: true,
      shadow: chrPoint(),
      yaw: 0,
      fromYaw: 0,
      pitch: 0,
      rocker: chrPoint(),
    }));
    this.length = rig.legs.length ? Math.min(...rig.legs.map((c) => c.upper + c.lower)) : 0.7;
    this.radius = Math.max(
      0.1,
      ...rig.legs.map((c) => {
        const p = rig.bones[c.first + 2].rest;
        return Math.hypot(p.x, p.z);
      }),
    );
  }
  follow(r: ChrRoot, dt: number, m: ChrDials, ground: ChrGround) {
    const t = Math.min(1, dt / 0.12),
      l = this.last;
    if (this.fresh) {
      this.standing = this.length * 0.97;
      this.speed = this.phase = this.vx = this.vz = this.spin = this.arm = this.lean = this.drop = 0;
    } else {
      this.vx += ((r.x - l.x) / dt - this.vx) * t;
      this.vz += ((r.z - l.z) / dt - this.vz) * t;
      const turn = Math.atan2(Math.sin(r.yaw - l.yaw), Math.cos(r.yaw - l.yaw));
      this.spin += (Math.min(1.4, (Math.abs(turn) * this.radius) / dt) - this.spin) * t;
    }
    chrSet(l, r.x, r.y, r.z);
    l.yaw = r.yaw;
    const started = this.speed <= 0.08;
    const speed = (this.speed = Math.max(Math.sqrt(this.vx ** 2 + this.vz ** 2), this.spin));
    const moving = speed > 0.08,
      g = this.gait;
    chrGait(g, speed, this.length, m);
    if (moving) this.phase = (this.phase + g.frequency * dt) % 1;
    if (started && moving && this.feet.length && this.rig.legs[0].halfDepth > 0) this.phase = g.duty;
    const half = g.travel / 2;
    const want = moving
      ? Math.min(this.length * 0.97, 0.95 * Math.sqrt(Math.max(0.01, this.length ** 2 - half ** 2)) - 0.018)
      : this.length * 0.97;
    this.standing += (want - this.standing) * Math.min(1, dt / 0.15);
    this.drop = this.length * 0.97 - this.standing;
    const outOfReach = Math.sqrt(Math.max(0, (this.length * 0.98) ** 2 - (this.standing + 0.018) ** 2)) - 0.05;
    this.arm += ((moving ? Math.min(0.7, m.arms * (0.2 + 0.12 * speed)) : 0) - this.arm) * Math.min(1, dt / 0.25);
    this.lean += ((moving ? Math.min(0.14, 0.035 * speed) : 0) - this.lean) * t;
    const s = Math.sin(r.yaw),
      c = Math.cos(r.yaw);
    let up = 0;
    for (let i = 0; i < this.feet.length; i++) if (!this.feet[i].planted) up++;
    for (let i = 0; i < this.feet.length; i++) {
      const leg = this.rig.legs[i],
        foot = this.feet[i],
        home = this.rig.bones[leg.first + 2].rest;
      const trot = this.feet.length === 4;
      // An ankle in a sculpted rest pose may trail the hips considerably.
      // Centre its stride on the hip, preserving the width between the feet.
      const pivot = this.rig.bones[leg.first].rest;
      const lateral = trot ? pivot.x : home.x;
      const forward = trot || leg.roll ? pivot.z : home.z;
      const x = r.x + lateral * c + forward * s,
        z = r.z + forward * c - lateral * s;
      if (this.fresh) {
        foot.planted = ground(x, z, r.y, leg.halfDepth, foot);
        foot.swing = 0;
        foot.yaw = foot.fromYaw = r.yaw;
        if (!foot.planted) chrFlat(x, z, r.y, 0, foot);
        chrSet(foot.from, foot.at.x, foot.at.y, foot.at.z);
        continue;
      }
      let offset = (this.phase + leg.phase) % 1;
      const away = Math.hypot(x - foot.at.x, z - foot.at.z);
      const settle = away > Math.max(0.035, leg.halfDepth + 0.005) || Math.cos(foot.yaw - r.yaw) < 0.98;
      if (foot.planted) {
        // A finite sole may be moved onto a tread. Allow for that offset
        // before advancing the clock, or one edge can trigger repeated lifts.
        const limit =
          leg.halfDepth > 0 ? Math.max(this.length * 0.58, half + leg.halfDepth) : Math.min(half + 0.12, outOfReach);
        // Wide-set legs start out half stretched. Lift one before its hip
        // travels further than it can reach, or its foot would be dragged.
        const taut =
          this.feet.length > 4 &&
          Math.hypot(
            r.x + pivot.x * c + pivot.z * s - foot.at.x,
            r.y + pivot.y - this.drop - foot.at.y - leg.sole,
            r.z + pivot.z * c - pivot.x * s - foot.at.z,
          ) >
            this.length * 0.97;
        if (
          !taut &&
          (moving
            ? offset < g.duty &&
              ((up >= this.feet.length / 2 && (leg.halfDepth === 0 || away < this.length * 0.74)) || away <= limit)
            : !settle || up >= this.feet.length / 2)
        )
          continue;
        // One stretched leg hurries by itself. The others keep their rhythm.
        foot.hurry = taut && moving && offset < g.duty;
        if (moving && offset < g.duty && !foot.hurry) {
          this.phase = (g.duty - leg.phase + 1) % 1;
          offset = g.duty;
        }
        foot.planted = false;
        up++;
        foot.swing = 0;
        foot.fromYaw = foot.yaw;
        chrSet(foot.from, foot.at.x, foot.at.y, foot.at.z);
      }
      const duration = moving ? (1 - g.duty) / g.frequency : 0.28;
      foot.swing = moving && !foot.hurry
        ? offset < g.duty
          ? 1
          : (offset - g.duty) / (1 - g.duty)
        : Math.min(1, foot.swing + dt / duration);
      const a = foot.swing,
        biped = this.feet.length === 2 && leg.halfDepth > 0,
        k = biped ? chrEase(a + 0.03 * Math.sin(Math.PI * a)) - 0.54 * a ** 4 * (1 - a) * (1 - 0.7 * a ** 12) : chrEase(a),
        lead = moving
          ? (1 - a) * duration + (half / speed) * (biped ? 0.84 + chrClamp((leg.sole - 0.03) * 0.46, 0, 0.08) : 1)
          : 0;
      const to = foot.goal;
      const supported = ground(x + this.vx * lead, z + this.vz * lead, r.y, leg.halfDepth, to);
      if (!supported) chrFlat(x, z, r.y, 0, to);
      const f = foot.from,
        p = to.at;
      const ax = f.x + (p.x - f.x) * k,
        az = f.z + (p.z - f.z) * k;
      let ay = f.y + (p.y - f.y) * k;
      if (a < 1) {
        // Get above a riser before crossing it, and stay up until the heel clears.
        const normal = to.normal;
        const span = leg.halfDepth - 0.002;
        for (let side = -1; side <= 1; side += 2) {
          const dx = side * span * s,
            dz = side * span * c;
          if (ground(ax + dx, az + dz, r.y, 0, this.floor))
            ay = Math.max(ay, this.floor.at.y + (normal.x * dx + normal.z * dz) / normal.y);
        }

        const arc = biped ? Math.sin(Math.PI * a) * (1 - a) * 1.72 : Math.sin(Math.PI * a);
        ay += arc * (0.115 * this.length * m.lift * (i === 0 ? 1 - 0.48 * (m.limp ?? 0) : 1) + Math.abs(p.y - f.y) * 0.75);
      } else if (supported) {
        foot.planted = true;
        foot.hurry = false;
        up--;
      }
      chrSet(foot.at, ax, ay, az);
      chrSet(foot.normal, to.normal.x, to.normal.y, to.normal.z);
      foot.yaw = foot.fromYaw + Math.atan2(Math.sin(r.yaw - foot.fromYaw), Math.cos(r.yaw - foot.fromYaw)) * k;
    }
    this.fresh = false;
  }
}
