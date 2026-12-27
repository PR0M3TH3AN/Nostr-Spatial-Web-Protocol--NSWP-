import { expect, it } from "vitest";
import { gaitAt, twoBone, Walker } from "../src/docent-walk.js";
import {
  chrChain,
  chrMeasure,
  chrPoint,
  chrGait,
  chrManners,
  chrTwoBone,
  ChrPose,
  type ChrRig,
} from "../src/characters/index.js";

function chrBiped() {
  const rig: ChrRig = {
    bones: ["pelvis", "chest", "head", "tail"].map((name, i) => ({
      name,
      rest: chrPoint(0, 0.92 + i * 0.25, 0),
      limit: 1,
      parent: i - 1,
    })),
    arms: [],
    legs: [],
    confidence: 100,
    notes: [],
    parts: {},
  };
  for (const x of [-0.1, 0.1]) chrChain(rig, false, chrPoint(x, 0.92), chrPoint(x, 0.46), chrPoint(x), chrPoint(0, 0, 1));
  chrMeasure(rig);
  return rig;
}

it("matches Docent and the four recorded Agents gait settings", () => {
  const out = { frequency: 0, duty: 0, travel: 0 };
  for (const speed of [0, 0.5, 1.6, 2, 3, 4])
    for (const length of [0.35, 0.92, 1.7]) {
      chrGait(out, speed, length, chrManners.plain);
      expect(out).toEqual(gaitAt(speed, length));
    }
  // Recorded from nswp-agents/src/walker/walker.ts so a checkout stands alone.
  const agents = [
    [1.5, 0.5724198250728864, 0.7632264334305151],
    [1.9500000000000002, 0.6524198250728863, 0.6691485385362936],
    [1.275, 0.5324198250728863, 0.835168353055508],
    [1.875, 0.6724198250728863, 0.7172478134110788],
  ];
  for (const [i, m] of Object.values(chrManners).entries()) {
    chrGait(out, 2, 0.92, m);
    expect([out.frequency, out.duty, out.travel]).toEqual(agents[i]);
  }
});
it("keeps the planted and swinging point-foot trace of both walkers", () => {
  const pose = new ChrPose(chrBiped());
  const docent = new Walker({ x: 0, z: 0 }, 0, { thigh: 0.46, shin: 0.46, hipWidth: 0.1, lift: 0.1 });
  const agents = [
    [0, 0],
    [0.6794795474912132, 0.19590888658479866],
    [0.9747542659959381, 1.031584201338797],
    [1.490147477726037, 1.5422552874927518],
    [2.1678640701026812, 1.9484847787855584],
  ];
  for (let k = 0; k <= 144; k++) {
    const root = { x: 0, y: 0, z: k / 72, yaw: 0 };
    const old = docent.follow(root, 0, 1 / 72);
    pose.step(root, 1 / 72);
    expect(pose.walk.lean).toBeCloseTo(old.lean, 10);
    if (k % 36) continue;
    for (let i = 0; i < 2; i++) {
      const f = pose.walk.feet[i];
      expect(f.at.z).toBeCloseTo(agents[k / 36][i], 10);
      expect(f.planted).toBe(old.legs[i].planted);
      expect(f.at.z).toBeCloseTo(old.legs[i].foot.z, 8);
    }
  }
});
it("reuses the two-bone solution and keeps a perpendicular bend for collinear poles", () => {
  const root = chrPoint(0, 0.81),
    foot = chrPoint(0, 0, 0.12),
    pole = chrPoint(0, 0, 1),
    mid = chrPoint(),
    end = chrPoint();
  expect(chrTwoBone(root, foot, 0.46, 0.46, pole, mid, end)).toBe(0);
  expect(mid.z).toBeCloseTo(0.2674381123848716, 12);
  expect(mid.y).toBeCloseTo(twoBone(root, foot, 0.46, 0.46, pole).mid.y, 12);
  for (const d of [0, 0.3, 2]) {
    chrTwoBone(root, chrPoint(0, 0.81, d), 0.5, 0.4, pole, mid, end, 2);
    expect(Math.hypot(mid.x, mid.y - 0.81, mid.z)).toBeCloseTo(0.5, 10);
    expect(Math.hypot(mid.x - end.x, mid.y - end.y, mid.z - end.z)).toBeCloseTo(0.4, 10);
  }
});
it("takes fixed external steps, resets on rebind and reuses the result buffers", () => {
  const p = new ChrPose(chrBiped()),
    j = p.joints[4].at,
    f = p.walk.feet[0].at;
  const run = () => {
    for (let i = 0; i < 100; i++) p.step(Object.freeze({ x: 0, y: 1, z: i / 20, yaw: 0 }), 1 / 20);
    return structuredClone(p.joints);
  };
  const first = run();
  p.reset();
  expect(run()).toEqual(first);
  expect(p.joints[4].at).toBe(j);
  expect(p.walk.feet[0].at).toBe(f);
  expect(() => p.step({ x: 0, y: 0, z: 0, yaw: 0 }, 0)).toThrow();
});
