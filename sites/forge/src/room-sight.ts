import { ends, pierced, stairHoles, stairPlans, type Stair } from "./voxel/stairs.js";
import type { Camera, ArrayCamera, Matrix4 } from "three";
import { architecture, type Part } from "./voxel/architecture.js";
import { sockets, type Joint } from "./voxel/joints.js";
import { radians, toPlan } from "./voxel/frame.js";
import { roofHeight, type Block } from "./voxel/studio.js";

// Which rooms can be seen from here. A room is a box with holes in its shell. The holes are read from the very parts that are
// drawn, so a door, a window, a wall taken out, an open top and a stair opening are all the same thing. A line of sight can
// only pass from box to box through a hole, so the view is followed from hole to hole and narrowed at each one.
//
// Every shortcut errs towards drawing: a traced room, or one at another angle, counts as the open air, and from the open air
// everything in the view is seen. Doors and lifts that move are never in the way.

/** A box as [x, y, z, x, y, z], low corner first. In mm, in the plan of its building. */
type Box = [number, number, number, number, number, number];
/** [u, v, u, v] on a face. */
export type Rect = [number, number, number, number];

/** What is left of an area once these are taken out of it, as rectangles that don't overlap. */
export function holes([a, b, c, d]: Rect, taken: Rect[]): Rect[] {
  const list = taken.filter((r) => r[0] < c && r[2] > a && r[1] < d && r[3] > b);
  if (!list.length) return a < c && b < d ? [[a, b, c, d]] : [];
  const cuts = (lo: number, hi: number, k: 0 | 1) =>
    [...new Set([lo, hi, ...list.flatMap((r) => [r[k], r[k + 2]!]).filter((n) => n > lo && n < hi)])].sort((p, q) => p - q);
  const us = cuts(a, c, 0), vs = cuts(b, d, 1);
  const out: Rect[] = [];
  let open: Rect[] = [];
  for (let i = 0; i + 1 < us.length; i++) {
    const column: Rect[] = [], here = list.filter((r) => r[0] <= us[i]! && r[2] >= us[i + 1]!);
    for (let j = 0; j + 1 < vs.length; j++) {
      if (here.some((r) => r[1] <= vs[j]! && r[3] >= vs[j + 1]!)) continue;
      const last = column.at(-1);
      if (last && last[3] === vs[j]) last[3] = vs[j + 1]!;
      else column.push([us[i]!, vs[j]!, us[i + 1]!, vs[j + 1]!]);
    }
    // One hole stays one hole across the columns.
    open = column.map((r) => {
      const same = open.find((o) => o[2] === r[0] && o[1] === r[1] && o[3] === r[3]);
      if (same) same[2] = r[2];
      else out.push(r);
      return same ?? r;
    });
  }
  return out;
}

const boxOf = (p: Part): Box => [p.x, p.y, p.z, p.x + p.w, p.y + p.h, p.z + p.d];
const meet = (a: Box, b: Box): Box | undefined => {
  const m = a.map((n, i) => (i < 3 ? Math.max(n, b[i]!) : Math.min(n, b[i]!))) as Box;
  return m[0] <= m[3] && m[1] <= m[4] && m[2] <= m[5] ? m : undefined;
};
const join = (a: Box | undefined, b: Box): Box => (a ? (a.map((n, i) => (i < 3 ? Math.min(n, b[i]!) : Math.max(n, b[i]!))) as Box) : b);
const near = (a: Box, b: Box) => a.every((n, i) => (i < 3 ? n <= b[i + 3]! + 2 : n >= b[i - 3]! - 2));

type Shape = {
  b: Block; frame: string; parts: Box[]; solid: Box[]; all: Box; world: Box;
  /** Set for a room that counts as one: its outer box, its air, and the holes in the shell with the space inside them. */
  hull?: Box; inner?: Box; depth?: number[]; gaps: Gap[];
};
/** `rects` is what stays open of it when the neighbours' walls and floors are counted too. */
type Gap = { axis: number; plus: boolean; at: number; space: Box; rects: Rect[] };

