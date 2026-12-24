import { samePlane } from "./frame.js";
import { stairClearance } from "./inn.js";
import { contains, knots, type Point } from "./sketch.js";
import type { Part } from "./architecture.js";
import type { Block, Face, Studio } from "./studio.js";

// Stairs between two landings (world format 24). Rooms stay one storey each and are stacked. A stair is a piece of its own: it stands
// on the floor of one room and arrives on the floor of the one over it. Only its place and shape are saved. How many steps it has,
// how high they are and which part of the floor and ceiling it cuts follow from the two rooms, so it goes along when one is raised.
// All values are millimetres in the plan the two rooms share.
export interface Stair {
  /** The room it stands in and the room it arrives in, by the building piece's lasting number (`Block.id`). */
  from: number;
  to: number;
  /** The middle of its first edge, and the way one walks from there. */
  x: number;
  z: number;
  up: Face;
  width: number;
  /** The run of one step. */
  going: number;
  /** A landing after so many steps, and the way it turns there. `back`: all the way round, beside the first flight. */
  first?: number;
  turn?: "left" | "right";
  back?: true;
  /** A steep one through a hatch, where there is no room for a stair. */
  steep?: true;
}
/** A stair without its rooms: a place and a shape to try. */
export type Flight = Omit<Stair, "from" | "to">;
export type Rect = { x: number; z: number; w: number; d: number };
/** What a stair cuts out of the floor it arrives at (`floor`) or the ceiling it leaves through. `foot` and `rise` say which stair it was. */
export type Hole = Rect & { ceiling?: true; foot: number; rise: number };
export type StairPlan = {
  /** The height between the floors, the steps' own height, how many of those there are, and the length of all flights. */
  rise: number;
  riser: number;
  risers: number;
  run: number;
  parts: Part[];
  /** The floor it stands on, with its rails; what it cuts; and the places in front of it that stay free, below and above. */
  footprint: Rect[];
  holes: Rect[];
  foot: Rect;
  head: Rect;
};

export const rail = 60, guard = 80, spine = 100, apron = 900, headroom = 2000, maxRise = 6000;
export const goings = { min: 250, max: 300 } as const, steepGoing = 150;
/** A lower room keeps this much ceiling, so that the ground over it stays whole and flat (see foundations.ts). */
export const cellarLid = 400;
const highest = { stair: 190, steep: 230 } as const;
/** Nearer to a wall than this nobody falls, and no rail fits. */
const beside = 150;
/** Half the width of somebody walking. The same as FOOT in blockout.ts. */
const body = 230;

/** The largest lasting number of a building piece. */
export const maxId = 1_000_000;
type Rooms = Pick<Studio, "blocks" | "stairs" | "models">;
/** Which rooms each stair joins, by their place in the list now. */
export function ends(blocks: readonly Block[], stairs: readonly Stair[] = []): [number, number][] {
  if (!stairs.length) return [];
  const at = new Map<number, number>();
  blocks.forEach((b, i) => { if (b.id) at.set(b.id, i); });
  return stairs.map(({ from, to }) => {
    const a = at.get(from), b = at.get(to);
    if (a === undefined || b === undefined) throw Error("A stair has lost its room.");
    return [a, b];
  });
}
/** Puts a stair between two rooms and gives them the numbers it knows them by. */
export function addStair<S extends Rooms>(s: S, from: number, to: number, flight: Flight): S {
  const blocks = s.blocks.slice(), used = new Set<number>();
  for (const b of blocks) if (b.id) used.add(b.id);
  // A copy fastened to a piece (`fix`, format 23) may have come without it. Its number is taken too.
  for (const n of fastened(s)) used.add(n);
  const number = (i: number) => {
    if (blocks[i].id) return blocks[i].id!;
    let id = 1;
    while (used.has(id)) id++;
    if (id > maxId) throw Error("Too many numbered building pieces.");
    used.add(id);
    blocks[i] = { ...blocks[i], id };
    return id;
  };
  return { ...s, blocks, stairs: [...(s.stairs ?? []), { ...flight, from: number(from), to: number(to) }] };
}
const fastened = (s: { models?: Studio["models"] }) =>
  (s.models ?? []).flatMap((a) => a.poses.flatMap((p) => { const fix = (p as { fix?: { to: number } }).fix; return fix ? [fix.to] : []; }));
