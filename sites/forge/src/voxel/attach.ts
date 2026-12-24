// Where a copy that is fastened to a building stands (world format 23). A copy keeps what it hangs on, not only a place: from the
// building as it is now this works out the pose, or all the poses of a row. It runs when a building or a copy changes and
// when the pointer moves with a piece in hand, never for a frame.
//
// Everything is measured in the building's own plan, in millimetres. A side is seen from where the piece stands: `t` runs
// along it, `n` points away from it.
import { modelBounds, modelTriangles, type Asset, type Pose } from "../studio-assets.js";
import { checkRegions, largeLimits } from "../regional-budget.js";
import type { Model } from "../studio-model.js";
import { architecture } from "./architecture.js";
import { corners } from "./face-edit.js";
import type { Fit, Fix, Kind } from "./fastening.js";
import { toPlan } from "./frame.js";
import { sockets, type Joint, type Sockets } from "./joints.js";
import { hosts } from "./openings.js";
import { contains, solids, type Point } from "./sketch.js";
import type { Block } from "./studio.js";

/** A drawn copy: whole millimetres, and hundredths of a degree, so a long piece lies flat on a wall at any angle. */
export type Seat = { x: number; y: number; z: number; yaw: number };
export type Hole = { left: number; right: number; bottom: number; top: number };
type Rect = Hole & { depth: number };
type Leg = { at: Point; t: Point; n: Point; from: number; length: number };
type Side = { legs: Leg[]; length: number; height: number; walls: Rect[]; trim: Rect[] };
type Solved = { seats: Seat[]; fix: Fix; tight: boolean; u: number; v: number; point: Point; t: Point };

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const add = (p: Point, d: Point, by: number): Point => [p[0] + d[0] * by, p[1] + d[1] * by];
const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const isPath = (b: Block) => b.type === "floor" && b.sketch?.width !== undefined;
const mod = (n: number, m: number) => ((n % m) + m) % m;
/** Gaps smaller than this are joints between parts, not openings. */
const smallest = 300;

export const sidesOf = (b: Block) => (isPath(b) ? 0 : b.type === "wall" ? 1 : corners(b).length);
const isGone = (b: Block, side: number) => !!b.gone?.includes(hosts(b)[side]);

/** One side's line, on its inner or outer face. `whole`: as if no wall was taken out, for floors and ceilings. */
function lineOf(b: Block, side: number, out: boolean, whole = false): Leg {
  const pts = corners(b), n = pts.length, turn = Math.sign(pts.reduce((sum, p, i) => sum + cross(p, pts[(i + 1) % n]), 0)) || 1;
  const middle = b.sketch ? b.thickness / 2 : Math.round(b.thickness / 2);
  const off = b.type !== "room" ? 0 : out ? middle : middle - b.thickness;
  const line = (i: number) => {
    const a = pts[mod(i, n)], c = pts[mod(i + 1, n)], length = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const t: Point = [(c[0] - a[0]) / length, (c[1] - a[1]) / length], n1: Point = [turn * t[1], -turn * t[0]];
    return { at: add(a, n1, off), t, n: n1, length };
  };
  const own = line(side);
  const end = (other: number, plain: number, sign: number) => {
    // Beside a wall that is gone the end is square, and a room that was not traced runs on to the edge of its floor.
    if (!whole && isGone(b, mod(other, n))) return plain + sign * (b.sketch ? 0 : middle);
    const next = line(other), slant = cross(own.t, next.t);
    return Math.abs(slant) < 0.001 ? plain : cross(less(next.at, own.at), next.t) / slant;
  };
  const from = end(side - 1, 0, -1), to = end(side + 1, own.length, 1);
  return { at: add(own.at, own.t, from), t: own.t, n: out ? own.n : [-own.n[0], -own.n[1]], from: 0, length: Math.max(0, to - from) };
}

/** The solid parts of a piece, as outlines in its plan. */
function partsOf(b: Block, ports: Sockets) {
  if (b.sketch) return solids(b).filter((p) => !p.role || p.role === "trim" || p.role === "band")
    .map((p) => ({ rim: p.rim, bottom: p.bottom - b.y, top: p.top - b.y, trim: !!p.role }));
  return architecture(b, ports).map((p) => ({
    rim: [[p.x, p.z], [p.x + p.w, p.z], [p.x + p.w, p.z + p.d], [p.x, p.z + p.d]] as Point[],
    bottom: p.y - b.y, top: p.y - b.y + p.h, trim: !!p.detail,
  }));
}