const HOLE = 15, // four corners and the way through
  VIEW = 13, // most planes of one view
  POINTS = 12, // most corners of a clipped hole
  VIEWS = 160, WAYS = 600, // the most work in one frame. Past it, everything is drawn.
  SLACK = 0.001,
  /** Room for the head beyond the two eyes, in m, and beyond the edges of the picture. */
  MARGIN = 0.04, TURN = 4 * (Math.PI / 180),
  /** Frames that a room is still drawn after it went out of sight, so that a turning head doesn't swap boxes all the time. */
  LINGER = 45;

export class RoomSight {
  /** Off until it has been looked at in a headset. `__forge.sight(true)` turns it on for a trial. */
  on = false;
  /** For a trial. `all` says why everything is drawn, and is empty while rooms are left out. */
  readonly stats = { all: "off", seen: 0, rooms: 0, drawn: 0, pieces: 0, piecesAll: 0, ways: 0, views: 0 };
  /** A room looked into more often than `times`, or out of doors more often than `outside`, is seen once more with the whole view. */
  readonly limits = { times: 4, outside: 12 };
  /** By the block's place in the recipe: can it be seen now, and is it drawn. */
  seen = new Uint8Array(0);
  drawn = new Uint8Array(0);
  private left = new Uint8Array(0);
  private isRoom = new Uint8Array(0);
  /** Traced shapes are one mesh together, and always drawn. */
  private traced = new Uint8Array(0);

  // Cells: rooms with a shell. World positions are in metres, a cell's own box in its plan.
  private cells = 0;
  private cellBlock = new Int32Array(0);
  private turn = new Float64Array(0); // cos, sin, x, z of each cell's plan
  private hull = new Float64Array(0);
  private airFrom = new Int32Array(0);
  private air = new Float64Array(0);
  private wayFrom = new Int32Array(0);
  private wayTo = new Int32Array(0); // -1 is the open air
  private way = new Float64Array(0);
  private touchFrom = new Int32Array(0);
  private touch = new Int32Array(0);
  // Boxes at an angle: middle, halves, cos, sin. First one for each block, then what of a block reaches into a room.
  private solids = new Float64Array(0);
  private reach = new Float64Array(0);

  private readonly planes = new Float64Array(VIEWS * VIEW * 4);
  private readonly count = new Int32Array(VIEWS);
  private views = 0;
  private readonly lookCell = new Int32Array(VIEWS * 2);
  private readonly lookView = new Int32Array(VIEWS * 2);
  private looks = 0;
  private ways = 0;
  private outsides = 0;
  private full = false;
  private times = new Uint8Array(0);
  private onPath = new Uint8Array(0);
  private wide = new Uint8Array(0);
  private queue = new Int32Array(0);
  private queued = 0;
  private from = new Float64Array(POINTS * 3);
  private to = new Float64Array(POINTS * 3);
  private cx = 0; private cy = 0; private cz = 0; private r = 0;
  private readonly eyes = new Float64Array(6);
  private readonly axes = new Float64Array(9);
  private readonly wideness = new Float64Array(4);