/** A number stays on a building piece only while something hangs on it or a stair needs it. This is the one place that decides it. */
export function untitled<S extends Rooms>(s: S): S {
  const used = new Set([...fastened(s), ...(s.stairs ?? []).flatMap((v) => [v.from, v.to])]);
  if (s.blocks.some((b) => b.id && !used.has(b.id))) s.blocks = s.blocks.map((b) => { if (!b.id || used.has(b.id)) return b; const { id: _, ...rest } = b; return rest; });
  return s;
}
/** Takes stairs out, and the numbers nobody needs any more. */
export function dropStairs(s: Studio, gone: (v: Stair, i: number) => boolean) {
  if (!s.stairs) return;
  s.stairs = s.stairs.filter((v, i) => !gone(v, i));
  if (!s.stairs.length) delete s.stairs;
  untitled(s);
}

const ways: Record<Face, Point> = { "+X": [1, 0], "-X": [-1, 0], "+Z": [0, 1], "-Z": [0, -1] };
export const metres = (mm: number) => Math.ceil(mm / 100) / 10 + " m";
export const underside = (b: Block) => Math.max(b.thickness, b.base ?? 0);
export const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d;
export const inner = (b: Block): Rect => ({ x: b.x + b.thickness, z: b.z + b.thickness, w: b.w - 2 * b.thickness, d: b.d - 2 * b.thickness });
export const stepsFor = (rise: number, steep = false) => Math.ceil(rise / (steep ? highest.steep : highest.stair));
export const stairWords = (s: Flight) => (s.steep ? "steep, through a hatch" : s.back ? "turning back" : s.turn ? "turning " + s.turn : "straight");

/** Whether a rectangle stands clear of the walls of a room, traced ones too. */
function within(b: Block, r: Rect) {
  if (!b.sketch) {
    const i = inner(b);
    return r.x >= i.x && r.z >= i.z && r.x + r.w <= i.x + i.w && r.z + r.d <= i.z + i.d;
  }
  const pts = knots(b), t = b.thickness / 2;
  if (![[r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d]].every(([x, z]) => contains(pts, x, z))) return false;
  // No wall runs through it: each edge of the outline, clipped to the rectangle and half a wall more.
  return !pts.some((a, i) => {
    const c = pts[(i + 1) % pts.length];
    let lo = 0, hi = 1;
    for (const [from, along, min, max] of [[a[0], c[0] - a[0], r.x - t, r.x + r.w + t], [a[1], c[1] - a[1], r.z - t, r.z + r.d + t]]) {
      if (!along) { if (from <= min || from >= max) return false; continue; }
      const p = (min - from) / along, q = (max - from) / along;
      lo = Math.max(lo, Math.min(p, q));
      hi = Math.min(hi, Math.max(p, q));
    }
    return lo < hi;
  });
}
/** How far a rectangle reaches past the walls of a room, along the way one walks and across it. */
function past(b: Block, r: Rect, up: Face) {
  const i = inner(b), over = (a: number, w: number, c: number, v: number) => Math.max(0, c - a) + Math.max(0, a + w - c - v);
  const x = over(r.x, r.w, i.x, i.w), z = over(r.z, r.d, i.z, i.d);
  return up.endsWith("X") ? { along: x, across: z } : { along: z, across: x };
}
function bounds(list: Rect[]): Rect {
  const x = Math.min(...list.map((r) => r.x)), z = Math.min(...list.map((r) => r.z));
  return { x, z, w: Math.max(...list.map((r) => r.x + r.w)) - x, d: Math.max(...list.map((r) => r.z + r.d)) - z };
}