/** The stretches along a side that are solid all the way between two heights. */
function stretches(side: Side, bottom: number, top: number) {
  const lo = clamp(bottom, 0, side.height) + 1, hi = clamp(top, 0, side.height) - 1, out: [number, number][] = [];
  eachColumn(side, (left, right, column) => {
    let reach = lo;
    for (const r of column) if (r.bottom <= reach + 1) reach = Math.max(reach, r.top);
    if (reach < hi) return;
    const last = out.at(-1);
    if (last && left - last[1] < 1) last[1] = right;
    else out.push([left, right]);
  });
  return out;
}
function eachColumn(side: Side, visit: (left: number, right: number, column: Rect[]) => void) {
  const cuts = [0, side.length];
  for (const r of side.walls) cuts.push(clamp(r.left, 0, side.length), clamp(r.right, 0, side.length));
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const left = cuts[i - 1], right = cuts[i], at = (left + right) / 2;
    if (right - left < 0.5) continue;
    visit(left, right, side.walls.filter((r) => r.left <= at && r.right >= at).sort((a, b) => a.bottom - b.bottom));
  }
}

/** Windows and passages as they really are in this side, however they came about, in order along it. */
function holesOf(side: Side): Hole[] {
  const done: Hole[] = [];
  let open: Hole[] = [];
  eachColumn(side, (left, right, column) => {
    const gaps: Hole[] = [];
    let reach = 0;
    for (const r of [...column, { bottom: side.height, top: side.height }]) {
      if (r.bottom - reach >= smallest) gaps.push({ left, right, bottom: reach, top: r.bottom });
      reach = Math.max(reach, r.top);
    }
    // No wall at all here: the side ends, or was taken out.
    if (gaps.some((g) => g.top - g.bottom >= side.height - 1)) gaps.length = 0;
    open = gaps.map((g) => {
      const same = open.find((o) => Math.abs(o.bottom - g.bottom) < 1 && Math.abs(o.top - g.top) < 1 && g.left - o.right < 1);
      if (same) { same.right = g.right; return same; }
      done.push(g);
      return g;
    });
  });
  return done.filter((h) => h.right - h.left >= smallest).sort((a, b) => a.left + a.right - b.left - b.right || a.bottom - b.bottom);
}

export interface Buildings { blocks: Block[]; joints?: Joint[] }

/** Works out the places on the buildings of one layout. Reads each side once. Make a new one when the layout changes. */
export class Seating {
  private readonly byId = new Map<number, number>();
  private ports?: Sockets[];
  private readonly known = new Map<string, Side>();
  private readonly cuts = new Map<Side, Hole[]>();
  constructor(readonly of: Buildings) {
    of.blocks.forEach((b, i) => { if (b.id) this.byId.set(b.id, i); });
  }
  indexOf(id: number) { return this.byId.get(id); }
  block(id: number): Block | undefined { return this.of.blocks[this.byId.get(id) ?? -1]; }
  portsOf(index: number) { return (this.ports ??= sockets(this.of.blocks, this.of.joints))[index]; }