  build(blocks: Block[], joints?: Joint[], stairs?: Stair[]) {
    for (const _ of this.steps(blocks, joints, stairs)) { /* all at once */ }
  }
  /** Once, when the building changes. In steps, so that a large one can be spread over some frames. Nothing changes before the end. */
  *steps(blocks: Block[], joints?: Joint[], stairs?: Stair[]): Generator<void, void> {
    const plans = stairPlans(blocks, stairs), openings = stairHoles(blocks, stairs, plans), flights: Part[][] = [];
    // A stair is drawn with its lower room. Its rails stand in the upper one.
    ends(blocks, stairs).forEach(([low], n) => (flights[low] ??= []).push(...plans[n]!.parts));
    const ports = sockets(blocks, joints), shapes: (Shape | undefined)[] = [];
    for (const [i, b] of blocks.entries()) {
      shapes.push(b.sketch ? undefined : shape(b, pierced(architecture(b, ports[i]), b, openings[i]), flights[i]));
      yield;
    }
    const rooms = shapes.flatMap((s, i) => (s?.hull ? [i] : []));
    const cellOf = new Map(rooms.map((i, c) => [i, c]));
    const close = rooms.map((i) => {
      const a = shapes[i]!, grown = plan(a.b, a.hull!);
      return shapes.flatMap((s, j) => (s && j !== i && near(grown, s.world) ? [j] : []));
    });
    for (const [c, i] of rooms.entries()) {
      const a = shapes[i]!, others = close[c]!.filter((j) => shapes[j]!.frame === a.frame).flatMap((j) => shapes[j]!.solid);
      for (let axis = 0; axis < 3; axis++) for (const plus of [false, true]) {
        const u = (axis + 1) % 3, v = (axis + 2) % 3, at = a.hull![axis + (plus ? 3 : 0)]!;
        const face: Rect = [a.hull![u]!, a.hull![v]!, a.hull![u + 3]!, a.hull![v + 3]!];
        // Shut where something solid fills the last millimetre inside the face, or the first one past it.
        const shut = (list: Box[]) => list.filter((p) => p[axis]! <= at && p[axis + 3]! >= at && (p[axis]! < at || p[axis + 3]! > at))
          .map((p): Rect => [p[u]!, p[v]!, p[u + 3]!, p[v + 3]!]);
        for (const rect of holes(face, shut(a.solid))) {
          const space: Box = [0, 0, 0, 0, 0, 0], deep = a.depth![axis * 2 + (plus ? 1 : 0)]!;
          space[axis] = plus ? at - deep : at; space[axis + 3] = plus ? at : at + deep;
          space[u] = rect[0]; space[v] = rect[1]; space[u + 3] = rect[2]; space[v + 3] = rect[3];
          a.gaps.push({ axis, plus, at, space, rects: holes(rect, shut(others)) });
        }
      }
      yield;
    }
    const ways: { to: number; data: number[] }[][] = rooms.map(() => []);
    const touches: { block: number; box: number[] }[][] = rooms.map(() => []);
    for (const [c, i] of rooms.entries()) {
      const a = shapes[i]!;
      for (const g of a.gaps) for (const rect of g.rects) {
        const u = (g.axis + 1) % 3, v = (g.axis + 2) % 3, covered: Rect[] = [];
        for (const j of close[c]!) {
          const o = shapes[j]!, other = cellOf.get(j);
          if (other === undefined) continue;
          if (o.frame !== a.frame) { ways[other]!.push({ to: c, data: hole(a.b, g, rect, !g.plus) }); continue; }
          const h = o.hull!;
          if (g.plus ? h[g.axis]! > g.at || h[g.axis + 3]! <= g.at : h[g.axis]! >= g.at || h[g.axis + 3]! < g.at) continue;
          const r: Rect = [Math.max(rect[0], h[u]!), Math.max(rect[1], h[v]!), Math.min(rect[2], h[u + 3]!), Math.min(rect[3], h[v + 3]!)];
          if (r[0] >= r[2] || r[1] >= r[3]) continue;
          covered.push(r);
          ways[other]!.push({ to: c, data: hole(a.b, g, r, !g.plus) });
        }
        for (const r of holes(rect, covered)) ways[c]!.push({ to: -1, data: hole(a.b, g, r, g.plus) });
      }
      // What of other pieces stands in this room's air or in its holes: a wall set down in it, a neighbour's window frame.
      for (const j of close[c]!) {
        const o = shapes[j]!;
        if (o.frame !== a.frame) { touches[c]!.push({ block: j, box: middle(a.b, a.hull!) }); continue; }
        for (const space of [a.inner!, ...a.gaps.map((g) => g.space)]) {
          let part: Box | undefined;
          for (const p of o.parts) { const m = meet(space, p); if (m) part = join(part, m); }
          if (part) touches[c]!.push({ block: j, box: middle(a.b, part) });
        }
      }
      yield;
    }
    const n = blocks.length;
    this.seen = new Uint8Array(n); this.drawn = new Uint8Array(n).fill(1); this.left = new Uint8Array(n).fill(LINGER);
    this.isRoom = Uint8Array.from(blocks, (b) => Number(b.type === "room"));
    this.traced = Uint8Array.from(blocks, (b) => Number(!!b.sketch));
    this.solids = Float64Array.from(shapes.flatMap((s) => (s ? middle(s.b, s.all) : [0, 0, 0, 0, 0, 0, 1, 0])));
    this.cells = rooms.length;
    this.cellBlock = Int32Array.from(rooms);
    this.turn = Float64Array.from(rooms.flatMap((i) => turning(blocks[i]!)));
    this.hull = Float64Array.from(rooms.flatMap((i) => shapes[i]!.hull!.map((v) => v / 1000)));
    const air = rooms.map((i) => [shapes[i]!.inner!, ...shapes[i]!.gaps.map((g) => g.space)]);
    this.airFrom = starts(air); this.air = Float64Array.from(air.flat(2), (v) => v / 1000);
    this.wayFrom = starts(ways); this.wayTo = Int32Array.from(ways.flat(), (w) => w.to);
    this.way = Float64Array.from(ways.flatMap((l) => l.flatMap((w) => w.data)));
    this.touchFrom = starts(touches); this.touch = Int32Array.from(touches.flat(), (t) => t.block);
    this.reach = Float64Array.from(touches.flatMap((l) => l.flatMap((t) => t.box)));
    this.times = new Uint8Array(this.cells); this.onPath = new Uint8Array(this.cells); this.wide = new Uint8Array(this.cells);
    this.queue = new Int32Array(this.cells);
    this.stats.rooms = this.isRoom.reduce((sum, v) => sum + v, 0);
  }

