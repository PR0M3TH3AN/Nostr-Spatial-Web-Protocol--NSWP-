import type { ChrState } from "./step.js";
import { chrClamp, chrPoint, chrSet, type ChrPoint, type ChrRig } from "./rig.js";
import { ChrWalk, chrEase, chrFlat, chrManners, chrTwoBone, type ChrDials, type ChrGround, type ChrRoot } from "./walk.js";

export type ChrBlock = {
  kind: "swing" | "bounce" | "follow" | "look" | "reach" | "hold" | "noise";
  bone: string;
  strength: number;
  tempo: number;
  phase: number;
  when: "always" | "moving" | "still" | "greeting";
  axis: "x" | "y" | "z";
  // A held point in body space. Look and reach use the caller's permitted world targets.
  point?: ChrPoint;
};
export type ChrIntent = { look?: ChrPoint; reach?: ChrPoint; hand?: number; jaw?: number; grip?: number; greet?: boolean };
export type ChrMotion = { dials: ChrDials; blocks: ChrBlock[] };
export const chrMotion = (): ChrMotion => ({ dials: { ...chrManners.plain }, blocks: [] });
const chrTau = 2 * Math.PI;
const chrEmpty: ChrIntent = {};
const chrNoise = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

// Pivots and goals live for the lifetime of the character. Sample once for both eyes.
// Only the world decides where the body is. There are no action callbacks.
export class ChrPose {
  readonly walk;
  readonly joints;
  readonly layers;
  readonly hands;
  readonly pelvis;
  private pole = chrPoint();
  private goal = chrPoint();
  private shift = 0;
  private greeting = 0;
  private greeted = false;
  private time = 0;
  private readonly details;
  private readonly eyeShare;
  private cycles = 0;
  private readonly explicitReach: boolean;
  private lookYaw = 0;
  private lookPitch = 0;
  private height = 0;
  private hovering: number;
  constructor(
    readonly rig: ChrRig,
    readonly motion = chrMotion(),
  ) {
    this.walk = new ChrWalk(rig);
    this.details = rig.bones
      .map((b, i) => ({ i, name: b.name.toLowerCase() }))
      .slice(4 + 3 * (rig.legs.length + rig.arms.length));
    this.eyeShare = this.details.some((d) => d.name.startsWith("eye") && !d.name.includes("lid")) ? 0.82 : 1;
    this.explicitReach = motion.blocks.some((v) => v.kind === "reach");
    this.joints = rig.bones.map(() => ({ at: chrPoint(), turn: chrPoint(), rise: 0 }));
    this.pelvis = this.joints[0].at;
    this.hands = rig.arms.map(() => ({ swing: 0, weight: 0, target: chrPoint(), request: 0, error: 0 }));
    this.layers = motion.blocks.map((b) => ({
      b,
      index: rig.bones.findIndex((v) => v.name === b.bone),
      arm: rig.arms.findIndex((v) => rig.bones[v.first + 2].name === b.bone),
      weight: 0,
      lag: 0,
      elapsed: 0,
    }));
    this.hovering = rig.legs.length ? 0 : 0.35;
  }
  reset() {
    this.walk.fresh = true;
    this.greeting = this.shift = 0;
    this.greeted = false;
    this.cycles = this.time = this.lookYaw = this.lookPitch = 0;
    for (let i = 0; i < this.layers.length; i++) this.layers[i].weight = this.layers[i].elapsed = this.layers[i].lag = 0;
    for (let i = 0; i < this.hands.length; i++) this.hands[i].swing = this.hands[i].weight = 0;
  }
  step(root: ChrRoot, dt: number, ground: ChrGround = chrFlat, intent: ChrIntent = chrEmpty) {
    if (!(dt > 0 && dt <= 0.1)) throw Error("Supply a fixed step up to 0.1 seconds.");
    const w = this.walk,
      r = this.rig,
      j = this.joints,
      b = r.bones,
      m = this.motion.dials;
    const first = w.fresh;
    const before = w.phase;
    w.follow(root, dt, m, ground);
    if (!first && w.phase < before) this.cycles++;
    this.time += dt;
    const moving = w.speed > 0.08,
      s = Math.sin(root.yaw),
      c = Math.cos(root.yaw);
    const base = b[0].rest;
    for (let i = 0; i < j.length; i++) {
      chrSet(j[i].turn, 0, 0, 0);
      j[i].rise = 0;
    }
    const requestedHand = intent.reach ? (intent.hand ?? (this.explicitReach ? -1 : 0)) : -1;
    for (let i = 0; i < this.hands.length; i++) {
      const h = this.hands[i];
      h.request = 0;
      if (intent.reach && requestedHand === i) {
        const p = intent.reach;
        chrSet(h.target, p.x, p.y, p.z);
        h.request = 1;
      }
    }
    if (intent.greet && !this.greeted) this.greeting = 1.45;
    this.greeted = !!intent.greet;
    this.greeting = Math.max(0, this.greeting - dt);
    let look = 1;
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i],
        v = layer.b,
        d = j[layer.index];
      const active =
        (v.when === "greeting" && this.greeting > 0) ||
        v.when === "always" ||
        (moving ? v.when === "moving" : v.when === "still");
      // Sustained constraints start after the selected fraction of a stride.
      // Oscillators use that fraction as a phase offset on the gait clock.
      const sustained = v.kind === "hold" || v.kind === "look" || v.kind === "reach" || v.kind === "follow";
      layer.elapsed = active ? layer.elapsed + dt * w.gait.frequency : 0;
      const on = active && (!sustained || layer.elapsed >= v.phase);
      layer.weight += ((on ? 1 : 0) - layer.weight) * Math.min(1, dt * 12 * (sustained ? v.tempo : 1));
      const strength = v.strength * layer.weight;
      const phase = (v.when === "moving" ? this.cycles + w.phase : this.time) * v.tempo + v.phase;
      const wave = Math.sin(chrTau * phase);
      switch (v.kind) {
        case "swing":
          d.turn[v.axis] += wave * strength;
          break;
        case "bounce":
          d.rise += 0.08 * strength * (1 - wave);
          break;
        case "follow":
          break; // Sample the parent after all direct contributions.
        case "noise": {
          const n = Math.floor(phase),
            t = chrEase(phase - n);
          d.turn[v.axis] += strength * (chrNoise(n) * (1 - t) + chrNoise(n + 1) * t);
          break;
        }
        case "look":
          look = strength;
          break;
        case "reach":
        case "hold": {
          const h = this.hands[layer.arm],
            target = v.kind === "hold" ? v.point : intent.reach;
          if (target && strength > 0 && requestedHand !== layer.arm) {
            if (v.kind === "hold")
              chrSet(
                h.target,
                root.x + c * target.x + s * target.z,
                root.y + target.y,
                root.z + c * target.z - s * target.x,
              );
            else chrSet(h.target, target.x, target.y, target.z);
            h.request = strength;
          }
          break;
        }
      }
    }
    const stride = chrTau * w.phase,
      energy = Math.min(1, w.speed * 1.8);
    const twist = energy * Math.cos(stride) * 0.095 * m.sway;
    j[0].turn.y -= twist;
    j[1].turn.y += twist * 1.22;
    j[1].turn.x += w.lean;
    if (r.legs.length === 4) {
      const flex = 0.072 * energy * Math.sin(2 * stride);
      j[0].turn.x -= flex;
      j[1].turn.x += flex;
      j[3].turn.x -= flex * 1.5;
    }
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i],
        v = layer.b;
      if (v.kind !== "follow") continue;
      const source = j[b[layer.index].parent].turn[v.axis];
      layer.lag += (source - layer.lag) * Math.min(1, dt * v.tempo * 4);
      j[layer.index].turn[v.axis] += v.strength * layer.weight * layer.lag;
    }
    for (let i = 0; i < j.length; i++) {
      const d = j[i],
        limit = b[i].limit;
      d.rise = Math.min(0.16, d.rise);
      chrSet(
        d.turn,
        chrClamp(d.turn.x, -limit, limit),
        chrClamp(d.turn.y, -limit, limit),
        chrClamp(d.turn.z, -limit, limit),
      );
    }
    let support = 0,
      count = 0;
    for (let i = 0; i < r.legs.length; i++)
      if (w.feet[i].planted) {
        support += b[r.legs[i].first].rest.x;
        count++;
      }
    this.shift +=
      ((count ? chrClamp(support / count, -0.12, 0.12) * energy * m.sway * 0.37 : 0) - this.shift) * Math.min(1, dt * 13);
    const sway = this.shift;
    const hipTurn = j[0].turn.y,
      hs = Math.sin(root.yaw + hipTurn),
      hc = Math.cos(root.yaw + hipTurn);
    const bob = this.hovering
      ? this.hovering + 0.055 * Math.sin(this.time * 3)
      : moving
        ? 0.018 * Math.min(1, w.speed) * Math.cos(2 * chrTau * w.phase) - w.drop
        : 0;
    let y = root.y + base.y + bob + j[0].rise;
    const x = root.x + c * sway,
      z = root.z - s * sway;
    // Lower the hips to keep every planted ankle in range, including the lower
    // of two treads. Raise them gradually again after the trailing foot lifts.
    for (let i = 0; i < r.legs.length; i++) {
      const l = r.legs[i],
        p = b[l.first].rest,
        f = w.feet[i],
        a = f.at,
        n = f.normal;
      const hip = j[l.first].at,
        ankle = j[l.first + 2].at;
      chrSet(hip, x + hc * p.x + hs * p.z, p.y - base.y, z + hc * p.z - hs * p.x);
      const extra = f.planted ? 0 : j[l.first + 2].rise * Math.sin(Math.PI * f.swing);
      chrSet(ankle, a.x + n.x * l.sole, a.y + n.y * l.sole + extra, a.z + n.z * l.sole);
      const h = (l.upper + l.lower - 0.00011) ** 2 - (ankle.x - hip.x) ** 2 - (ankle.z - hip.z) ** 2;
      if (h > 0) y = Math.min(y, ankle.y + Math.sqrt(h) - hip.y);
    }
    if (!first) y = Math.min(y, this.height + dt * 1.2);
    chrSet(this.pelvis, x, (this.height = y), z);
    const chest = j[1],
      head = j[2];

    for (let i = 1; i <= 3; i++) {
      const p = b[i].rest,
        dy = p.y - base.y,
        dz = p.z - base.z;
      const a = i === 2 ? chest.turn.x : 0;
      const forward = p.z + Math.sin(a) * dy + (Math.cos(a) - 1) * dz;
      chrSet(
        j[i].at,
        x + c * p.x + s * forward,
        y + dy * Math.cos(a) - dz * Math.sin(a) + j[i].rise + (i === 2 ? chest.rise * 0.75 : 0),
        z + c * forward - s * p.x,
      );
    }
    const at = intent.look;
    let yaw = 0,
      pitch = 0;
    if (at) {
      const dx = at.x - head.at.x,
        dz = at.z - head.at.z;
      yaw = Math.atan2(c * dx - s * dz, s * dx + c * dz);
      pitch = Math.atan2(head.at.y - at.y, Math.hypot(dx, dz));
    }
    const k = Math.min(1, dt * 8);
    this.lookYaw += (chrClamp(yaw, -b[2].limit, b[2].limit) - this.lookYaw) * k;
    this.lookPitch += (chrClamp(pitch, -Math.PI / 4, Math.PI / 3) - this.lookPitch) * k;
    head.turn.y = chrClamp(head.turn.y + this.lookYaw * look * this.eyeShare, -b[2].limit, b[2].limit);
    head.turn.x = chrClamp(head.turn.x + this.lookPitch * look * this.eyeShare, -Math.PI / 4, Math.PI / 3);

    for (let i = 0; i < r.legs.length; i++) {
      const l = r.legs[i],
        u = l.first,
        p = l.pole;
      j[u].at.y += y;
      chrSet(this.pole, c * p.x + s * p.z, p.y, c * p.z - s * p.x);
      chrTwoBone(j[u].at, j[u + 2].at, l.upper, l.lower, this.pole, j[u + 1].at, j[u + 2].at, b[u + 1].limit);
    }
    for (let i = 0; i < r.arms.length; i++) {
      const l = r.arms[i],
        u = l.first,
        p = b[u].rest,
        h = this.hands[i];
      const lean = chest.turn.x,
        dy = p.y - base.y,
        forward = p.z + Math.sin(lean) * dy;
      const cs = Math.sin(root.yaw + chest.turn.y),
        cc = Math.cos(root.yaw + chest.turn.y);
      const shoulder = chrSet(
        j[u].at,
        x + cc * p.x + cs * forward,
        y + dy * Math.cos(lean) + chest.rise,
        z + cc * forward - cs * p.x,
      );
      const swing = -w.arm * Math.cos(chrTau * (w.phase + l.phase - (w.gait.duty - 0.5) / 2));
      h.swing += (swing - h.swing) * Math.min(1, dt / 0.05);
      const a = h.swing + j[u].turn.x,
        bend = 0.12 + 0.6 * Math.max(0, a);
      const lift = j[u].turn.z,
        fore = lift + j[u + 1].turn.z;
      const along = l.upper * Math.sin(a) + l.lower * Math.sin(a + bend);
      const side = l.upper * Math.cos(a) * Math.sin(lift) + l.lower * Math.cos(a + bend) * Math.sin(fore);
      const down = l.upper * Math.cos(a) * Math.cos(lift) + l.lower * Math.cos(a + bend) * Math.cos(fore);
      const goal = chrSet(
        this.goal,
        shoulder.x + s * along + c * side,
        shoulder.y - down,
        shoulder.z + c * along - s * side,
      );
      h.weight += chrClamp(h.request - h.weight, -dt / 0.4, dt / 0.4);
      const t = chrEase(h.weight);
      // Let a forearm swing across a held pose. A live reach owns the
      // final contact, so the swing fades out as the hand reaches it.
      const wave = requestedHand === i ? 0 : Math.sin(j[u + 1].turn.z) * l.lower;

      goal.x += (h.target.x - goal.x) * t;
      goal.y += (h.target.y - goal.y) * t;
      goal.z += (h.target.z - goal.z) * t;
      goal.x += c * wave * t;
      goal.z -= s * wave * t;
      chrSet(this.pole, c * l.pole.x + s * l.pole.z, l.pole.y, c * l.pole.z - s * l.pole.x);
      h.error = chrTwoBone(shoulder, goal, l.upper, l.lower, this.pole, j[u + 1].at, j[u + 2].at, b[u + 1].limit);
    }
    // Eyeballs finish a glance before the neck catches up. Lids pivot
    // around the eye centre. Optional detail joints stay local to the pose.
    const blink = Math.max(0, 1 - Math.abs((this.time % 3.71) - 2.93) / 0.095);
    for (let k = 0; k < this.details.length; k++) {
      const { i, name } = this.details[k],
        t = j[i].turn;
      if (name.includes("lid")) t.x = blink * (name.includes("lower") ? -0.36 : 0.92);
      else if (name.startsWith("eye")) {
        t.y = chrClamp(yaw - head.turn.y, -0.32, 0.32) * look;
        t.x = chrClamp(pitch - head.turn.x, -0.22, 0.22) * look;
      } else if (name.startsWith("jaw")) t.x = chrClamp(intent.jaw ?? 0, 0, 1) * 0.42;
      else if (name.startsWith("ear")) t.x = 0.07 * Math.sin(chrTau * w.phase) * Math.min(1, w.speed);
      else if (name.startsWith("finger")) t.x = chrClamp(intent.grip ?? 0, 0, 1) * 0.85;
      else if (name.startsWith("tail")) t.y = j[3].turn.y * 0.4;
      const limit = b[i].limit;
      chrSet(t, chrClamp(t.x, -limit, limit), chrClamp(t.y, -limit, limit), chrClamp(t.z, -limit, limit));
    }
    return this;
  }
}

// A display samples two already accepted roots. Return true when the caller
// must clear any planted feet and smoothing history on this transition.
export function chrBetween(out: ChrRoot, a: ChrState, b: ChrState, fraction: number) {
  const snap = b.teleport || b.actor !== a.actor || b.step !== a.step + 1;
  const t = snap ? 1 : chrClamp(fraction, 0, 1);
  out.x = (a.position[0] + t * (b.position[0] - a.position[0])) * 0.001;
  out.y = (a.position[1] + t * (b.position[1] - a.position[1])) * 0.001;
  out.z = (a.position[2] + t * (b.position[2] - a.position[2])) * 0.001;
  const turn = ((b.facing - a.facing + 54000) % 36000) - 18000;
  out.yaw = (((a.facing + t * turn + 36000) % 36000) * Math.PI) / 18000;
  return snap;
}