  side(index: number, side: number, out = false): Side {
    const key = index + "/" + side + "/" + Number(out), found = this.known.get(key);
    if (found) return found;
    const b = this.of.blocks[index], made: Side = b.type === "wall" ? this.wallAlone(b, out) : (() => {
      const line = lineOf(b, side, out);
      return { legs: [line], length: line.length, height: b.h, walls: [], trim: [] };
    })();
    if (b.type === "room" && !isGone(b, side)) {
      const [leg] = made.legs;
      for (const p of partsOf(b, this.portsOf(index))) {
        const at = p.rim.map((q) => less(q, leg.at)), depth = at.map((q) => dot(q, leg.n)), near = Math.max(...depth), far = Math.min(...depth);
        const rect = (us: number[]) => ({ left: Math.min(...us), right: Math.max(...us), bottom: p.bottom, top: p.top, depth: near });
        // A wall's part ends at this face. Trim stands on it; a canopy is no place to hang a pipe on.
        if (p.trim) { if (near > 1 && near <= 150 && far <= 1) made.trim.push(rect(at.map((q) => dot(q, leg.t)))); }
        else if (Math.abs(near) <= 1.5 && far < -1.5) made.walls.push(rect(at.filter((_, i) => depth[i] > near - 1.5).map((q) => dot(q, leg.t))));
      }
    }
    this.known.set(key, made);
    return made;
  }
  /** A wall drawn alone, straight or bent: all of it is one side. */
  private wallAlone(b: Block, out: boolean): Side {
    let pts: Point[];
    if (b.sketch) {
      const quads = solids(b);
      pts = out ? [quads[0].rim[3], ...quads.map((q) => q.rim[2])] : [quads[0].rim[0], ...quads.map((q) => q.rim[1])];
    } else {
      const long = b.w >= b.d, x = b.x + (long ? 0 : out ? b.w : 0), z = b.z + (long ? (out ? 0 : b.d) : 0);
      pts = [[x, z], long ? [x + b.w, z] : [x, z + b.d]];
    }
    const legs: Leg[] = [];
    let from = 0;
    for (let i = 1; i < pts.length; i++) {
      const length = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (length < 1) continue;
      const t: Point = [(pts[i][0] - pts[i - 1][0]) / length, (pts[i][1] - pts[i - 1][1]) / length];
      legs.push({ at: pts[i - 1], t, n: out ? [t[1], -t[0]] : [-t[1], t[0]], from, length });
      from += length;
    }
    return { legs, length: from, height: b.h, walls: [{ left: 0, right: from, bottom: 0, top: b.h, depth: 0 }], trim: [] };
  }
  holes(index: number, side: number, out = false) {
    const s = this.side(index, side, out);
    let found = this.cuts.get(s);
    if (!found) this.cuts.set(s, found = holesOf(s));
    return found;
  }

  /** Is this place there at all, whatever stands in the way? */
  has(index: number, on: Kind, fix: Fix) {
    const b = this.of.blocks[index], n = b ? sidesOf(b) : 0;
    if (fix.side >= n) return false;
    if (on === "floor") return b.type !== "wall";
    if (on === "ceiling") return b.type === "floor" || (b.type === "room" && !!b.roof);
    if (on === "edge" && b.type === "floor") return true;
    if (b.type === "floor" || isGone(b, fix.side)) return false;
    if (on === "corner") return b.type === "room" && !isGone(b, mod(fix.side - 1, n));
    return on !== "opening" || (b.type === "room" && !!this.holes(index, fix.side)[fix.cut ?? 0]);
  }