  /**
   * The rooms seen by this camera, both eyes of a headset at once. `inverse` leads from the scene to the world's own metres.
   * False when everything has to be drawn.
   */
  look(camera: Camera, inverse: Matrix4) {
    const pair = (camera as ArrayCamera).cameras, count = pair?.length || 1;
    if (count > 2) return this.everything("more than two eyes");
    const m = inverse.elements, e = this.eyes, a = this.axes, w = this.wideness;
    w[0] = w[1] = w[2] = w[3] = 0;
    for (let i = 0; i < count; i++) {
      const c = pair?.length ? pair[i]! : camera, q = c.matrixWorld.elements, p = c.projectionMatrix.elements;
      if (p[15] !== 0) return this.everything("no perspective");
      for (let k = 0; k < 3; k++) {
        e[3 * i + k] = m[k]! * q[12]! + m[k + 4]! * q[13]! + m[k + 8]! * q[14]! + m[k + 12]!;
        // Right, up and forward of the first eye. The other's corners are measured along the same three.
        if (!i) for (let j = 0; j < 3; j++) a[3 * j + k] = (j === 2 ? -1 : 1) * (m[k]! * q[4 * j]! + m[k + 4]! * q[4 * j + 1]! + m[k + 8]! * q[4 * j + 2]!);
      }
      if (!i) for (let j = 0; j < 9; j += 3) {
        const l = Math.hypot(a[j]!, a[j + 1]!, a[j + 2]!);
        for (let k = 0; k < 3; k++) a[j + k]! /= l;
      }
      for (let corner = 0; corner < 4; corner++) {
        const x = (p[8]! + (corner & 1 ? 1 : -1)) / p[0]!, y = (p[9]! + (corner & 2 ? 1 : -1)) / p[5]!;
        let right = 0, up = 0, ahead = 0;
        for (let k = 0; k < 3; k++) {
          const s = x * q[0]! + y * q[4]! - q[8]!, t = x * q[1]! + y * q[5]! - q[9]!, u = x * q[2]! + y * q[6]! - q[10]!;
          const d = m[k]! * s + m[k + 4]! * t + m[k + 8]! * u;
          right += d * a[k]!; up += d * a[3 + k]!; ahead += d * a[6 + k]!;
        }
        w[0] = Math.max(w[0]!, Math.atan2(-right, ahead)); w[1] = Math.max(w[1]!, Math.atan2(right, ahead));
        w[2] = Math.max(w[2]!, Math.atan2(-up, ahead)); w[3] = Math.max(w[3]!, Math.atan2(up, ahead));
      }
    }
    return this.solve(count);
  }

