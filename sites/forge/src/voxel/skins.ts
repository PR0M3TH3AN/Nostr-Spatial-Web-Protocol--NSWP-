import { slots, textures, type Slot } from "../environment.js";
import { radians, toPlan } from "./frame.js";
import { hosts, type Host } from "./openings.js";
import { distance, knots, sides, winding, worldPoint, type Point } from "./sketch.js";
import type { Block, Studio } from "./studio.js";

// A material on one face of a room (world format 22). Everything here is numbers: no three, no page.
//
// A point on a face is measured in millimetres: `u` to the right as somebody facing it sees it, `v` up from the floor. On a
// floor `v` runs away from somebody who faces -Z, on a ceiling away from somebody who faces +Z. So a pattern is never
// mirrored, and going round a room the right end of one wall always meets the left end of the next.

/** The faces of a room beside its walls. */
export type Flat = "floor" | "ceiling";
export type Side = "in" | "out";
export const patternsOnWalls = ["boards", "stone", "panels"] as const;
/** Every material of the world but the two of the water. */
export type WallSlot = Exclude<Slot, "water" | "deep">;
export const wallSlots = slots.filter((s) => s !== "water" && s !== "deep") as WallSlot[];

/** Where a pattern lies: its own origin on the face in mm, then turned to the left in degrees, then made larger in percent. */
export type Placing = { x?: number; y?: number; turn?: number; scale?: number };
/** The patterns a piece can have for itself: all of the material page's but a pasted picture, which stays with the shared material. */
export type Pattern = Exclude<(typeof textures)[number], "image">;
export const patterns = textures.filter((t) => t !== "image") as Pattern[];
/** As it is said on the screen. */
export const named = (p?: Pattern) => (p ? p[0]!.toUpperCase() + p.slice(1) : "");
/**
 * A pattern of its own (world format 47), for a whole piece or for one face of a room. Its color is the piece's or the face's `tint`,
 * as it always was, so nothing is said twice. How a pattern lies along a path, and an edge, can join it as fields of their own.
 */
export type Own = { pattern: Pattern; /** The color between the bricks, or what the pattern shows through. Without it a darker shade of the color. */ joint?: number };
/**
 * On a whole piece. The pattern lies in the piece's own plan, measured from the middle of the world: `u` to the right as somebody
 * facing it sees it, `v` up, on top away from somebody who faces -Z. So it runs on over the pieces of one path and from a wall into the
 * next one in line. A free wall that was traced is followed along its bends.
 */
export type Look = Placing & Own;
export type Skin = Placing & Partial<Own> & {
  on: Host | Flat;
  /** Walls only: which of the two faces. */
  side?: Side;
  finish: WallSlot;
  cladding?: (typeof patternsOnWalls)[number];
  /** A color of its own, as on a room. Without it the material's. */
  tint?: number;
};
export const placingLimits = { x: [-1_000_000, 1_000_000], y: [-1_000_000, 1_000_000], turn: [0, 359], scale: [10, 1000] } as const;
/** A pattern that a face took over from its whole room lies as far off as the room does from the middle of the world. */
const farOff = { x: [-5_000_000, 5_000_000], y: [-5_000_000, 5_000_000] } as const;
export const isFlat = (on: unknown): on is Flat => on === "floor" || on === "ceiling";

const known = ["on", "side", "finish", "cladding", "tint", "pattern", "joint", "x", "y", "turn", "scale"];
const whole = (n: unknown, min: number, max: number) => {
  if (!Number.isSafeInteger(n) || (n as number) < min || (n as number) > max) throw Error("Wall material outside the editor limits.");
  return (n as number) || 0;
};
/** The placing with nothing in it that equals the default. `far`: on a face with a pattern of its own, which can come from its room. */
export function placing(p: Placing, far = false): Placing {
  const reach = far ? farOff : placingLimits, x = whole(p.x ?? 0, reach.x[0], reach.x[1]), y = whole(p.y ?? 0, reach.y[0], reach.y[1]);
  const turn = whole(p.turn ?? 0, ...placingLimits.turn), scale = whole(p.scale ?? 100, ...placingLimits.scale);
  return { ...(x ? { x } : {}), ...(y ? { y } : {}), ...(turn ? { turn } : {}), ...(scale !== 100 ? { scale } : {}) };
}

