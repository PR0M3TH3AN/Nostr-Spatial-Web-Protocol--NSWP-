import { carryLook, runOn } from "./look-moves.js";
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

// A long path is several pieces (long-path.ts).
export const isPath = (b?: Block) => b?.sketch?.width !== undefined;

/** Whether path `b` goes on where path `a` ends. */
function follows(a: Block, b: Block) {
  if (a.y !== b.y || a.h !== b.h || a.sketch!.width !== b.sketch!.width || !samePlane(a, b)) return false;
  const p = a.sketch!.points, q = b.sketch!.points, n = p.length;
  const x = a.x + p[n - 1][0], z = a.z + p[n - 1][1];
  return b.x + q[0][0] === x && b.z + q[0][1] === z &&
    b.x + q[1][0] - x === x - a.x - p[n - 2][0] && b.z + q[1][1] - z === z - a.z - p[n - 2][1];
}
/** The pieces that make one path with this one, from its beginning to its end. For anything else only itself. */
export function piecesOf(blocks: readonly Block[], index: number): number[] {
  if (!isPath(blocks[index])) return [index];
  const line = [index], paths = blocks.flatMap((b, i) => (isPath(b) && i !== index ? [i] : []));
  const take = (fits: (i: number) => boolean) => {
    const at = paths.findIndex(fits);
    return at < 0 ? undefined : paths.splice(at, 1)[0];
  };
  for (let i; (i = take((j) => follows(blocks[line[line.length - 1]], blocks[j]))) !== undefined; ) line.push(i);
  for (let i; (i = take((j) => follows(blocks[j], blocks[line[0]]))) !== undefined; ) line.unshift(i);
  return line;
}
/** The box round a whole path, in its own plane. */
export function boxOfPath(blocks: readonly Block[], line: number[]) {
  const all = line.map((i) => blocks[i]), x = Math.min(...all.map((b) => b.x)), z = Math.min(...all.map((b) => b.z));
  return { x, z, w: Math.max(...all.map((b) => b.x + b.w)) - x, d: Math.max(...all.map((b) => b.z + b.d)) - z };
}


export function connected(s: Studio, index: number) {
  const ids = new Set(piecesOf(s.blocks, index));
  for (const i of ids) for (const pair of s.joints ?? []) {
    if (pair[0] === i) ids.add(pair[1]);
    if (pair[1] === i) ids.add(pair[0]);
  }
  return ids;
}
export function angleFrame(b: Block, hundredths: number): Frame | undefined {
  if (!Number.isSafeInteger(hundredths)) throw Error("Enter an angle in degrees.");
  const angle = ((hundredths % 36000) + 36000) % 36000;
  if (!angle) return;
  return { angle, x:b.frame?.x ?? Math.round(b.x+b.w/2), z:b.frame?.z ?? Math.round(b.z+b.d/2) };
}
export function rotate(s: Studio, index: number, hundredths: number) {
  const group = connected(s,index), p = s.blocks[index];
  const frame = angleFrame(isPath(p) ? { ...p, ...boxOfPath(s.blocks, [...group]) } : p, hundredths);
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
  carryLook(next, dx, 0, dz);
  return next;
}
export function translate(s: Studio, index: number, dx: number, dz: number) {
  const all = connected(s,index);
  for (const i of all) s.blocks[i] = shifted(s.blocks[i],dx,dz);
  for (const i of all) runOn(s.blocks, i, all);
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
