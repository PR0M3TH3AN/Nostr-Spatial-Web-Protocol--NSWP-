// Metres, +Y up, +Z forward, +X the character's left. Rest pivots are in model space.
export type ChrPoint = { x: number; y: number; z: number };
export const chrPoint = (x = 0, y = 0, z = 0): ChrPoint => ({ x, y, z });
export function chrSet(p: ChrPoint, x: number, y: number, z: number) {
  p.x = x;
  p.y = y;
  p.z = z;
  return p;
}
export const chrDistance = (a: ChrPoint, b: ChrPoint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const chrClamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));
export type ChrBone = { name: string; parent: number; rest: ChrPoint; limit: number; mirror?: number };
export type ChrChain = {
  first: number;
  upper: number;
  lower: number;
  phase: number;
  pole: ChrPoint;
  // From sole to ankle along the support normal. Hands use the palm as their pivot.
  sole: number;
  halfDepth: number;
  // Sampled ankle height and travel for a rounded, asymmetric shoe.
  roll?: { up: number[]; along: number[] };
  heel?: number;
  toe?: number;
};
export type ChrRig = {
  bones: ChrBone[];
  legs: ChrChain[];
  arms: ChrChain[];
  parts: Record<number, number>; // stable Studio part id -> bone index
  confidence: number;
  notes: string[];
};
export function chrMeasure(r: ChrRig) {
  for (const b of r.bones) if (!Number.isFinite(b.rest.x + b.rest.y + b.rest.z)) throw Error("Use finite joint positions.");
  for (const c of [...r.legs, ...r.arms]) {
    const [a, b, d] = r.bones.slice(c.first, c.first + 3);
    c.upper = chrDistance(a.rest, b.rest);
    c.lower = chrDistance(b.rest, d.rest);
    if (Math.min(c.upper, c.lower) < 0.005) throw Error("Separate neighbouring joints by at least 5 mm.");
  }
}
export function chrChain(
  r: ChrRig,
  arm: boolean,
  start: ChrPoint,
  mid: ChrPoint,
  end: ChrPoint,
  pole: ChrPoint,
  sole = 0,
  halfDepth = 0,
) {
  const list = arm ? r.arms : r.legs,
    n = list.length,
    first = r.bones.length;
  const names = arm ? ["shoulder", "elbow", "hand"] : ["hip", "knee", "foot"];
  [start, mid, end].forEach((rest, i) => {
    const bone: ChrBone = {
      name: names[i] + n,
      rest,
      parent: i ? first + i - 1 : arm ? 1 : 0,
      limit: (150 * Math.PI) / 180,
    };
    if (n % 2) {
      bone.mirror = first + i - 3;
      r.bones[bone.mirror].mirror = first + i;
    }
    r.bones.push(bone);
  });
  list.push({ first, upper: 0, lower: 0, pole, phase: ((n + Math.floor(n / 2)) % 2) * 0.5, sole, halfDepth });
  return first;
}