function own(k: Partial<Own> & Placing, cladding?: string): Partial<Own> {
  if (k.pattern === undefined) {
    if (k.joint !== undefined) throw Error("A joint color needs a pattern.");
    return {};
  }
  if (!patterns.includes(k.pattern)) throw Error("Unknown pattern.");
  if (cladding !== undefined) throw Error("Choose a cladding or a pattern, not both.");
  // Older materials take these for "not given". Here only what is left out is.
  if (k.x === null || k.y === null || k.turn === null || k.scale === null) throw Error("Invalid place of a pattern.");
  return { pattern: k.pattern, ...(k.joint !== undefined ? { joint: whole(k.joint, 0, 0xffffff) } : {}) };
}
/** Checks the pattern of a whole piece. */
export function readLook(b: Block): Look | undefined {
  const k = b.look;
  if (k === undefined) return;
  if (!k || typeof k !== "object" || Array.isArray(k) || k.pattern === undefined || Object.keys(k).some((key) => !["pattern", "joint", "x", "y", "turn", "scale"].includes(key))) throw Error("Invalid pattern of a piece.");
  return { ...own(k, b.cladding), ...placing(k) } as Look;
}

/** Checks a material without the face it is for. */
export function readCoat(k: Omit<Skin, "on" | "side">): Omit<Skin, "on" | "side"> {
  if (Object.keys(k).some((key) => key === "on" || key === "side" || !known.includes(key))) throw Error("Invalid wall material.");
  if (!wallSlots.includes(k.finish)) throw Error("Unknown material.");
  if (k.cladding !== undefined && !patternsOnWalls.includes(k.cladding)) throw Error("Unknown cladding.");
  return {
    finish: k.finish, ...(k.cladding ? { cladding: k.cladding } : {}),
    ...(k.tint !== undefined ? { tint: whole(k.tint, 0, 0xffffff) } : {}), ...own(k, k.cladding), ...placing(k, !!k.pattern),
  };
}
/** Checks the list and puts it in one order: the walls as they stand around the room, outside before inside, floor, ceiling. */
export function readSkins(b: Block): Skin[] | undefined {
  const list = b.skins;
  if (list === undefined) return;
  if (b.type !== "room" || !Array.isArray(list) || !list.length) throw Error("Only a room can have materials on single walls.");
  const all = hosts(b), seen = new Set<number>(), out: Skin[] = [];
  for (const k of list) {
    if (!k || typeof k !== "object" || Array.isArray(k) || Object.keys(k).some((key) => !known.includes(key))) throw Error("Invalid wall material.");
    const wall = all.indexOf(k.on as Host);
    if (isFlat(k.on) ? k.side !== undefined : wall < 0 || (k.side !== "in" && k.side !== "out")) throw Error("Unknown wall.");
    if (!isFlat(k.on) && b.gone?.includes(k.on)) throw Error("A wall that is gone has no material.");
    const at = k.on === "floor" ? 2 * all.length : k.on === "ceiling" ? 2 * all.length + 1 : 2 * wall + Number(k.side === "in");
    if (seen.has(at)) throw Error("One material per face.");
    seen.add(at);
    const { on, side, ...rest } = k;
    out[at] = { on, ...(side ? { side } : {}), ...readCoat(rest) };
  }
  return out.filter(Boolean);
}

/** Every material of its own in a piece: on its walls, and on the shapes in them. */
export const ownSkins = (b: Block) => [...(b.skins ?? []), ...(b.cuts?.flatMap((c) => c.skins ?? []) ?? []), ...(b.shape?.skins ?? [])];
export const hasOwnSkins = (b: Block) => !!b.look || !!b.skins || !!b.cuts?.some((c) => c.skins) || !!b.shape?.skins;
export const skinOf = (b: Block, on: Host | Flat, side?: Side) => b.skins?.find((k) => k.on === on && k.side === (isFlat(on) ? undefined : side));

type Vec3 = [number, number, number];
/**
 * How a face lies in the room's own plan, before the building is turned. `out` is the way out of the room through a wall.
 * The origin is a corner that stays put when the opposite wall is pulled: the smaller X and Z of a rectangle, the first
 * point of a traced wall. What moves it (`settle`) takes the offset along.
 */