/** Whether a stair can join these two rooms at all. */
export function roomsFor(lower: Block | undefined, upper: Block | undefined) {
  if (lower?.type !== "room" || upper?.type !== "room") throw Error("Stairs go from one room's floor to another's.");
  if (!samePlane(lower, upper)) throw Error("Turn both rooms to the same angle first.");
  if (upper.y <= lower.y) throw Error("Stairs need a room over the one they stand in.");
  if (upper.sketch) throw Error("Stairs can't arrive in a traced room yet. Use a plain rectangular room there.");
  if (lower.loft) throw Error("Remove this room's own upper floor first.");
  if (lower.roof) throw Error("Take the roof off the lower room first. The room above covers it.");
}

/** A stair worked out for its two rooms, or an error that says what is missing. Nothing here depends on other pieces. */
export function solve(stair: Flight, lower: Block, upper: Block): StairPlan {
  roomsFor(lower, upper);
  const { width: w, going: g } = stair, rise = upper.y - lower.y;
  if (rise > maxRise) throw Error("Stairs climb up to " + maxRise / 1000 + " m at a time.");
  const n = stepsFor(rise, stair.steep), top = (i: number) => Math.round(((i + 1) * rise) / n), riser = rise / n;
  const [du, dv] = ways[stair.up], side = stair.turn === "left" ? -1 : 1, k = stair.turn ? stair.first! : n - 1, rest = n - 2 - k;
  if (stair.turn && (k < 2 || rest < 2)) throw Error("Leave at least two steps on both sides of the landing.");
  // u runs the way one walks at the foot, v to the right of it.
  const rect = (u: number, v: number, length: number, across: number): Rect => {
    const a = stair.x + du * u - dv * v, b = stair.x + du * (u + length) - dv * (v + across), c = stair.z + dv * u + du * v, d = stair.z + dv * (u + length) + du * (v + across);
    return { x: Math.min(a, b), z: Math.min(c, d), w: Math.abs(b - a), d: Math.abs(d - c) };
  };
  // Mirrored for a turn to the left.
  const strip = (u: number, v: number, length: number, across: number) => rect(u, side > 0 ? v : -v - across, length, across);
  const half = w / 2, corner = k * g, wide = stair.back ? 2 * w + spine : w;
  const flat = stair.turn ? strip(corner, -half, w, wide) : undefined;
  const tread = (i: number): Rect => {
    if (i < k) return strip(i * g, -half, g, w);
    if (i === k) return flat!;
    const j = i - k - 1;
    return stair.back ? strip(corner - (j + 1) * g, half + spine, g, w) : strip(corner, half + j * g, w, g);
  };
  const second = (j: number, length: number, off: number, across: number) =>
    stair.back ? strip(corner - (j + length) * g, half + spine + off, length * g, across) : strip(corner + off, half + j * g, across, length * g);
  const turned: Face = !stair.turn ? stair.up : stair.back ? opposite(stair.up) : toward(side > 0 ? [-dv, du] : [dv, -du]);

  // The ceiling over somebody on the way up. The feet stand as high as the front of the foot, half a body on, and the edge of
  // the opening is still overhead for as long after it.
  const gap = upper.y - underside(upper) - lower.y - lower.h - (lower.lid ?? 0);
  if (gap > 50) throw Error("The room above floats " + metres(gap) + " over this one. Make the lower room higher, or lower the upper one.");
  const ceiling = Math.min(lower.lid ? lower.h : Infinity, rise - underside(upper));
  if (ceiling < headroom + 100) throw Error("Needs " + metres(headroom + 100 - ceiling) + " more height under the floor above.");
  const cut = Math.floor((((ceiling - headroom) / riser) - 1) * g) - 2 * body;
  const flights = Array.from({ length: n - 1 }, (_, i) => tread(i));
  const near = (r: Rect, b: Block, [x, z]: Point) => {
    if (b.sketch) return false;
    const i = inner(b);
    return (x ? (x < 0 ? r.x - i.x : i.x + i.w - r.x - r.w) : z < 0 ? r.z - i.z : i.z + i.d - r.z - r.d) < beside;
  };
  const right: Point = [-dv * side, du * side], left: Point = [dv * side, -du * side], ahead: Point = [du, dv], behind: Point = [-du, -dv];
  const railed = (r: Rect, way: Point) => !near(r, lower, way) && !near(r, upper, way);
  const line = strip(0, -half, corner, w), outer = railed(line, left) ? rail : 0, inside = railed(line, right) ? rail : 0;
  const last = stair.turn ? second(0, rest, 0, w) : line;
  const far = !!flat && railed(flat, ahead), front = !!stair.turn && !stair.back && railed(last, behind), out = !!stair.back && railed(last, right);
  const solids: Part[] = [], rails: Part[] = [];
  const box = (r: Rect, bottom: number, height: number): Part => ({ ...r, y: lower.y + bottom, h: height, accent: true });
  flights.forEach((r, i) => {
    const way = i > k ? turned : stair.up, step = (at: number) => (top(at) - (at ? top(at - 1) : 0)) / 1000;
    solids.push({ ...box(r, 0, top(i)), support: true,
      ...(i === k ? {} : { ramp: { axis: way.endsWith("X") ? "x" as const : "z" as const, positive: way.startsWith("+"),
        rise: (top(i + 1) - top(i)) / 1000, lead: i === 0 || i === k + 1 ? step(i) : undefined } }) });
  });
  // One piece of rail to two steps, where there is a drop. Under the floor above it ends there: the guard round the opening goes on.
  const fence = (r: Rect, at: number, until: number, bottom = top(at)) => {
    const h = Math.min(top(until) + 900, rise) - bottom;
    if (h > 0) rails.push(box(r, bottom, h));
  };
  for (let i = 0; i < k; i += 2) {
    const length = Math.min(2, k - i);
    if (top(i + length - 1) < 400) continue;
    if (outer) fence(strip(i * g, -half - rail, length * g, rail), i, i + length - 1);
    // Beside a flight that comes back stands the wall between the two.
    if (inside && !(stair.back && (i + length) * g > corner - rest * g)) fence(strip(i * g, half, length * g, rail), i, i + length - 1);
  }
  if (flat) {
    if (outer) fence(strip(corner, -half - rail, w, rail), k, k);
    if (far) fence(strip(corner + w, -half, rail, wide), k, k);
    if (out) fence(strip(corner, half + spine + w, w, rail), k, k);
    for (let j = 0; j < rest; j += 2) {
      const length = Math.min(2, rest - j), i = k + 1 + j;
      if (stair.back) {
        fence(second(j, length, -spine, spine), i, i + length - 1, 0);
        if (out) fence(second(j, length, w, rail), i, i + length - 1);
      } else {
        if (front) fence(second(j, length, -rail, rail), i, i + length - 1);
        if (far) fence(second(j, length, w, rail), i, i + length - 1);
      }
    }
  }
  const holes: Rect[] = [];
  const open = Math.min(cut, corner);
  if (open < corner) holes.push(strip(open, -half - outer, corner - open, w + outer + (stair.back ? 0 : inside)));
  if (stair.back) {
    const tail = corner - rest * g;
    holes.push(strip(corner, -half - outer, w + (far ? rail : 0), wide + outer + (out ? rail : 0)));
    // The wall between the flights goes up with the second.
    holes.push(strip(tail, half, corner - tail, spine + w + (out ? rail : 0)));
    if (tail > open && inside) holes.push(strip(open, half, tail - open, inside));
  } else if (stair.turn) {
    holes.push(strip(corner - (front ? rail : 0), half, w + (front ? rail : 0) + (far ? rail : 0), rest * g));
    holes.push(strip(corner, -half - outer, w + (far ? rail : 0), w + outer));
  }
  const length = stair.back ? corner - rest * g : corner;
  const foot = strip(-apron, -half, apron, w);
  const head = !stair.turn ? strip(length, -half, apron, w) : stair.back ? strip(length - apron, half + spine, apron, w) : strip(corner, half + rest * g, w, apron);
  // A guard round the opening on the floor above, but not where one arrives and not at a wall.
  const guards: Part[] = [];
  for (const r of holes) for (const way of [ahead, behind, right, left]) {
    if (near(r, upper, way)) continue;
    for (const g of beyond(r, way, guard, [...holes, head])) guards.push({ ...box(g, rise, 950), upper: true });
  }
  const footprint = [...flights, ...rails.map(({ x, z, w, d }) => ({ x, z, w, d }))];

  const below = [...footprint, foot], above = [...holes, head];
  for (const [b, list] of [[lower, below], [upper, above]] as const) {
    if (list.every((r) => within(b, r))) continue;
    if (b.sketch) throw Error("Keep the stairs clear of the walls.");
    const over = past(b, bounds(list), stair.up);
    // The whole flight could also stand elsewhere in the room: say how much is missing, not how far it was off.
    const size = bounds(list), i = inner(b), x = stair.up.endsWith("X");
    const missing = { along: Math.max(0, (x ? size.w - i.w : size.d - i.d)), across: Math.max(0, (x ? size.d - i.d : size.w - i.w)) };
    const which = b === upper ? " in the room above" : "";
    if (missing.along) throw Error("Needs " + metres(missing.along) + " more length" + which + ".");
    if (missing.across) throw Error("Needs " + metres(missing.across) + " more width" + which + ".");
    throw Error("Needs " + metres(Math.max(over.along, over.across)) + (over.along >= over.across ? " more length" : " more width") + " from the wall" + which + ".");
  }
  return { rise, riser, risers: n, run: (n - 1 - (stair.turn ? 1 : 0)) * g, parts: [...solids, ...rails, ...guards], footprint, holes, foot, head };
}
const opposite = (f: Face): Face => ((f[0] === "+" ? "-" : "+") + f[1]) as Face;
const toward = ([x, z]: Point): Face => (x > 0 ? "+X" : x < 0 ? "-X" : z > 0 ? "+Z" : "-Z");