  solve(index: number, model: Model, fix: Fix, scale: number): Solved | undefined {
    const fit = model.fit;
    if (!fit || !this.has(index, fit.on, fix)) return;
    const b = this.of.blocks[index], on = fit.on, bounds = modelBounds(model), k = scale / 100;
    const flat = on === "floor" || on === "ceiling", slab = b.type === "floor", base = slab && on !== "ceiling" ? b.y + b.h : b.y;
    const side: Side = flat ? { legs: [lineOf(b, fix.side, false, true)], length: 0, height: b.h, walls: [], trim: [] } : this.side(index, fix.side, on !== "opening" && !!fix.out);
    if (flat) side.length = side.legs[0].length;
    const lo = (bounds.min[1] - fit.y) * k, hi = (bounds.max[1] - fit.y) * k;
    /** How far the piece reaches along the side, to both hands of its touching point, and behind it, when it faces `n`. */
    const reach = (t: Point, n: Point) => {
      const a = heading(n, fit, fix.turn), c = Math.cos(a), s = Math.sin(a);
      let left = Infinity, right = -Infinity, back = 0;
      for (const x of [bounds.min[0], bounds.max[0]]) for (const z of [bounds.min[2], bounds.max[2]]) {
        const p: Point = [((x - fit.x) * c + (z - fit.z) * s) * k, (-(x - fit.x) * s + (z - fit.z) * c) * k], u = dot(p, t);
        left = Math.min(left, u); right = Math.max(right, u); back = Math.max(back, -dot(p, n));
      }
      return [left, right, back] as const;
    };
    const seat = (p: Point, y: number, n: Point): Seat => {
      const a = heading(n, fit, fix.turn), c = Math.cos(a), s = Math.sin(a);
      const at = toPlan(b.frame, p[0] - (fit.x * c + fit.z * s) * k, p[1] - (-fit.x * s + fit.z * c) * k);
      return { x: Math.round(at.x) || 0, y: Math.round(y - fit.y * k) || 0, z: Math.round(at.z) || 0,
        yaw: mod(Math.round((a * 18000) / Math.PI) - (b.frame?.angle ?? 0), 36000) };
    };
    const legAt = (u: number) => side.legs.find((l) => u <= l.from + l.length) ?? side.legs[side.legs.length - 1];
    const one = (seats: Seat[], u: number, v: number, point: Point, t: Point, tight = false): Solved => ({ seats, u, v, point, t, tight, fix });

    if (on === "corner") {
      const other = this.side(index, mod(fix.side - 1, sidesOf(b)), !!fix.out).legs[0], own = side.legs[0];
      const sum: Point = [own.n[0] + other.n[0], own.n[1] + other.n[1]], size = Math.hypot(...sum) || 1, n: Point = [sum[0] / size, sum[1] / size];
      const v = settleHeight(fix.up ?? 0, lo, hi, b.h);
      return { ...one([seat(own.at, base + v, n)], 0, v, own.at, own.t), fix: { ...fix, up: v } };
    }
    if (on === "opening") {
      const hole = this.holes(index, fix.side)[fix.cut ?? 0], leg = side.legs[0], u = (hole.left + hole.right) / 2;
      const middle = add(add(leg.at, leg.t, u), leg.n, -b.thickness / 2), n: Point = fix.out ? [-leg.n[0], -leg.n[1]] : leg.n;
      return one([seat(middle, base + hole.bottom - lo, n)], u, hole.bottom, middle, leg.t);
    }
    if (!side.legs.length) return;
    const v = flat ? 0 : on === "wall" ? settleHeight(fix.up ?? 0, lo, hi, b.h) : slab ? (fix.out ? -hi : -lo) : fix.top ? b.h - hi : -lo;
    const free = flat || slab ? undefined : stretches(side, v + lo, v + hi);
    const rim = flat ? corners(b).map((_, i) => lineOf(b, i, false, true).at) : [];
    const first = side.legs[0], [l, r, back] = reach(first.t, first.n), length = side.length;
    const place = (u: number): { p: Point; n: Point; t: Point; ok: boolean; off: number } => {
      const leg = legAt(u), foot = add(leg.at, leg.t, u - leg.from);
      if (flat) {
        // Against the wall, not in it.
        const wanted = Math.max(fix.off ?? 0, Math.ceil(back)), isIn = (by: number) => { const p = add(foot, leg.n, by); return contains(rim, p[0], p[1], 1); };
        let off = wanted;
        // A room pulled narrower than this keeps the piece inside.
        if (!isIn(off)) for (let i = 1, step = off / 2; i <= 14; i++, step /= 2) off += isIn(off) ? step : -step;
        off = Math.max(0, off);
        return { p: add(foot, leg.n, off), n: leg.n, t: leg.t, ok: isIn(wanted), off };
      }
      let depth = 0;
      if (on === "wall") for (const r of side.trim) if (r.left <= u && r.right >= u && r.bottom <= v && r.top >= v) depth = Math.max(depth, r.depth);
      return { p: add(foot, leg.n, depth), n: leg.n, t: leg.t, ok: true, off: 0 };
    };
    const height = on === "ceiling" ? (slab ? 0 : b.h) : v;
    if (fix.gap || fix.count) {
      const room = Math.max(1, Math.floor((length + 1) / Math.max(1, r - l)));
      // Equal shares of the side, a piece in the middle of each. More than any world may hold is refused by its count.
      const n = Math.min(400, fix.gap ? Math.max(1, Math.floor((length + 1) / fix.gap)) : Math.min(fix.count!, room)), seats: Seat[] = [];
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) * length) / n - (l + r) / 2, at = place(clamp(u, 0, length));
        if (at.ok && (!free || (n === 1 && r - l > length) || free.some(([a, c]) => u + l >= a - 2 && u + r <= c + 2))) seats.push(seat(at.p, base + height, at.n));
      }
      const middle = place(length / 2);
      return one(seats, length / 2, v, middle.p, middle.t, !seats.length);
    }
    const along = clamp(fix.along ?? 0, 0, length), wanted = fix.end ? length - along : along;
    // The nearest stretch without a window, a door or a corner in it.
    let u = clamp(wanted, Math.min(-l, length / 2), Math.max(length - r, length / 2)), tight = false;
    if (free) {
      let best = Infinity, spot = u;
      for (const [a, c] of free) {
        const low = a - l, high = c - r;
        if (high < low - 2) continue;
        const near = high < low ? (low + high) / 2 : clamp(wanted, low, high);
        if (Math.abs(near - wanted) < best) { best = Math.abs(near - wanted); spot = near; }
      }
      tight = best === Infinity;
      u = spot;
    }
    const at = place(u);
    return { ...one([seat(at.p, base + height, at.n)], u, v, at.p, at.t, tight), fix: { ...fix, ...(on === "wall" ? { up: v } : at.off ? { off: Math.round(at.off) } : {}) } };
  }

  /** All the places of a fastened copy, or nothing where its building or its place isn't there. */
  seats(model: Model, pose: Pose): Seat[] | undefined {
    const index = pose.fix && this.indexOf(pose.fix.to);
    return index === undefined ? undefined : this.solve(index, model, pose.fix!, pose.scale)?.seats;
  }
  /**
   * What to draw. Without its building, as in a part of a large map, one piece stands where it was saved, and a row, whose
   * places only the wall knows, comes with the wall.
   */
  drawn(model: Model, pose: Pose): Seat[] {
    return this.seats(model, pose) ?? (pose.fix?.gap || pose.fix?.count ? [] : [{ x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw * 100 }]);
  }
}