  private solve(count: number) {
    const e = this.eyes, last = 3 * (count - 1);
    this.cx = (e[0]! + e[last]!) / 2; this.cy = (e[1]! + e[last + 1]!) / 2; this.cz = (e[2]! + e[last + 2]!) / 2;
    this.r = Math.hypot(e[0]! - this.cx, e[1]! - this.cy, e[2]! - this.cz) + MARGIN;
    this.views = this.looks = this.ways = this.outsides = this.queued = 0;
    this.full = false;
    this.seen.set(this.traced); this.times.fill(0); this.onPath.fill(0); this.wide.fill(0);
    this.first();
    // The view starts in every room that has an eye in it. Rooms may overlap, and the eyes may be on either side of a door.
    for (let i = 0; i < count; i++) {
      let inside = false;
      for (let c = 0; c < this.cells; c++) {
        const k = this.standing(c, e[3 * i]!, e[3 * i + 1]!, e[3 * i + 2]!);
        if (!k) continue;
        if (k < 0) return this.everything("in a wall");
        inside = true;
        if (!this.wide[c]) { this.wide[c] = 1; this.queue[this.queued++] = c; }
      }
      if (!inside) return this.everything("outside");
    }
    for (let i = 0; i < this.queued && !this.full; i++) this.visit(this.queue[i]!, 0, true);
    this.stats.ways = this.ways; this.stats.views = this.views;
    if (this.full) return this.everything("too many ways to look");
    this.stats.all = "";
    return true;
  }
  /** 0: not in this room. 1: in its air. -1: in its walls, its floor or its roof. */
  private standing(c: number, x: number, y: number, z: number) {
    const h = this.hull, px = this.localX(c, x, z), pz = this.localZ(c, x, z), i = 6 * c;
    if (px < h[i]! || px > h[i + 3]! || y < h[i + 1]! || y > h[i + 4]! || pz < h[i + 2]! || pz > h[i + 5]!) return 0;
    const a = this.air;
    for (let k = 6 * this.airFrom[c]!; k < 6 * this.airFrom[c + 1]!; k += 6)
      if (px >= a[k]! - SLACK && px <= a[k + 3]! + SLACK && y >= a[k + 1]! - SLACK && y <= a[k + 4]! + SLACK && pz >= a[k + 2]! - SLACK && pz <= a[k + 5]! + SLACK) return 1;
    return -1;
  }
  private localX(c: number, x: number, z: number) {
    const t = this.turn, i = 4 * c;
    return t[i + 2]! + t[i]! * (x - t[i + 2]!) + t[i + 1]! * (z - t[i + 3]!);
  }
  private localZ(c: number, x: number, z: number) {
    const t = this.turn, i = 4 * c;
    return t[i + 3]! - t[i + 1]! * (x - t[i + 2]!) + t[i]! * (z - t[i + 3]!);
  }
  private everything(why: string) {
    this.stats.all = why;
    this.stats.seen = this.stats.drawn = this.stats.rooms;
    this.seen.fill(1);
    return false;
  }
  /** View 0: the sides of the picture, both eyes' together. */
  private first() {
    const a = this.axes, p = this.planes, w = this.wideness;
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const angle = w[i]! + TURN;
      if (angle > 1.5) continue; // as wide as this, a side leaves nothing out
      const s = Math.sin(angle), c = Math.cos(angle) * (i & 1 ? -1 : 1), j = i < 2 ? 0 : 3, k = 4 * n++;
      p[k] = c * a[j]! + s * a[6]!; p[k + 1] = c * a[j + 1]! + s * a[7]!; p[k + 2] = c * a[j + 2]! + s * a[8]!;
      p[k + 3] = this.r + SLACK - p[k]! * this.cx - p[k + 1]! * this.cy - p[k + 2]! * this.cz;
    }
    this.count[0] = n;
    this.views = 1;
  }
  private note(cell: number, view: number) {
    if (this.looks === this.lookCell.length) { this.full = true; return; }
    this.lookCell[this.looks] = cell;
    this.lookView[this.looks++] = view;
  }
  private visit(c: number, view: number, again = false) {
    if (!again) {
      if (this.wide[c]) return;
      if (this.times[c]! >= this.limits.times) {
        // So many ways lead here that following each would take too long. The whole view covers them all.
        this.wide[c] = 1;
        this.queue[this.queued++] = c;
        return;
      }
      this.times[c]!++;
    }
    this.note(c, view);
    this.seen[this.cellBlock[c]!] = 1;
    for (let i = this.touchFrom[c]!; i < this.touchFrom[c + 1]!; i++)
      if (!this.seen[this.touch[i]!] && this.boxIn(this.reach, 8 * i, view)) this.seen[this.touch[i]!] = 1;
    // A straight line enters a box only once.
    this.onPath[c] = 1;
    for (let i = this.wayFrom[c]!; i < this.wayFrom[c + 1]! && !this.full; i++) {
      const to = this.wayTo[i]!;
      if (to >= 0 ? this.onPath[to] || this.wide[to] : this.outsides > this.limits.outside) continue;
      if (++this.ways > WAYS) { this.full = true; break; }
      const next = this.through(i, view, to < 0);
      if (next < 0) continue;
      if (to >= 0) this.visit(to, next);
      else this.open(++this.outsides > this.limits.outside ? 0 : next);
    }
    this.onPath[c] = 0;
  }
  /** Out of doors nothing is worked out any further: what stands in the view is seen. */
  private open(view: number) {
    this.note(-1, view);
    for (let i = 0; i < this.seen.length; i++) if (!this.seen[i] && this.boxIn(this.solids, 8 * i, view)) this.seen[i] = 1;
  }
  private boxIn(list: Float64Array, i: number, view: number) {
    const p = this.planes, x = list[i]!, y = list[i + 1]!, z = list[i + 2]!, w = list[i + 3]!, h = list[i + 4]!, d = list[i + 5]!, c = list[i + 6]!, s = list[i + 7]!;
    for (let k = 4 * VIEW * view, end = k + 4 * this.count[view]!; k < end; k += 4)
      if (p[k]! * x + p[k + 1]! * y + p[k + 2]! * z + p[k + 3]! + w * Math.abs(p[k]! * c + p[k + 2]! * s) + h * Math.abs(p[k + 1]!) +
        d * Math.abs(p[k + 2]! * c - p[k]! * s) < 0) return false;
    return true;
  }
  /** What can be seen past this hole, as a new view. -1 when the hole isn't in the view. */
  private through(i: number, view: number, outside: boolean) {
    const w = this.way, o = HOLE * i, mx = w[o + 12]!, my = w[o + 13]!, mz = w[o + 14]!, r = this.r;
    const { cx, cy, cz, planes: p } = this;
    // Nobody looks through a hole they are already past.
    if ((cx - w[o]!) * mx + (cy - w[o + 1]!) * my + (cz - w[o + 2]!) * mz > r) return -1;
    let a = this.from, b = this.to, n = 4;
    for (let k = 0; k < 12; k++) a[k] = w[o + k]!;
    for (let k = 4 * VIEW * view, end = k + 4 * this.count[view]!; k < end && n < POINTS; k += 4) {
      let out = 0, before = p[k]! * a[3 * n - 3]! + p[k + 1]! * a[3 * n - 2]! + p[k + 2]! * a[3 * n - 1]! + p[k + 3]!;
      for (let j = 0, q = 3 * n - 3; j < n; q = 3 * j++) {
        const s = 3 * j, now = p[k]! * a[s]! + p[k + 1]! * a[s + 1]! + p[k + 2]! * a[s + 2]! + p[k + 3]!;
        if (before < 0 !== now < 0) {
          const t = before / (before - now);
          for (let l = 0; l < 3; l++) b[3 * out + l] = a[q + l]! + t * (a[s + l]! - a[q + l]!);
          out++;
        }
        if (now >= 0) { b[3 * out] = a[s]!; b[3 * out + 1] = a[s + 1]!; b[3 * out + 2] = a[s + 2]!; out++; }
        before = now;
      }
      if (out < 3) return -1;
      n = out;
      const swap = a; a = b; b = swap;
    }
    if (this.views === VIEWS) { this.full = true; return -1; }
    const next = this.views++;
    let k = 4 * VIEW * next, total = 1, gx = 0, gy = 0, gz = 0;
    // Past the hole itself. Out of doors, what only touches that plane is not past it: the tops of the rooms beside an open one.
    p[k] = mx; p[k + 1] = my; p[k + 2] = mz;
    p[k + 3] = (outside ? -SLACK / 2 : SLACK) - mx * w[o]! - my * w[o + 1]! - mz * w[o + 2]!;
    k += 4;
    for (let j = 0; j < 3 * n; j += 3) { gx += a[j]! / n; gy += a[j + 1]! / n; gz += a[j + 2]! / n; }
    for (let j = 0; j < n; j++) {
      const s = 3 * j, q = 3 * ((j + 1) % n), px = a[s]!, py = a[s + 1]!, pz = a[s + 2]!;
      let ux = a[q]! - px, uy = a[q + 1]! - py, uz = a[q + 2]! - pz;
      const l = Math.hypot(ux, uy, uz);
      if (l < 1e-6) continue;
      ux /= l; uy /= l; uz /= l;
      // Within the hole, square to its edge, towards the middle.
      let ix = my * uz - mz * uy, iy = mz * ux - mx * uz, iz = mx * uy - my * ux;
      const side = ix * (gx - px) + iy * (gy - py) + iz * (gz - pz);
      if (Math.abs(side) < 1e-9) continue;
      if (side < 0) { ix = -ix; iy = -iy; iz = -iz; }
      // The plane through this edge that has the whole ball round both eyes on its far side. No line from an eye through
      // the hole can cross it afterwards. With the ball around the edge there is no such plane, and this edge narrows nothing.
      const across = (cx - px) * ix + (cy - py) * iy + (cz - pz) * iz, along = (cx - px) * mx + (cy - py) * my + (cz - pz) * mz;
      const far = across * across + along * along;
      if (far <= r * r) continue;
      const lean = Math.sqrt((1 - (r * r) / far) / far), ni = (-r * across) / far - lean * along, nm = (-r * along) / far + lean * across;
      if (ni <= 0) continue;
      p[k] = ni * ix + nm * mx; p[k + 1] = ni * iy + nm * my; p[k + 2] = ni * iz + nm * mz;
      p[k + 3] = SLACK - p[k]! * px - p[k + 1]! * py - p[k + 2]! * pz;
      k += 4;
      total++;
    }
    this.count[next] = total;
    return next;
  }

  /** Whether anything within this ball can be seen, in the world's own metres. For what stands in a room: copies, doors, signs. */
  sees(x: number, y: number, z: number, radius: number) {
    const p = this.planes, h = this.hull;
    for (let i = 0; i < this.looks; i++) {
      const c = this.lookCell[i]!, view = this.lookView[i]!;
      if (c >= 0) {
        const j = 6 * c, px = this.localX(c, x, z), pz = this.localZ(c, x, z);
        const dx = Math.max(0, h[j]! - px, px - h[j + 3]!), dy = Math.max(0, h[j + 1]! - y, y - h[j + 4]!), dz = Math.max(0, h[j + 2]! - pz, pz - h[j + 5]!);
        if (dx * dx + dy * dy + dz * dz > (radius + SLACK) ** 2) continue;
      }
      let k = 4 * VIEW * view;
      const end = k + 4 * this.count[view]!;
      while (k < end && p[k]! * x + p[k + 1]! * y + p[k + 2]! * z + p[k + 3]! >= -radius) k += 4;
      if (k === end) return true;
    }
    return false;
  }

  /** What is drawn after this look: all that is seen, and for a moment what was. True when that changed. */
  settle() {
    let changed = false, seen = 0, drawn = 0;
    for (let i = 0; i < this.seen.length; i++) {
      if (this.seen[i]) this.left[i] = LINGER;
      else if (this.left[i]) this.left[i]!--;
      const now = this.left[i] ? 1 : 0;
      if (now !== this.drawn[i]) { this.drawn[i] = now; changed = true; }
      if (this.isRoom[i]) { seen += this.seen[i]!; drawn += now; }
    }
    this.stats.seen = seen; this.stats.drawn = drawn;
    return changed;
  }
}