/** The strip along one side of a rectangle, where none of the others touches it. */
function beyond(r: Rect, [x, z]: Point, depth: number, others: Rect[]): Rect[] {
  const strip: Rect = x ? { x: x > 0 ? r.x + r.w : r.x - depth, z: r.z, w: depth, d: r.d } : { x: r.x, z: z > 0 ? r.z + r.d : r.z - depth, w: r.w, d: depth };
  // Only what covers the strip from the very edge: a rail's width further on there is a drop again.
  const thin: Rect = x ? { ...strip, x: x > 0 ? r.x + r.w : r.x - 1, w: 1 } : { ...strip, z: z > 0 ? r.z + r.d : r.z - 1, d: 1 };
  return subtract(thin, others.filter((o) => o !== r)).filter((p) => (x ? p.d : p.w) >= guard).map((p) => (x ? { ...p, x: strip.x, w: depth } : { ...p, z: strip.z, d: depth }));
}
/** What is left of a rectangle round some holes, in rectangles that don't overlap. */
export function subtract(r: Rect, holes: readonly Rect[]): Rect[] {
  let list = [r];
  for (const h of holes) list = list.flatMap((p) => {
    if (!overlap(p, h)) return [p];
    const x0 = Math.max(p.x, h.x), x1 = Math.min(p.x + p.w, h.x + h.w), z0 = Math.max(p.z, h.z), z1 = Math.min(p.z + p.d, h.z + h.d);
    return [
      { x: p.x, z: p.z, w: p.w, d: z0 - p.z }, { x: p.x, z: z1, w: p.w, d: p.z + p.d - z1 },
      { x: p.x, z: z0, w: x0 - p.x, d: z1 - z0 }, { x: x1, z: z0, w: p.x + p.w - x1, d: z1 - z0 },
    ].filter((q) => q.w > 0 && q.d > 0);
  });
  return list;
}

