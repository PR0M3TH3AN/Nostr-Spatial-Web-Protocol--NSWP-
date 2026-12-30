import { chrRest, type ChrFigure } from "./character-skin.js";
import { figure } from "./character-source.js";
import {
  ChrPose,
  chrPoint,
  chrSet,
  chrClamp,
  type ChrGround,
  type ChrIntent,
} from "../../../packages/sdk/src/characters/index.js";
import type { ChrDraft } from "./character-commands.js";

export const chrStep = 1 / 72;
export const chrTread = 0.45,
  chrStairs = -2.7,
  chrRise = 0.075;
// A cross section shared by the mesh and all ground queries. The uneven
// stretch is piecewise planar so a planted sole can lie flush on each face.
export const chrPath = [
  [-13, -0.81],
  [-9, -0.81],
  [-6, -0.45],
  [-5.2, -0.39],
  [-4.4, -0.48],
  [-3.6, -0.42],
  [chrStairs, -0.45],
];
export function chrFloor(z: number) {
  if (z >= 0) return 0;
  if (z >= chrStairs) return (Math.floor((z - chrStairs) / chrTread) - 5) * chrRise;
  for (let i = 1; i < chrPath.length; i++) {
    const a = chrPath[i - 1],
      b = chrPath[i];
    if (z <= b[0]) return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
  }
  return 0;
}
export const chrGround: ChrGround = (x, z, _, margin, out) => {
  let slope = 0;
  if (z < chrStairs) {
    for (let i = 1; i < chrPath.length; i++) {
      const a = chrPath[i - 1],
        b = chrPath[i];
      if (z <= b[0]) {
        z = chrClamp(z, a[0] + margin, b[0] - margin);
        slope = (b[1] - a[1]) / (b[0] - a[0]);
        break;
      }
    }
  } else if (z < 0) {
    const a = chrStairs + Math.floor((z - chrStairs) / chrTread) * chrTread;
    z = chrClamp(z, a + margin, a + chrTread - margin);
  } else z = Math.max(margin, z);
  const n = 1 / Math.sqrt(1 + slope * slope);
  chrSet(out.normal, 0, n, -slope * n);
  chrSet(out.at, x, chrFloor(z), z);
  return true;
};
export const chrLever = chrPoint(-0.25, 1.03, 1.68);
export const chrEnd = 1.23;
// Resolve the catalogue before the first edit, including a put and a joint
// correction submitted in the same job. Later changes keep this fitted rig.
export function chrDressed(d: ChrDraft, f = d.figure ?? (d.example ? figure(d.example) : undefined)): ChrDraft {
  return f && d.figure !== f ? { ...d, figure: f, pins: {}, rig: chrRest(d.rig, f) } : d;
}
export class ChrActor {
  ground: ChrGround = chrGround;
  readonly pose;
  // A command can land between distant pose samples.
  gesturePending = false;
  readonly root = { x: 0, y: 0, z: 0, yaw: 0 };
  readonly input: ChrIntent = {};
  readonly speed;
  readonly start;
  constructor(
    readonly draft: ChrDraft,
    readonly lane = 0,
    readonly figureData: ChrFigure | undefined = draft.figure ?? (draft.example ? figure(draft.example) : undefined),
  ) {
    this.draft = chrDressed(draft, figureData);
    this.pose = new ChrPose(this.draft.rig, draft.motion);
    this.speed = chrClamp(this.pose.walk.length * 1.42, 0.52, 1.18) * (draft.motion.dials.pace ?? 1);
    this.start = -11.8;
  }
  // A fixture path only. The pose has no way to move the traveller or lever.
  route(time: number, eye: Readonly<ReturnType<typeof chrPoint>>, lever = false) {
    const run = 2.6,
      walk = chrEnd - this.start - run;
    const seconds = (walk + run / 2) / this.speed;
    const t = time % (2 * seconds + 5);
    const out = t < seconds + 3.5;
    const u = out ? Math.min(t, seconds) : Math.max(0, seconds - (t - seconds - 3.5));
    const travel = u * this.speed;
    const z = this.start + travel + Math.min(run / 2, travel);
    chrSet(this.root, this.lane, chrFloor(z), z);
    this.root.yaw = Math.PI * (chrClamp((t - seconds - 2.3) / 1.2, 0, 1) + chrClamp((t - 2 * seconds - 3.8) / 1.2, 0, 1));
    this.input.look = eye;
    this.input.reach = lever && t > seconds + 0.25 && t < seconds + 1.8 ? chrLever : undefined;
  }
}

export class ChrMeasures {
  private anchors;
  private held;
  slipMm = 0;
  heightMm = 0;
  // Largest horizontal offset between pelvis and centre of planted feet.
  // A visual balance cue, not a physical stability test.
  balanceMm: number | null = null;
  reachMm: number | null = null;
  private supported = 0;
  private frames = 0;
  get supportFraction() {
    return this.frames ? this.supported / this.frames : 0;
  }
  constructor(pose: ChrPose) {
    this.anchors = pose.walk.feet.map(() => chrPoint());
    this.held = pose.walk.feet.map(() => false);
  }
  // Compare the solved sole to its first drawn position for the entire
  // stance, not to the previous frame or to the walker's requested plant.
  sample(pose: ChrPose, reach?: ChrIntent["reach"]) {
    let count = 0,
      sumX = 0,
      sumZ = 0;
    for (let i = 0; i < pose.rig.legs.length; i++) {
      const f = pose.walk.feet[i],
        l = pose.rig.legs[i],
        p = pose.joints[l.first + 2].at;
      const x = p.x - f.rocker.x,
        y = p.y - f.rocker.y,
        z = p.z - f.rocker.z;
      if (f.contact) {
        count++;
        sumX += x;
        sumZ += z;
        const a = this.anchors[i];
        if (!this.held[i]) chrSet(a, x, y, z);
        this.slipMm = Math.max(this.slipMm, 1000 * Math.hypot(x - a.x, y - a.y, z - a.z));
        this.heightMm = Math.max(this.heightMm, 1000 * Math.abs(y - chrFloor(z)));
      }
      this.held[i] = f.contact;
    }
    if (count) {
      this.supported++;
      this.balanceMm = Math.max(
        this.balanceMm ?? 0,
        1000 * Math.hypot(pose.pelvis.x - sumX / count, pose.pelvis.z - sumZ / count),
      );
    }
    this.frames++;
    if (reach && pose.rig.arms[0] && pose.hands[0].weight >= 0.999) {
      const p = pose.joints[pose.rig.arms[0].first + 2].at;
      this.reachMm = 1000 * Math.hypot(p.x - reach.x, p.y - reach.y, p.z - reach.z);
    }
  }
}