/** Three.js's turn around Y, in radians, that brings the model's front to `n`. */
function heading(n: Point, fit: Fit, turn = 0) {
  return Math.atan2(n[0], n[1]) + ((turn - fit.front) * Math.PI) / 180;
}
/** Down with a lowered wall, never through the floor. */
const settleHeight = (up: number, lo: number, hi: number, height: number) => Math.round(clamp(up, Math.min(-lo, height), Math.max(-lo, height - hi)));

/** The same place, saved from the nearer corner. */
export function fromNearer(fix: Fix, u: number, length: number): Fix {
  const { along: _, end: __, ...rest } = fix;
  return u * 2 > length ? { ...rest, along: Math.max(0, Math.round(length - u)), end: true } : { ...rest, along: Math.max(0, Math.round(u)) };
}

/**
 * Writes the place each fastened copy has now into its pose, so whatever reads only poses finds it. A row counts as all the
 * copies it draws: each takes its own place in the graphics card's list of 64 for one model.
 */
export function seated(models: Asset[] | undefined, on: Buildings, half: number): Asset[] | undefined {
  if (!models?.some((a) => a.poses.some((p) => p.fix))) return models;
  const seating = new Seating(on), shown: { x: number; z: number }[] = [];
  let triangles = 0;
  const out = models.map((a) => {
    let copies = 0;
    const poses = a.poses.map((p) => {
      const seats = p.fix && seating.seats(a.model, p);
      if (!seats?.length) { copies++; shown.push(p); return p; }
      copies += seats.length;
      for (const s of seats) shown.push(s);
      const { x, y, z, yaw } = seats[seats.length >> 1];
      if (seats.some((s) => s.y < -8000 || s.y > 24000 || Math.abs(s.x) > half || Math.abs(s.z) > half)) throw Error("Place the model inside the landscape.");
      return { ...p, x, y, z, yaw: Math.round(yaw / 100) % 360 };
    });
    if (copies > 64) throw Error("This row would make " + copies + " copies of one model, and 64 fit. Widen its spacing, or shorten the wall.");
    triangles += copies * modelTriangles(a.model);
    return { ...a, poses };
  });
  const limit = half === 320000 ? largeLimits.objects : 64;
  if (shown.length > limit) throw Error("With its rows this world would have " + shown.length + " Studio objects, and " + limit + " fit. Widen a row's spacing.");
  if (triangles > 160000) throw Error("Studio geometry budget reached. Widen a row's spacing, simplify the model or use fewer copies.");
  checkRegions(shown, 64, "Studio objects");
  return out;
}