/** What only a storey of a building has: checked before a room is accepted. */
export function readStorey(b: Block) {
  if (b.closed === undefined && b.dug === undefined && b.lid === undefined) return;
  if (b.type !== "room" || b.sketch) throw Error("Choose a rectangular room for another storey.");
  if ((b.closed !== undefined && b.closed !== true) || (b.dug !== undefined && b.dug !== true)) throw Error("Unknown room option.");
  if (b.closed && (b.steps || b.loft)) throw Error("A room without an entrance has no steps and no upper floor of its own.");
  if (b.lid !== undefined && (b.roof || b.loft)) throw Error("Take the roof off first. This room has a flat ceiling.");
}

const known = ["from", "to", "x", "z", "up", "width", "going", "first", "turn", "back", "steep"];
/** The stairs of a saved world, checked one by one. Whether they fit their rooms is asked by `stairPlans`. */
export function readStairs(input: unknown): Stair[] | undefined {
  if (input === undefined) return;
  if (!Array.isArray(input)) throw Error("Invalid stairs.");
  const whole = (v: unknown, min: number, max: number) => { if (!Number.isSafeInteger(v) || (v as number) < min || (v as number) > max) throw Error("Invalid stairs."); return (v as number) || 0; };
  const list = (input as Stair[]).map((s): Stair => {
    if (!s || typeof s !== "object" || Object.keys(s).some((k) => !known.includes(k)) || !Object.hasOwn(ways, s.up)) throw Error("Invalid stairs.");
    if ((s.steep !== undefined && s.steep !== true) || (s.back !== undefined && (s.back !== true || !s.turn)) || (s.turn !== undefined && s.turn !== "left" && s.turn !== "right") ||
      (s.turn === undefined) !== (s.first === undefined) || (s.steep && s.turn)) throw Error("Invalid stairs.");
    return {
      from: whole(s.from, 1, maxId), to: whole(s.to, 1, maxId),
      x: whole(s.x, -1300000, 1300000), z: whole(s.z, -1300000, 1300000), up: s.up,
      // Even, so that both halves are whole.
      width: whole(s.width / 2, s.steep ? 350 : 450, 1500) * 2,
      going: s.steep ? whole(s.going, steepGoing, steepGoing) : whole(s.going, goings.min, goings.max),
      ...(s.turn ? { first: whole(s.first, 2, 40), turn: s.turn } : {}), ...(s.back ? { back: true as const } : {}), ...(s.steep ? { steep: true as const } : {}),
    };
  });
  return list.length ? list : undefined;
}