export type Basis = { origin: Vec3; right: Point; up: Vec3; out: Point };
const outwards = { "+X": [1, 0], "-X": [-1, 0], "+Z": [0, 1], "-Z": [0, -1] } as Record<string, Point>;
function outward(b: Block, on: Host): Point {
  if (typeof on !== "number") return outwards[on]!;
  const pts = knots(b), a = pts[on]!, c = pts[(on + 1) % pts.length]!, length = distance(a, c) || 1, sign = winding(pts);
  return [(sign * (c[1] - a[1])) / length, (sign * (a[0] - c[0])) / length];
}
export function basis(b: Block, on: Host | Flat, side: Side = "out"): Basis {
  const [x, z] = b.sketch ? knots(b)[typeof on === "number" ? on : 0]! : [b.x, b.z];
  if (on === "floor") return { origin: [x, b.y, z], right: [1, 0], up: [0, 0, -1], out: [0, 0] };
  if (on === "ceiling") return { origin: [x, b.y + b.h, z], right: [1, 0], up: [0, 0, 1], out: [0, 0] };
  const out = outward(b, on), s = side === "out" ? 1 : -1;
  return { origin: [x, b.y, z], right: [s * out[1] || 0, -s * out[0] || 0], up: [0, 1, 0], out };
}
/** The same in the world, where the building may be turned. */
export function worldBasis(b: Block, on: Host | Flat, side?: Side): Basis {
  const k = basis(b, on, side), [x, z] = worldPoint(b, [k.origin[0], k.origin[2]]);
  const a = radians(b.frame), c = Math.cos(a), s = Math.sin(a), turn = ([p, q]: Point): Point => [c * p - s * q, s * p + c * q];
  const up = turn([k.up[0], k.up[2]]);
  return { origin: [x, k.origin[1], z], right: turn(k.right), up: [up[0], k.up[1], up[1]], out: turn(k.out) };
}
/** How a whole piece's pattern lies on a face that looks this way (`Look`), in the piece's plan. */
export const pieceBasis = ([x, y, z]: Vec3): Basis =>
  y ? { origin: [0, 0, 0], right: [1, 0], up: [0, 0, -Math.sign(y)], out: [0, 0] } : { origin: [0, 0, 0], right: [z || 0, -x || 0], up: [0, 1, 0], out: [x, z] };