/** What can be fastened where a ray meets a building. `x`, `y`, `z` in millimetres. */
export type Hit = { index: number; x: number; y: number; z: number };
export type Ray3 = { from: [number, number, number]; to: [number, number, number] };
export type Snap = { index: number; fix: Fix; seats: Seat[] } | { why: string };
export type SnapOptions = { step?: number; turn?: number; gap?: number; count?: number; ray?: Ray3 };
const within = 1500;
const point = { wall: "This piece fits a wall. Point at one.", floor: "This piece fits a floor. Point at one.", ceiling: "This piece fits a ceiling. Point into a room that has one.",
  corner: "This piece fits a corner. Point nearer to one.", edge: "This piece fits an edge. Point nearer to one.", opening: "This piece fits a window or a door. Point nearer to one." };

/** The nearest place on the building pointed at that this model fits, or why there is none. `fix.to` is 0: give the piece its number on placing. */
export function snap(seating: Seating, hit: Hit | undefined, model: Model, scale: number, how: SnapOptions = {}): Snap {
  const fit = model.fit, on = fit?.on;
  if (!fit || !on) return { why: "This model doesn't fit a building. Say in Studio what it fits." };
  const blocks = seating.of.blocks, step = how.step ?? 1, turn = how.turn ? { turn: how.turn } : {};
  if (on === "opening") {
    // One looks through an opening, so its wall isn't what the ray meets.
    const through = how.ray && openingOn(seating, how.ray, hit);
    if (through) return finish(through.index, { to: 0, side: through.side, ...(through.cut ? { cut: through.cut } : {}), ...(through.out ? { out: true } : {}), ...turn });
  }
  if (!hit) return { why: on === "opening" ? point.opening : "Point at a building." };
  const b = blocks[hit.index], n = b ? sidesOf(b) : 0;
  if (!b) return { why: "Point at a building." };
  if (!n) return { why: "Nothing can be fastened to a path." };
  if (on === "ceiling" && b.type === "room" && !b.roof) return { why: "This room has no ceiling. Cover it first." };
  if (on === "corner" && b.type !== "room") return { why: "Only a room has corners to fit." };
  const plan = toPlan(b.frame, hit.x, hit.z, true), q: Point = [plan.x, plan.z], v = hit.y - b.y;
  let best: { fix: Fix; far: number; u: number; length: number } | undefined;
  const offer = (fix: Fix, far: number, u = 0, length = 0) => { if (seating.has(hit.index, on, fix) && (!best || far < best.far)) best = { fix, far, u, length }; };
  const faces = b.type === "room" || b.type === "wall" ? [false, true] : [false];
  for (let side = 0; side < n; side++) {
    if (on === "floor" || on === "ceiling") {
      const leg = lineOf(b, side, false, true), d = less(q, leg.at), u = dot(d, leg.t), off = dot(d, leg.n);
      if (off < -b.thickness - 60) continue;
      offer({ to: 0, side, ...(off >= 1 ? { off: Math.round(off / step) * step } : {}) }, Math.hypot(off, u - clamp(u, 0, leg.length)), clamp(u, 0, leg.length), leg.length);
      continue;
    }
    if (on !== "edge" || b.type !== "floor") if (isGone(b, side)) continue;
    for (const out of faces) {
      const face = seating.side(hit.index, side, out);
      if (on === "corner") { offer({ to: 0, side, up: Math.round(v / step) * step, ...(out ? { out } : {}) }, Math.hypot(...less(q, face.legs[0].at))); continue; }
      if (on === "opening") {
        seating.holes(hit.index, side).forEach((h, cut) => {
          const leg = seating.side(hit.index, side).legs[0], d = less(q, leg.at), u = dot(d, leg.t);
          offer({ to: 0, side, ...(cut ? { cut } : {}), ...(out ? { out } : {}) }, Math.hypot(u - clamp(u, h.left, h.right), v - clamp(v, h.bottom, h.top), dot(d, leg.n) + (out ? b.thickness : 0)));
        });
        continue;
      }
      for (const leg of face.legs) {
        const d = less(q, leg.at), u = clamp(dot(d, leg.t), 0, leg.length), far = Math.hypot(dot(d, leg.n), dot(d, leg.t) - u);
        offer({ to: 0, side, ...(out ? { out } : {}), ...(on === "wall" ? { up: Math.round(v / step) * step } : b.type !== "floor" && v > b.h / 2 ? { top: true } : {}) }, far, leg.from + u, face.length);
      }
    }
  }
  if (!best || (on !== "floor" && on !== "ceiling" && best.far > (on === "wall" ? 600 : within))) return { why: point[on] };
  if (on === "corner" || on === "opening") return finish(hit.index, { ...best.fix, ...turn });
  const row = how.gap ? { gap: how.gap } : how.count ? { count: how.count } : undefined;
  return finish(hit.index, row ? { ...best.fix, ...row, ...turn } : { ...fromNearer(best.fix, Math.round(best.u / step) * step, best.length), ...turn }, best.length);

  function finish(index: number, fix: Fix, length = 0): Snap {
    const made = seating.solve(index, model, fix, scale);
    if (!made?.seats.length || made.tight) return { why: "No free place of that size here. A window, a door or a corner is in the way." };
    // Saved where it is seen: a window may have pushed it aside.
    return { index, seats: made.seats, fix: length && !fix.gap && !fix.count ? fromNearer(made.fix, made.u, length) : made.fix };
  }
}