/** All stairs worked out, or an error in words: a stair that no longer fits its rooms, or two in one place. */
export function stairPlans(blocks: readonly Block[], stairs: readonly Stair[] = []): StairPlan[] {
  const at = ends(blocks, stairs), plans = stairs.map((s, i) => solve(s, blocks[at[i][0]], blocks[at[i][1]]));
  // Each floor: what is taken there, and what must stay free in front of it.
  const taken = new Map<number, { at: number; solid: Rect[]; free: Rect[] }[]>();
  const take = (room: number, at: number, solid: Rect[], free: Rect[]) => { const list = taken.get(room) ?? []; list.push({ at, solid, free }); taken.set(room, list); };
  plans.forEach((p, i) => { take(at[i][0], i, p.footprint, [p.foot]); take(at[i][1], i, p.holes, [p.head]); });
  for (const [room, list] of taken) {
    const b = blocks[room];
    if (b.loft) { const [foot, flight] = stairClearance(b); list.push({ at: -1, solid: [flight], free: [foot] }); }
    for (const a of list) for (const c of list) if (a.at !== c.at && a.solid.some((r) => c.solid.some((q) => overlap(r, q)) || c.free.some((q) => overlap(r, q))))
      throw Error("Two stairs would stand in each other's way.");
  }
  return plans;
}
/** What the stairs cut out of each room: of its floor, or of the ceiling of its own. */
export function stairHoles(blocks: readonly Block[], stairs?: readonly Stair[], plans = stairPlans(blocks, stairs)): (Hole[] | undefined)[] {
  const holes: (Hole[] | undefined)[] = [];
  if (!stairs?.length) return holes;
  const at = ends(blocks, stairs);
  plans.forEach((p, i) => {
    const [from, to] = at[i], foot = blocks[from].y;
    (holes[to] ??= []).push(...p.holes.map((r) => ({ ...r, foot, rise: p.rise })));
    if (blocks[from].lid) (holes[from] ??= []).push(...p.holes.map((r) => ({ ...r, ceiling: true as const, foot, rise: p.rise })));
  });
  return holes;
}