function starts(lists: unknown[][]) {
  const out = new Int32Array(lists.length + 1);
  lists.forEach((l, i) => { out[i + 1] = out[i]! + l.length; });
  return out;
}
/** cos, sin and the pivot, in m, as in toPlan. */
function turning(b: Block) {
  const a = radians(b.frame);
  return [Math.cos(a), Math.sin(a), (b.frame?.x ?? 0) / 1000, (b.frame?.z ?? 0) / 1000];
}
function middle(b: Block, box: Box) {
  const p = toPlan(b.frame, (box[0] + box[3]) / 2, (box[2] + box[5]) / 2), [c, s] = turning(b);
  return [p.x / 1000, (box[1] + box[4]) / 2000, p.z / 1000, (box[3] - box[0]) / 2000, (box[4] - box[1]) / 2000, (box[5] - box[2]) / 2000, c!, s!];
}
/** The box round it on the map, in mm. */
function plan(b: Block, box: Box): Box {
  const [x, , z, w, , d, c, s] = middle(b, box) as [number, number, number, number, number, number, number, number];
  const u = Math.abs(c) * w + Math.abs(s) * d, v = Math.abs(s) * w + Math.abs(c) * d;
  return [(x - u) * 1000, box[1], (z - v) * 1000, (x + u) * 1000, box[4], (z + v) * 1000];
}
function hole(b: Block, g: Gap, r: Rect, plus: boolean) {
  const u = (g.axis + 1) % 3, v = (g.axis + 2) % 3, out: number[] = [];
  const point = (a: number, c: number) => {
    const p = [0, 0, 0];
    p[g.axis] = g.at; p[u] = a; p[v] = c;
    const q = toPlan(b.frame, p[0]!, p[2]!);
    out.push(q.x / 1000, p[1]! / 1000, q.z / 1000);
  };
  point(r[0], r[1]); point(r[2], r[1]); point(r[2], r[3]); point(r[0], r[3]);
  const [c, s] = turning(b), sign = plus ? 1 : -1;
  out.push(...(g.axis === 0 ? [sign * c!, 0, sign * s!] : g.axis === 1 ? [0, sign, 0] : [-sign * s!, 0, sign * c!]));
  return out;
}
function shape(b: Block, list: Part[], flight: Part[] = []): Shape {
  const parts = [...list, ...flight].map(boxOf), solid = list.filter((p) => !p.detail).map(boxOf);
  if (b.roof) parts.push([b.x, b.y + b.h, b.z, b.x + b.w, b.y + b.h + roofHeight(b), b.z + b.d]);
  const all = parts.reduce<Box | undefined>(join, undefined)!;
  const out: Shape = { b, frame: b.frame ? [b.frame.angle, b.frame.x, b.frame.z].join() : "", parts, solid, all, world: plan(b, all), gaps: [] };
  if (b.type !== "room") return out;
  const t = b.thickness, base = Math.max(t, b.base ?? t), cap = b.lid ?? (b.roof ? 180 : 0);
  const hull: Box = [b.x, b.y - base, b.z, b.x + b.w, b.y + b.h + cap, b.z + b.d];
  // A shape that reaches past the box it should have, such as one from a newer Forge, is left to count as the open air.
  if (solid.some((p) => p[0] < hull[3] && p[3] > hull[0] && p[2] < hull[5] && p[5] > hull[2] && (p[1] < hull[1] || p[4] > hull[4]))) return out;
  out.hull = hull;
  out.inner = [b.x + t, b.y, b.z + t, b.x + b.w - t, b.y + b.h, b.z + b.d - t];
  out.depth = [t, t, base, cap, t, t];
  return out;
}
