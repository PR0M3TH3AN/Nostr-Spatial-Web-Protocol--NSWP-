import { flight } from "./inn.js";
import { samePlane } from "./frame.js";
import { settle } from "./skins.js";
import type { Block, Face, Studio } from "./studio.js";

// Store each relationship once. Its two wall cuts use one centre, re-derived
// from the accepted integer bounds. No UUIDs or generated triangle references.
export type Joint = [number, number];
export type Sockets = Partial<Record<Face, number>>;
export const opposite: Record<Face, Face> = { "+X": "-X", "-X": "+X", "+Z": "-Z", "-Z": "+Z" };

export function seam(a: Block, b: Block) {
  if (a.sketch || b.sketch || !samePlane(a,b) || a.type !== "room" || b.type !== "room" || a.y !== b.y) return;
  const face = a.x + a.w === b.x ? "+X" : b.x + b.w === a.x ? "-X" :
    a.z + a.d === b.z ? "+Z" : b.z + b.d === a.z ? "-Z" : undefined;
  if (!face) return;
  if ((a.loft && flight(a).wall===face) || (b.loft && flight(b).wall===opposite[face])) return;
  const x = face.endsWith("X");
  const start = (p: Block) => x ? p.z : p.x;
  const end = (p: Block) => start(p) + (x ? p.d : p.w);
  const lo = Math.max(start(a) + a.thickness, start(b) + b.thickness);
  const hi = Math.min(end(a) - a.thickness, end(b) - b.thickness);
  if (hi - lo < 1700) return;
  // Keep an existing entrance centred if possible. Never shift a stair.
  const mid = (p: Block) => (start(p) + end(p)) / 2;
  const frontA = (a.door ?? "+Z") === face, frontB = (b.door ?? "+Z") === opposite[face];
  if ((frontA && a.steps !== undefined) || (frontB && b.steps !== undefined)) return;
  const center = frontA ? mid(a) : frontB ? mid(b) : Math.round((lo + hi) / 2);
  if (center - lo < 850 || hi - center < 850 || (frontB && mid(b) !== center)) return;
  return { face: face as Face, center };
}

export function sockets(blocks: Block[], joints: Joint[] = []) {
  const cuts: Sockets[] = blocks.map(() => ({}));
  for (const [a,b] of joints) {
    const match = seam(blocks[a], blocks[b]);
    if (!match) throw Error("Keep connected rooms level and touching, or disconnect first.");
    const { face, center } = match, back = opposite[face];
    if (cuts[a][face] !== undefined || cuts[b][back] !== undefined) throw Error("One passage per wall.");
    cuts[a][face] = cuts[b][back] = center;
  }
  return cuts;
}

export function links(blocks: Block[], input?: Joint[]) {
  if (input === undefined) return;
  if (!Array.isArray(input) || input.length > 2 * blocks.length) throw Error("Invalid passage list.");
  const pairs = input.map((pair): Joint => {
    if (!Array.isArray(pair) || pair.length !== 2 ||
        pair.some(i => !Number.isSafeInteger(i) || i < 0 || i >= blocks.length) || pair[0] === pair[1])
      throw Error("Invalid passage.");
    return [Math.min(...pair), Math.max(...pair)];
  }).sort(([a,b],[c,d]) => a - c || b - d);
  sockets(blocks, pairs);
  return pairs.length ? pairs : undefined;
}

export function removeBrush(s: Studio, index: number) {
  s.blocks.splice(index, 1);
  if (s.joints) s.joints = s.joints.filter(pair => !pair.includes(index)).map(([a,b]) =>
    [a > index ? a - 1 : a, b > index ? b - 1 : b]);
}

// Move both faces of a connected partition. The neighbours' far walls stay put.
// Refuse an invalid edit as a unit instead of detaching a door or a room.
export function resize(s: Studio, index: number, next: Block): number[] {
  const old = s.blocks[index];
  const changed = [index];
  for (const pair of s.joints ?? []) {
    if (!pair.includes(index)) continue;
    const i = pair[0] === index ? pair[1] : pair[0];
    const neighbour = s.blocks[i];
    const { face } = seam(old, neighbour)!;
    const axis = face.endsWith("X") ? "x" : "z", size = axis === "x" ? "w" : "d";
    const positive = face.startsWith("+");
    const delta = next[axis] - old[axis] + (positive ? next[size] - old[size] : 0);
    const other = { ...neighbour };
    if (positive) other[axis] += delta;
    other[size] += positive ? -delta : delta;
    if (other[size] < 3000) throw Error("The adjoining room needs at least 3 m.");
    s.blocks[i] = settle(neighbour, other);
    changed.push(i);
  }
  s.blocks[index] = next;
  sockets(s.blocks, s.joints);
  return changed;
}