/** A room's parts with the stairs' openings cut out of its floor and its own ceiling. */
export function pierced(parts: Part[], b: Block, holes?: readonly Hole[]): Part[] {
  if (!holes?.length) return parts;
  return parts.flatMap((p) => {
    const floor = p.support && p.y + p.h === b.y, lid = !!b.lid && p.y === b.y + b.h;
    return floor || lid ? subtract(p, holes.filter((h) => !!h.ceiling === lid)).map((r) => ({ ...p, ...r })) : [p];
  });
}

/** The space somebody needs on the way: in front of the foot, over the steps, and where one arrives. */
export function stairSpaces(p: StairPlan, lower: Block): Part[] {
  const over = headroom + 100;
  return [
    { ...p.foot, y: lower.y, h: over },
    { ...p.head, y: lower.y + p.rise, h: over },
    ...p.parts.filter((q) => q.support).map((q) => ({ x: q.x, z: q.z, w: q.w, d: q.d, y: q.y, h: q.h + over })),
  ];
}

/** What stands on top of a room's stairs, or `under` it: it goes up and down with the ceiling, or the floor. */
export function storeysOver(s: Pick<Studio, "blocks" | "stairs" | "joints">, index: number, under = false) {
  const near = under ? 1 : 0, far = under ? 0 : 1, pairs = ends(s.blocks, s.stairs);
  const ids = new Set(pairs.filter((v) => v[near] === index).map((v) => v[far]));
  for (const i of ids) {
    for (const v of pairs) { if (v[near] === i) ids.add(v[far]); if (v[far] === i && v[near] !== index) ids.add(v[near]); }
    for (const [a, b] of s.joints ?? []) { if (a === i && b !== index) ids.add(b); if (b === i && a !== index) ids.add(a); }
  }
  ids.delete(index);
  return ids;
}

export type Place = { x: number; z: number };
export type Fit = { stair?: Flight; why?: string; offer?: Flight };
/**
 * A stair from a place on the lower floor to a place on the upper one: straight where the two lie in one line, with a landing where
 * they don't. Where that doesn't fit it says why, and offers the turn that does. `ok` may refuse one for what else stands there.
 */
export function fit(blocks: readonly Block[], from: number, to: number, a: Place, b: Place, width = 1000, ok: (s: Flight) => void = () => {}): Fit {
  const lower = blocks[from], upper = blocks[to];
  const fails = (s: Flight) => { try { solve(s, lower, upper); ok(s); return ""; } catch (e) { return (e as Error).message; } };
  try { roomsFor(lower, upper); } catch (e) { return { why: (e as Error).message }; }
  const rise = upper.y - lower.y, n = stepsFor(rise), dx = b.x - a.x, dz = b.z - a.z, across = Math.abs(dx) >= Math.abs(dz);
  const up = toward(across ? [dx || 1, 0] : [0, dz]), [ux, uz] = ways[up], long = Math.abs(across ? dx : dz);
  const right = -uz * dx + ux * dz, wide = Math.abs(right), turn = right < 0 ? "left" as const : "right" as const;
  const going = (length: number, steps: number) => Math.max(goings.min, Math.min(goings.max, Math.floor(length / steps)));
  const at = { up, width };
  let wanted: Flight, short: number;
  if (wide <= width / 2) {
    const g = going(long, n - 1), spare = Math.max(0, long - (n - 1) * g);
    // It arrives where one pointed. What is left of the way is floor before the first step.
    wanted = { ...at, x: Math.round(a.x + ux * spare), z: Math.round(a.z + uz * spare), going: g };
    short = (n - 1) * goings.min - long;
  } else {
    const way = long + wide - width, g = going(way, n - 2);
    const rest = Math.max(2, Math.min(n - 4, Math.round((wide - width / 2) / g))), first = n - 2 - rest;
    const spareU = long - width / 2 - first * g, spareV = wide - width / 2 - rest * g;
    wanted = { ...at, x: Math.round(a.x + ux * Math.max(0, spareU) + (turn === "right" ? -uz : uz) * Math.max(0, spareV)),
      z: Math.round(a.z + uz * Math.max(0, spareU) + (turn === "right" ? ux : -ux) * Math.max(0, spareV)), going: g, first, turn };
    short = (n - 2) * goings.min - way;
  }
  const why = short > 0 ? "Needs " + metres(short) + " more length." : fails(wanted);
  if (!why) return { stair: wanted };
  // The same foot, with a turn: back beside itself first, for that is the shortest, then to a side, then a steep one.
  const offers: Flight[] = [], sides = turn === "right" ? (["right", "left"] as const) : (["left", "right"] as const), first = Math.ceil((n - 2) / 2);
  for (const back of [true, false]) for (const t of sides) for (const w of new Set([width, 900])) for (const up of [at.up, opposite(at.up)])
    offers.push({ ...at, up, width: w, x: Math.round(a.x), z: Math.round(a.z), going: goings.min, first, turn: t, ...(back ? { back: true as const } : {}) });
  for (const up of [at.up, opposite(at.up)]) offers.push({ up, width: 800, x: Math.round(a.x), z: Math.round(a.z), going: steepGoing, steep: true });
  const offer = offers.find((s) => !fails(s));
  return { why, offer };
}