/** Millimetres to the right and up on the face. */
export function onFace(k: Basis, [x, y, z]: Vec3): Point {
  const dx = x - k.origin[0], dy = y - k.origin[1], dz = z - k.origin[2];
  return [dx * k.right[0] + dz * k.right[1], dx * k.up[0] + dy * k.up[1] + dz * k.up[2]];
}
/** The place in the pattern, in metres of the material at full size, that shows at this point of the face. */
export function patternAt(p: Placing, [u, v]: Point): Point {
  const a = ((p.turn ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), k = 10 * (p.scale ?? 100);
  const x = u - (p.x ?? 0), y = v - (p.y ?? 0);
  return [(c * x + s * y) / k, (c * y - s * x) / k];
}

/** The two ends of a wall's face on the plan of the world, left and right as one sees it from that side. */
export function ends(b: Block, on: Host, side: Side): [Point, Point] {
  let a: Point, c: Point;
  if (typeof on === "number") {
    const pts = knots(b), n = pts.length, outer = Number(winding(pts) > 0) as 0 | 1, half = b.thickness / 2;
    const joints = sides(pts, b.thickness, true), pick = side === "out" ? outer : ((1 - outer) as 0 | 1), out = outward(b, on);
    const square = (p: Point): Point => [p[0] + out[0] * (side === "out" ? half : -half), p[1] + out[1] * (side === "out" ? half : -half)];
    const j = (on + 1) % n;
    // As the walls are drawn: mitred, and square beside one that is gone.
    a = b.gone?.includes((on + n - 1) % n) ? square(pts[on]!) : joints[on]![pick];
    c = b.gone?.includes(j) ? square(pts[j]!) : joints[j]![pick];
  } else {
    const t = side === "in" ? b.thickness : 0, gone = (w: Host) => !!b.gone?.includes(w);
    const X = [b.x + (gone("-X") ? 0 : t), b.x + b.w - (gone("+X") ? 0 : t)] as const, Z = [b.z + (gone("-Z") ? 0 : t), b.z + b.d - (gone("+Z") ? 0 : t)] as const;
    const far = Number(on[0] === "+");
    [a, c] = on.endsWith("X") ? [[X[far]!, Z[0]], [X[far]!, Z[1]]] : [[X[0], Z[far]!], [X[1], Z[far]!]];
  }
  const { right } = basis(b, on, side), ahead = (c[0] - a[0]) * right[0] + (c[1] - a[1]) * right[1] >= 0;
  return ahead ? [worldPoint(b, a), worldPoint(b, c)] : [worldPoint(b, c), worldPoint(b, a)];
}

const round = (n: number) => Math.round(n) || 0;
/**
 * The placing for one face so that the pattern of another goes on across the edge they share. `there` and `here` are one
 * point of that edge, on the other face and on this one. `angle` is how far the other face's right is turned to the left
 * on this one: nothing between walls, the building's angle between two floors.
 */
export function lineUp(from: Placing & Partial<Own>, there: Point, here: Point, angle = 0): Placing {
  const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const x = (from.x ?? 0) - there[0], y = (from.y ?? 0) - there[1];
  return placing({ x: round(here[0] + c * x - s * y), y: round(here[1] + s * x + c * y), turn: (((round((from.turn ?? 0) + angle)) % 360) + 360) % 360, scale: from.scale }, !!from.pattern);
}

export type Beside = { index: number; skin: Skin; placing: Placing };
/** How far two faces in one line may be apart, in mm: two rooms side by side leave both their walls between the inner faces. */
const reach = 1000, touch = 20;
/**
 * The faces beside this one that have a material of their own, each with the placing that carries its pattern on: the
 * one at the left end first, then the right one, a corner of the same room before another room.
 */
export function beside(s: Studio, index: number, on: Host | Flat, side: Side = "out"): Beside[] {
  const b = s.blocks[index]!, mine = worldBasis(b, on, side), found: (Beside & { rank: number })[] = [];
  const flat = isFlat(on), edge = isFlat(on) ? undefined : ends(b, on, side);
  s.blocks.forEach((o, i) => o.skins?.forEach((skin) => {
    if ((i === index && skin.on === on) || isFlat(skin.on) !== flat) return;
    if (isFlat(skin.on)) {
      if (skin.on !== on || i === index) return;
      const its = worldBasis(o, skin.on), gap = apart(b, o);
      if (Math.abs(its.origin[1] - mine.origin[1]) > touch || gap > reach) return;
      const angle = (Math.atan2(its.right[0] * mine.up[0] + its.right[1] * mine.up[2], its.right[0] * mine.right[0] + its.right[1] * mine.right[1]) * 180) / Math.PI;
      found.push({ index: i, skin, rank: gap, placing: lineUp(skin, [0, 0], onFace(mine, its.origin), angle) });
      return;
    }
    if (skin.side !== side || o.y >= b.y + b.h || b.y >= o.y + o.h) return;
    const theirs = ends(o, skin.on, side), its = worldBasis(o, skin.on, side);
    const straight = its.right[0] * mine.right[0] + its.right[1] * mine.right[1] > 0.99999;
    for (const left of [true, false]) {
      const p = edge![left ? 0 : 1], q = theirs[left ? 1 : 0], dx = q[0] - p[0], dz = q[1] - p[1];
      const along = (dx * mine.right[0] + dz * mine.right[1]) * (left ? -1 : 1), off = Math.abs(dx * mine.right[1] - dz * mine.right[0]);
      if (Math.hypot(dx, dz) > touch && !(straight && off <= touch && along > -touch && along <= reach)) continue;
      found.push({ index: i, skin, rank: Math.hypot(dx, dz) + (left ? 0 : 1e6) + (i === index ? 0 : 1e4),
        placing: lineUp(skin, onFace(its, [q[0], 0, q[1]]), onFace(mine, [q[0], 0, q[1]])) });
    }
  }));
  return found.sort((x, y) => x.rank - y.rank).map(({ rank: _, ...rest }) => rest);
}
/** The free space between two rooms' plans in mm, by the boxes around them. */
function apart(a: Block, b: Block) {
  const box = (p: Block) => {
    const pts = (p.sketch ? knots(p) : ([[p.x, p.z], [p.x + p.w, p.z], [p.x + p.w, p.z + p.d], [p.x, p.z + p.d]] as Point[])).map((q) => worldPoint(p, q));
    const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
  };
  const p = box(a), q = box(b);
  return Math.max(0, p[0] - q[1], q[0] - p[1], p[2] - q[3], q[2] - p[3]);
}

const same = (on: Host | Flat): readonly (Host | Flat)[] => [on];
/**
 * The materials of a room whose outline was changed. Each pattern stays where it is in the world while its wall gets longer,
 * shorter or a new name. Not for a room that is moved or turned: there the pattern goes along by itself.
 */
export function settle(before: Block, after: Block, now: (on: Host | Flat) => readonly (Host | Flat)[] = same): Block {
  if (!before.skins) return after;
  const skins = before.skins.flatMap((k) => now(k.on).map((on): Skin => {
    const a = basis(before, k.on, k.side), c = basis(after, on, k.side), [u, v] = onFace(a, c.origin);
    const { x: _x, y: _y, turn: _t, scale: _s, ...rest } = k;
    return { ...rest, on, ...placing({ ...k, x: round((k.x ?? 0) - u), y: round((k.y ?? 0) - v) }, !!k.pattern) };
  }));
  return { ...after, skins };
}
/** Gives a wall the material of the one next to it, and carries the pattern round their corner. */
export function goOn(b: Block, from: Host, to: Host): Block {
  const added = (b.skins ?? []).filter((k) => k.on === from).flatMap((k): Skin[] => {
    const p = ends(b, from, k.side!), q = ends(b, to, k.side!);
    const rightwards = distance(p[1], q[0]) <= distance(p[0], q[1]), at = rightwards ? p[1] : p[0], here = rightwards ? q[0] : q[1];
    const { x: _x, y: _y, turn: _t, scale: _s, ...rest } = k;
    return [{ ...rest, on: to, ...lineUp(k, onFace(worldBasis(b, from, k.side), [at[0], b.y, at[1]]), onFace(worldBasis(b, to, k.side), [here[0], b.y, here[1]])) }];
  });
  return added.length ? { ...b, skins: [...(b.skins ?? []).filter((k) => k.on !== to), ...added] } : b;
}

/** What a face shows now, written out as a material of its own that doesn't follow the room any more. */
export function ownSkin(b: Block, on: Host | Flat, side?: Side): Skin {
  const now = skinOf(b, on, side);
  if (now) return now;
  const ceiling = on === "ceiling", kit = b.profile && ({ timber: "boards", civic: "stone" } as Record<string, Skin["cladding"]>)[b.profile];
  const look = ceiling ? undefined : b.look;
  if (look) {
    // The same place in the pattern, measured from the corner of the room.
    const at = basis(b, on, side), [u, v] = onFace(pieceBasis(on === "floor" ? [0, 1, 0] : side === "in" ? [-at.out[0], 0, -at.out[1]] : [at.out[0], 0, at.out[1]]), at.origin);
    return {
      on, ...(isFlat(on) ? {} : { side: side ?? "out" }), finish: b.finish, ...(b.tint !== undefined ? { tint: b.tint } : {}), pattern: look.pattern,
      ...(look.joint !== undefined ? { joint: look.joint } : {}), ...placing({ ...look, x: round((look.x ?? 0) - u), y: round((look.y ?? 0) - v) }, true),
    };
  }
  const cladding = ceiling ? undefined : (b.cladding ?? (b.profile ? (kit ?? "panels") : undefined));
  return {
    on, ...(isFlat(on) ? {} : { side: side ?? "out" }), finish: ceiling ? (b.finish === "gray" ? "orange" : "gray") : b.finish,
    ...(cladding ? { cladding } : {}), ...(b.tint !== undefined && !ceiling ? { tint: b.tint } : {}),
  };
}
/** Puts one in, in place of the one that is there, or takes it out. */
export function putSkin(b: Block, on: Host | Flat, side: Side | undefined, skin?: Skin) {
  const at = isFlat(on) ? undefined : side, rest = (b.skins ?? []).filter((k) => k.on !== on || k.side !== at);
  if (skin) rest.push(skin);
  if (rest.length) b.skins = rest; else delete b.skins;
}
/** The materials of a wall go with it. */
export function dropSkins(b: Block, on: Host) {
  const rest = b.skins?.filter((k) => k.on !== on);
  if (rest?.length) b.skins = rest; else delete b.skins;
}
