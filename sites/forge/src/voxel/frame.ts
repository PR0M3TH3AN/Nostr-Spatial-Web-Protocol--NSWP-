import { ends } from "./stairs.js";
import type { Block, Studio } from "./studio.js";

// A connected building shares a local work plane. Integers are millimetres,
// angles are hundredths of a degree clockwise on the plan (+X toward +Z).
export type Frame = { angle: number; x: number; z: number };
export const radians = (frame?: Frame) => (frame?.angle ?? 0) * (Math.PI / 18000);
export function samePlane(a: Block, b: Block) {
  return a.frame?.angle === b.frame?.angle && a.frame?.x === b.frame?.x && a.frame?.z === b.frame?.z;
}
export function toPlan(frame: Frame | undefined, x: number, z: number, inverse = false) {
  if (!frame) return { x, z };
  const angle = radians(frame) * (inverse ? -1 : 1), c = Math.cos(angle), s = Math.sin(angle);
  return { x: frame.x+c*(x-frame.x)-s*(z-frame.z), z: frame.z+s*(x-frame.x)+c*(z-frame.z) };
}

export function validateFrame(b: Block, half=32000) {
  const { frame } = b;
  if (frame === undefined) return;
  if (!frame || !Number.isSafeInteger(frame.angle) || frame.angle < 1 || frame.angle >= 36000 ||
      !Number.isSafeInteger(frame.x) || !Number.isSafeInteger(frame.z) ||
      Math.abs(frame.x)>2*half || Math.abs(frame.z)>2*half) throw Error("Invalid building angle.");
  return { angle:frame.angle, x:frame.x || 0, z:frame.z || 0 };
}

export function boundsOK(frame: Frame | undefined, x: number,z: number,w: number,d: number,half=32000) {
  if (!frame) return x >= -half && z >= -half && x+w <= half && z+d <= half;
  for (const u of [x,x+w]) for (const v of [z,z+d]) {
    const p = toPlan(frame,u,v);
    if (Math.abs(p.x)>half+.00001 || Math.abs(p.z)>half+.00001) return false;
  }
  return true;
}

export function connected(s: Studio, index: number) {
  const ids = new Set([index]), stairs = ends(s.blocks,s.stairs);
  for (const i of ids) {
    for (const pair of s.joints ?? []) {
      if (pair[0] === i) ids.add(pair[1]);
      if (pair[1] === i) ids.add(pair[0]);
    }
    for (const [a,b] of stairs) {
      if (a === i) ids.add(b);
      if (b === i) ids.add(a);
    }
  }
  return ids;
}
/** Whether a wall or a stair joins this room to another. Cheap: labels ask it often. */
export const joined = (s: Studio, index: number) => {
  const id = s.blocks[index]?.id;
  return !!s.joints?.some(pair => pair.includes(index)) || !!id && !!s.stairs?.some(v => v.from === id || v.to === id);
};
export function angleFrame(b: Block, hundredths: number): Frame | undefined {
  if (!Number.isSafeInteger(hundredths)) throw Error("Enter an angle in degrees.");
  const angle = ((hundredths % 36000) + 36000) % 36000;
  if (!angle) return;
  return { angle, x:b.frame?.x ?? Math.round(b.x+b.w/2), z:b.frame?.z ?? Math.round(b.z+b.d/2) };
}
export function rotate(s: Studio, index: number, hundredths: number) {
  const frame = angleFrame(s.blocks[index], hundredths);
  const group = connected(s,index);
  for (const i of group) {
    const b = { ...s.blocks[i] };
    if (frame) b.frame = frame;
    else delete b.frame;
    s.blocks[i] = b;
  }
  return [...group];
}

// Translate in world axes, moving the pivot by the same amount. All rooms
// in a connected building keep their original local offsets and seams.
export function shifted(b: Block, dx: number, dz: number): Block {
  const next = { ...b, x: b.x + dx, z: b.z + dz };
  if (b.frame) next.frame = { ...b.frame, x: b.frame.x + dx, z: b.frame.z + dz };
  return next;
}
export function translate(s: Studio, index: number, dx: number, dz: number) {
  const group = connected(s,index);
  for (const i of group) s.blocks[i] = shifted(s.blocks[i],dx,dz);
  const stairs = ends(s.blocks,s.stairs);
  if (s.stairs) s.stairs = s.stairs.map((v,i) => group.has(stairs[i][0]) ? { ...v, x: v.x+dx, z: v.z+dz } : v);
}

// A free line follows the stroke itself. Centering on the segment keeps
// endpoint error under a few mm at the maximum map span.
export function freeWall(a: number[], end: number[], height: number, thickness: number, finish: Block["finish"]): Block {
  const dx = end[0]-a[0], dz = end[2]-a[2];
  const w = Math.round(Math.hypot(dx,dz)*1000);
  const x = Math.round((a[0]+end[0])*500-w/2);
  const z = Math.round((a[2]+end[2])*500-thickness/2);
  const b: Block = { x,z,y:Math.round(a[1]*1000),w,d:thickness,h:height,finish,thickness,type:"wall" };
  const frame = angleFrame(b, Math.round(Math.atan2(dz,dx)*18000/Math.PI));
  if (frame) b.frame = frame;
  return b;
}