/** The nearest opening the ray goes through, before it meets something solid. */
function openingOn(seating: Seating, ray: Ray3, hit?: Hit) {
  const solid = hit ? Math.hypot(hit.x - ray.from[0], hit.y - ray.from[1], hit.z - ray.from[2]) + 1 : Infinity;
  const d = ray.to.map((v, i) => v - ray.from[i]), size = Math.hypot(...d) || 1;
  let best = solid, found: { index: number; side: number; cut: number; out: boolean } | undefined;
  seating.of.blocks.forEach((b, index) => {
    if (b.type !== "room") return;
    const p = toPlan(b.frame, ray.from[0], ray.from[2], true), e = toPlan(b.frame, ray.to[0], ray.to[2], true), from: Point = [p.x, p.z], way: Point = [e.x - p.x, e.z - p.z];
    // Rooms the ray passes by at a distance aren't read.
    const middle: Point = [b.x + b.w / 2 - p.x, b.z + b.d / 2 - p.z], radius = Math.hypot(b.w, b.d) / 2;
    if (Math.abs(cross(middle, way)) > radius * Math.hypot(...way) && Math.hypot(...middle) > radius) return;
    for (let side = 0; side < sidesOf(b); side++) {
      if (isGone(b, side)) continue;
      const leg = lineOf(b, side, false), slant = dot(way, leg.n);
      if (Math.abs(slant) < 1e-6) continue;
      const s = -dot(less(from, leg.at), leg.n) / slant, far = s * size;
      if (s <= 0 || far >= best) continue;
      const u = dot(less(add(from, way, s), leg.at), leg.t), v = ray.from[1] + d[1] * s - b.y;
      if (u < 0 || u > leg.length || v < 0 || v > b.h) continue;
      const cut = seating.holes(index, side).findIndex((h) => u >= h.left && u <= h.right && v >= h.bottom && v <= h.top);
      if (cut >= 0) { best = far; found = { index, side, cut, out: slant > 0 }; }
    }
  });
  return found;
}

/**
 * The same place after an edit, or nothing if it is gone. A pulled or restyled wall needs no change: the place is worked out from
 * the nearer corner. Where an edit cuts or adds corners the sides get new numbers, and the piece stays where it was seen.
 */
