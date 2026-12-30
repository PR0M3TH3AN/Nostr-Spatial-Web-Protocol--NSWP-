import { isBox, type BoxPart, type Part } from "./architecture.js";
import { samePlane } from "./frame.js";
import { levels } from "./storeys.js";
import type { Block } from "./studio.js";

// Trim stands up to 11 cm out from its wall. Where another building is built against that wall, it lies inside the other
// wall. In a doorway or window there, and along the tops of the walls, its faces can fall into one plane with the other
// building's and flicker. What is inside another wall is therefore not drawn. Only the picture changes: a room still
// counts and saves the same pieces, its opening stays as wide, and trim never stopped anybody.

const axes = [["x", "w"], ["y", "h"], ["z", "d"]] as const;
const meet = (a: BoxPart, b: BoxPart) => axes.every(([x, w]) => a[x] < b[x] + b[w] && b[x] < a[x] + a[w]);
const trims = (p: Part): p is BoxPart => isBox(p) && !!p.detail && !p.fitting && !p.slide && !p.stringer && !p.nosing;
const walls = (p: Part): p is BoxPart => isBox(p) && !p.detail && !p.accent && !p.support && !p.ramp;

function without(p: BoxPart, wall: BoxPart): BoxPart[] {
  if (!meet(p, wall)) return [p];
  const rest = { ...p }, out: BoxPart[] = [];
  for (const [x, w] of axes) {
    const end = rest[x] + rest[w], lo = wall[x], hi = lo + wall[w];
    if (rest[x] < lo) { out.push({ ...rest, [w]: lo - rest[x] }); rest[x] = lo; rest[w] = end - lo; }
    if (end > hi) { out.push({ ...rest, [x]: hi, [w]: end - hi }); rest[w] = hi - rest[x]; }
  }
  return out;
}
/** Two boxes that together are one. */
function joined(a: BoxPart, b: BoxPart): BoxPart | undefined {
  for (const [x, w] of axes) if (axes.every(([y, h]) => y === x || (a[y] === b[y] && a[h] === b[h])) && (a[x] + a[w] === b[x] || b[x] + b[w] === a[x]))
    return { ...a, [x]: Math.min(a[x], b[x]), [w]: a[w] + b[w] };
}
function merged(list: BoxPart[]) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const one = joined(list[i]!, list[j]!);
    if (one) { list.splice(j, 1); list[i] = one; i = -1; break; }
  }
  return list;
}
const around = (list: BoxPart[]): BoxPart => axes.reduce((box, [x, w]) => {
  const lo = Math.min(...list.map((p) => p[x]));
  return { ...box, [x]: lo, [w]: Math.max(...list.map((p) => p[x] + p[w])) - lo };
}, list[0]!);

/** What to draw of a room's pieces. `made` gives the pieces of any other building; `most` is how many one storey may have. */
export function shownParts(blocks: Block[], index: number, made: (index: number) => Part[], most: number): Part[] {
  const room = blocks[index]!, parts = made(index);
  if (room.type !== "room" || room.sketch || !parts.some(trims)) return parts;
  // Nothing of it stands out further than this.
  const out = 700, behind = blocks.flatMap((b, i) => i === index || b.sketch || (b.type !== "room" && b.type !== "wall") || !samePlane(room, b) ||
    b.x >= room.x + room.w + out || b.x + b.w <= room.x - out || b.z >= room.z + room.d + out || b.z + b.d <= room.z - out ? [] : made(i).filter(walls));
  if (!behind.length) return parts;
  let spare = most * levels(room) - parts.length;
  return parts.flatMap((p): Part[] => {
    if (!trims(p)) return [p];
    const by = behind.filter((wall) => meet(p, wall));
    if (!by.length) return [p];
    let left = merged(by.reduce((list, wall) => list.flatMap((q) => without(q, wall)), [p]));
    // A room has only so many pieces. Past that a strip stays whole between its ends that show.
    if (left.length > 1 && left.length - 1 > spare) left = [around(left)];
    spare += 1 - left.length;
    return left;
  });
}