/** The first good place for a stair between two rooms: along a wall, straight before turning. */
export function placeStair(blocks: readonly Block[], from: number, to: number, ok: (s: Flight) => void, width = 1000): Flight {
  const lower = blocks[from], upper = blocks[to];
  roomsFor(lower, upper);
  const a = inner(lower), b = inner(upper), n = stepsFor(upper.y - lower.y);
  const x0 = Math.max(a.x, b.x), z0 = Math.max(a.z, b.z), x1 = Math.min(a.x + a.w, b.x + b.w), z1 = Math.min(a.z + a.d, b.z + b.d);
  const first = Math.ceil((n - 2) / 2), rest = n - 2 - first;
  let why = "";
  const shapes: { s: Partial<Flight>; before: number; after: number; left: number; right: number }[] = [
    { s: { going: 270 }, before: apron, after: 270 * (n - 1) + apron, left: width / 2, right: width / 2 },
    { s: { going: goings.min }, before: apron, after: goings.min * (n - 1) + apron, left: width / 2, right: width / 2 },
  ];
  for (const turn of ["left", "right"] as const) {
    const back = { s: { going: goings.min, first, turn, back: true as const }, before: Math.max(apron, apron - (first - rest) * goings.min), after: goings.min * first + width };
    const more = width / 2 + spine + width;
    shapes.push({ ...back, left: turn === "left" ? more : width / 2, right: turn === "right" ? more : width / 2 });
  }
  for (const turn of ["left", "right"] as const) {
    const more = width / 2 + rest * goings.min + apron;
    shapes.push({ s: { going: goings.min, first, turn }, before: apron, after: goings.min * first + width, left: turn === "left" ? more : width / 2, right: turn === "right" ? more : width / 2 });
  }
  shapes.push({ s: { going: steepGoing, steep: true, width: 800 }, before: apron, after: steepGoing * (stepsFor(upper.y - lower.y, true) - 1) + apron, left: 400, right: 400 });
  for (const { s, before, after, left, right } of shapes) for (const up of ["-Z", "+Z", "-X", "+X"] as const) {
    const [ux, uz] = ways[up], alongX = up.endsWith("X");
    const lo = alongX ? x0 : z0, hi = alongX ? x1 : z1, sign = ux + uz;
    // Right of the way one walks lies +Z for +X and -Z for -X, -X for +Z and +X for -Z.
    const plus = alongX ? ux > 0 : uz < 0, wLo = alongX ? z0 : x0, wHi = alongX ? z1 : x1;
    const low = wLo + (plus ? left : right), high = wHi - (plus ? right : left);
    const start = sign > 0 ? lo + before : hi - before, end = sign > 0 ? hi - after : lo + after;
    for (const v of [low, high]) for (const u of [start, end, Math.round((start + end) / 2)]) {
      const stair: Flight = { up, width, going: goings.min, x: Math.round(alongX ? u : v), z: Math.round(alongX ? v : u), ...s };
      try { solve(stair, lower, upper); ok(stair); return stair; } catch (e) { if (!why) why = (e as Error).message; }
    }
  }
  throw Error("No place for stairs here. " + why);
}