export function carried(was: Seating, now: Seating, model: Model, pose: Pose): Fix | undefined {
  const fix = pose.fix!, on = model.fit?.on, from = was.indexOf(fix.to), to = now.indexOf(fix.to);
  if (from === undefined || !on) return fix;
  if (to === undefined) return;
  const a = was.of.blocks[from], b = now.of.blocks[to];
  if (!was.has(from, on, fix)) return fix;
  const old = was.solve(from, model, fix, pose.scale);
  if (!old) return fix;
  const before = corners(a), after = corners(b);
  // A lamp keeps its place in the room, measured from any wall. A row and what hangs on a wall need the same wall.
  const loose = (on === "floor" || on === "ceiling") && fix.along !== undefined;
  let side = fix.side, moved = false, turned = 0;
  if (sidesOf(a) > 1 && before.length !== after.length) {
    const same = (p: Point, q: Point) => p[0] === q[0] && p[1] === q[1], least = Math.min(before.length, after.length);
    let head = 0, tail = 0;
    while (head < least && same(before[head], after[head])) head++;
    while (tail < least - head && same(before.at(-1 - tail)!, after.at(-1 - tail)!)) tail++;
    const more = after.length - before.length, n = before.length;
    const corner = (i: number) => (i < head ? i : i >= n - tail ? i + more : undefined);
    if (on === "corner") {
      const kept = corner(side);
      if (kept !== undefined) side = kept;
      else {
        // The corner was cut: to the nearer of the new ones.
        let best = Infinity;
        for (let i = head; i < after.length - tail; i++) { const far = Math.hypot(...less(after[i], before[fix.side])); if (far < best - 1) { best = far; side = i; } }
        if (best === Infinity) return;
      }
    } else {
      const first = corner(side), next = corner((side + 1) % n);
      if (first !== undefined && next === (first + 1) % after.length) side = first;
      else {
        moved = true;
        let best = Infinity;
        for (let i = 0; i < after.length; i++) {
          const leg = lineOf(b, i, false, true);
          if (loose) {
            const d = less(old.point, leg.at), u = dot(d, leg.t), off = dot(d, leg.n);
            const far = (u < -2 || u > leg.length + 2 || off < -2 ? 1e9 : 0) + (dot(leg.t, old.t) < 0.999 ? 1e6 : 0) + Math.abs(off);
            if (far < best) { best = far; side = i; }
            continue;
          }
          // Only sides that were not there before, or that lost an end.
          if ((i < head && i + 1 < head) || (i >= after.length - tail && i + 1 < after.length) || dot(leg.t, old.t) < 0.999) continue;
          const d = less(old.point, leg.at), u = dot(d, leg.t), far = Math.abs(u - clamp(u, 0, leg.length)) * 1000 + Math.abs(dot(d, leg.n));
          if (far < best) { best = far; side = i; }
        }
        if (best === Infinity) return;
        if (loose) {
          const from = lineOf(a, fix.side, false, true).n, to = lineOf(b, side, false, true).n;
          turned = Math.round(((Math.atan2(from[0], from[1]) - Math.atan2(to[0], to[1])) * 180) / Math.PI);
        }
      }
    }
  }
  let next: Fix = side === fix.side ? fix : { ...fix, side };
  if (on === "opening") {
    if (sidesOf(b) <= side || isGone(b, side)) return;
    const here = lineOf(b, side, false), shift = moved ? dot(less(old.point, here.at), here.t) - old.u : 0;
    const cut = sameHole(was.holes(from, fix.side), now.holes(to, side), fix.cut ?? 0, shift);
    if (cut === undefined) return;
    if (cut !== (fix.cut ?? 0)) { const { cut: _, ...rest } = next; next = cut ? { ...rest, cut } : rest; }
  } else if (moved && fix.along !== undefined) {
    const flat = on === "floor" || on === "ceiling", leg = flat ? lineOf(b, side, false, true) : lineOf(b, side, !!fix.out), d = less(old.point, leg.at);
    next = fromNearer(next, clamp(dot(d, leg.t), 0, leg.length), leg.length);
    if (flat) { const { off: _, ...rest } = next, off = Math.round(dot(d, leg.n)); next = off > 0 ? { ...rest, off } : rest; }
    if (turned) { const { turn, ...rest } = next, sum = mod((turn ?? 0) + turned, 360); next = sum ? { ...rest, turn: sum } : rest; }
  }
  return now.has(to, on, next) ? next : undefined;
}

/** Which opening of the wall is the one that was number `k`. */
function sameHole(before: Hole[], after: Hole[], k: number, shift: number) {
  const door = (h: Hole) => h.bottom < 1;
  if (before.length === after.length && before.every((h, i) => door(h) === door(after[i]))) return k;
  const pairs = before.flatMap((a, i) => after.flatMap((b, j) => door(a) === door(b) ? [{ i, j, far: Math.abs((a.left + a.right - b.left - b.right) / 2 + shift) + Math.abs(a.bottom - b.bottom) }] : []))
    .sort((a, b) => a.far - b.far);
  const used = new Set<number>(), taken = new Set<number>();
  for (const { i, j } of pairs) {
    if (used.has(i) || taken.has(j)) continue;
    if (i === k) return j;
    used.add(i); taken.add(j);
  }
}
