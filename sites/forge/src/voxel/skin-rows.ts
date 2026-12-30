import { walls, type Host } from "./openings.js";
import { basis, hasOwnSkins, isFlat, onFace, ownSkins, patternAt, pieceBasis, skinOf, worldBasis, type Basis, type Flat, type Side, type Skin } from "./skins.js";
import { toPlan } from "./frame.js";
import { architecture, isBox, type BoxPart, type ShapePart } from "./architecture.js";
import { frontOf } from "./face-cuts.js";
import type { Side as ShapeSide } from "./shapes.js";
import { distance, isStrip, knots, rail, solids, worldPoint, type Point, type Solid } from "./sketch.js";
import type { Block } from "./studio.js";

// Which row of the table (skin-draw.ts) every face of a building names. Numbers only: the same code draws them and counts them.

/** Rows a corner can name, and rows a saved world may need. What lies between is for the piece somebody is just drawing. */
const ROOM = 65535;
export const MOST_ROWS = 60000;

/** Gives out the rows. Two faces on which the same thing lies the same way share one. */
export class Rows {
  private readonly seen = new Map<string, number>();
  private used = 1;
  /** Whether one of them has a pattern of its own. */
  own = false;
  constructor(private readonly most = ROOM) {}
  get count() { return this.used; }
  /** `u` and `v` are the face's own millimetres, each as a sum of X, Y, Z in metres and 1. */
  add(k: Skin, u: Sum, v: Sum): number {
    // The placing is a straight sum itself, so three points say all of it.
    const o = patternAt(k, [0, 0]), a = patternAt(k, [1, 0]), b = patternAt(k, [0, 1]), lies: number[] = [];
    for (const i of [0, 1] as const) for (let j = 0; j < 4; j++) lies.push((a[i] - o[i]) * u[j]! + (b[i] - o[i]) * v[j]! + (j === 3 ? o[i] : 0));
    // The same to a tenth of a millimetre, all over the largest map. Odd steps, so that no round number falls between two of them.
    const key = lies.map((n, i) => Math.round(n * (i % 4 === 3 ? 9973.7 : 9999991.3))).join() + [k.finish, k.cladding, k.tint, k.pattern, k.joint].join();
    let row = this.seen.get(key);
    if (row !== undefined) return row;
    if (this.used + (k.pattern ? 2 : 1) > this.most) return this.full(k);
    this.seen.set(key, (row = this.used));
    this.used += k.pattern ? 2 : 1;
    this.own ||= !!k.pattern;
    this.write(k, lies);
    return row;
  }
  protected write(_k: Skin, _lies: readonly number[]) {}
  /** Never row 0 without a word: that would be another material. */
  protected full(_k: Skin): number { throw Error("That is more than one world can show in patterns of their own. Give fewer curved walls a pattern."); }
}
type Sum = readonly [number, number, number, number];
const sum = (k: Basis, x: number, y: number, z: number): Sum => [x * 1000, y * 1000, z * 1000, -(x * k.origin[0] + y * k.origin[1] + z * k.origin[2])];
const plus = (a: Sum, b: Sum, s: number): Sum => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2], a[3] + s * b[3]];

const opposite: Record<string, Host> = { "+X": "-X", "-X": "+X", "+Z": "-Z", "-Z": "+Z" };
/** The six ways a box faces, in the order of `box`. */
const sixWays = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]] as const;
/** Trim and roofs of a traced piece, and the stone under a finished house, stay as they are. */
const ownPart = (b: Block, { role }: Solid) => role !== "trim" && role !== "band" && role !== "roof" && !(b.profile && (role === "foundation" || role === "step"));

const facingOut = (b: Block, on: Host, nx: number, nz: number) => { const { out } = basis(b, on); return nx * out[0] + nz * out[1]; };

/** One room's faces. Boxes are measured in the building's own plan, traced walls in the world, as each is drawn. */
export class RoomSkins {
  private readonly made = new Map<string, number>();
  constructor(private readonly b: Block, private readonly rows: Rows) {}
  private basis(on: Host | Flat, side?: Side) { return this.b.sketch ? worldBasis(this.b, on, side) : basis(this.b, on, side); }
  /** The row of a whole face, 0 where the room's own material shows. */
  face(on: Host | Flat, side?: Side) {
    const k = skinOf(this.b, on, side);
    if (!k) return 0;
    return this.once(on + (side ?? ""), () => {
      const f = this.basis(on, side);
      return this.rows.add(k, sum(f, f.right[0], 0, f.right[1]), sum(f, ...f.up));
    });
  }
  /**
   * The inside of an opening and the free end of a wall go with the outside, and its pattern is folded round their edge.
   * `along` faces right (1) or left (-1), `up` faces up or down.
   */
  reveal(on: Host, along: number, up = 0) {
    const k = skinOf(this.b, on, "out");
    if (!k || (!along && !up)) return 0;
    return this.once([on, along, up].join("|"), () => {
      const f = this.basis(on, "out"), { out } = f, b = this.b, t = typeof on === "number" ? b.thickness / 2 : on === "+X" ? b.w : on === "+Z" ? b.d : 0;
      const deep = plus(sum(f, -out[0], 0, -out[1]), [0, 0, 0, t], 1);
      return this.rows.add(k, plus(sum(f, f.right[0], 0, f.right[1]), deep, along), plus(sum(f, ...f.up), deep, up));
    });
  }
  /** The row of a material that lies in its own two directions: sums of X, Y, Z in mm and 1. */
  private laid(key: string, k: Omit<Skin, "on"> | undefined, right: readonly number[], up: readonly number[]) {
    const metres = (s: readonly number[]): Sum => [s[0]! * 1000, s[1]! * 1000, s[2]! * 1000, s[3]!];
    return k ? this.once([key, right, up].join("|"), () => this.rows.add({ ...k, on: "floor" }, metres(right), metres(up))) : 0;
  }
  private ofCut(cut: number | undefined, on: "front" | "sides") {
    const k = cut === undefined ? undefined : this.b.cuts![cut]!.skins?.find((s) => s.on === on);
    return k && (({ on: _, ...rest }) => rest)(k);
  }
  /**
   * The row of a flat side of a shape. An edge is measured into the wall and along the curve, as it is drawn (`lay`). It shows the
   * cut's own material, or what the inside of a doorway shows.
   */
  shape(p: ShapePart, f: ShapeSide) {
    const { b } = this, { cut } = p, [nx, ny, nz] = f.normal;
    if (!p.on) {
      const own = b.shape?.skins?.find((s) => s.on === f.name), k = own ? (({ on: _, ...rest }) => rest)(own) : b.look && { finish: b.finish, ...b.look, ...(b.tint !== undefined ? { tint: b.tint } : {}) };
      if (f.on === "edge") return this.laid("side" + f.name, k, [1, 0, 0, 0], [0, 1, 0, 0]);
      // Along a slope the pattern lies as on a wall: to the right level, and up the slope as long as it is.
      const level = Math.hypot(nx, nz), [x, z] = level < 1e-6 ? [1, 0] : [nz / level, -nx / level];
      return this.laid("flat" + f.name, k, [x, 0, z, 0], [ny * z, nz * x - nx * z, -ny * x, 0]);
    }
    if (f.on === "edge") {
      const own = this.ofCut(cut, "sides");
      if (own || p.detail || p.accent) return this.laid("cut" + cut, own, [1, 0, 0, 0], [0, 1, 0, 0]);
      const wall = isFlat(p.on) ? undefined : skinOf(b, p.on, "out");
      if (wall) return this.laid("edge" + p.on, { ...wall, side: undefined }, [1, 0, 0, 0], [0, 1, 0, 0]);
      return this.laid("edge", b.look && { finish: b.finish, ...b.look, ...(b.tint !== undefined ? { tint: b.tint } : {}) }, [1, 0, 0, 0], [0, 1, 0, 0]);
    }
    if (p.accent && cut !== undefined) { const { right, up } = frontOf(b, b.cuts![cut]!); return this.laid("front" + cut, this.ofCut(cut, "front"), right, up); }
    if (p.detail) return 0;
    const out = isFlat(p.on) ? 0 : facingOut(b, p.on, nx, nz);
    const row = isFlat(p.on) ? ((p.on === "floor") === ny > 0 ? this.face(p.on) : 0) : this.face(p.on, out > 0 ? "out" : "in");
    return row || (b.look ? this.whole([Math.round(nx), Math.round(ny), Math.round(nz)]) : 0);
  }
  private once(key: string, make: () => number) {
    let n = this.made.get(key);
    if (n === undefined) this.made.set(key, (n = make()));
    return n;
  }
  /** The six faces of one box of a rectangular room, +X +Y +Z and then -X -Y -Z. */
  box(p: BoxPart, out: number[]) {
    this.faces(p, out);
    for (const { cut, side, skin, right, up } of p.shown ?? []) out[side] = this.laid("cut" + cut + skin, this.ofCut(cut, skin), right, up);
    // Trim, doors and the finished steps of a stair keep what they are made of.
    return this.b.look && !p.detail && !p.accent && !p.glow && p.slide === undefined && !p.fitting && !p.banister && !p.nosing ? this.rest(out) : out;
  }
  private rest(out: number[]) {
    for (let i = 0; i < 6; i++) out[i] ||= this.whole(sixWays[i]!);
    return out;
  }
  /** The row of the whole piece's own pattern on a face that looks this way. */
  whole(way: readonly [number, number, number], line?: { from: Point; at: number; stretch: number }) {
    const { b } = this;
    if (!b.look) return 0;
    const { tint, finish, look } = b, k: Skin = { on: "floor", finish, ...look, ...(tint !== undefined ? { tint } : {}) };
    const f = pieceBasis([...way]);
    let u = sum(f, f.right[0], 0, f.right[1]);
    if (line) u = [u[0] * line.stretch, 0, u[2] * line.stretch, line.at - onFace(f, [line.from[0], 0, line.from[1]])[0] * line.stretch];
    return this.once("whole" + way.map((v) => v.toFixed(7)) + (line ? line.from + "/" + line.at : ""), () => this.rows.add(k, this.drawn(u), this.drawn(sum(f, ...f.up))));
  }
  /** Traced pieces are drawn in the world, so what is measured in the piece's plan is turned with it. */
  private drawn(s: Sum): Sum {
    if (!this.b.sketch || !this.b.frame) return s;
    const at = (x: number, z: number) => { const p = toPlan(this.b.frame, x, z, true); return s[0] * p.x / 1000 + s[2] * p.z / 1000 + s[3]; }, o = at(0, 0);
    return [at(1000, 0) - o, s[1], at(0, 1000) - o, o];
  }
  private along?: { points: Point[]; far: number[] };
  /** Along a free wall the pattern goes on round every bend: what it measures is how far along the wall a place lies. */
  private farOn(p: Point) {
    const { b } = this;
    this.along ??= (() => {
      const points = rail(b), far = [0];
      points.slice(1).forEach((q, i) => far.push(far[i]! + distance(points[i]!, q)));
      return { points, far };
    })();
    const { points, far } = this.along;
    let best = Infinity, at = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, c = points[i]!, long = far[i]! - far[i - 1]! || 1;
      const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / long ** 2)), off = Math.hypot(a[0] + t * (c[0] - a[0]) - p[0], a[1] + t * (c[1] - a[1]) - p[1]);
      if (off < best - 0.5) { best = off; at = far[i - 1]! + t * long; }
    }
    return at;
  }
  private faces(p: BoxPart, out: number[]) {
    const b = this.b, t = b.thickness;
    out.fill(0);
    if (p.detail) return out;
    if (p.support) {
      if ((b.cuts && p.y < b.y && p.y + p.h <= b.y && !p.ramp) || (p.y + p.h === b.y && p.x === b.x && p.z === b.z && p.w === b.w && p.d === b.d)) out[1] = this.face("floor");
      return out;
    }
    if (p.y >= b.y + b.h) { out[4] = this.face("ceiling"); return out; }
    const at = { "+X": p.x + p.w === b.x + b.w, "-X": p.x === b.x, "+Z": p.z + p.d === b.z + b.d, "-Z": p.z === b.z } as Record<string, boolean>;
    const on = walls.find((w) => {
      const span = w.endsWith("X") ? p.w : p.d;
      return at[w] && (span === t || b.cuts && span < t) && !b.gone?.includes(w);
    });
    if (!on || p.y < b.y) return out;
    const { right } = basis(b, on, "out");
    walls.forEach((w) => {
      const s = w[0] === "+" ? 1 : -1, x = w.endsWith("X");
      out[(x ? 0 : 2) + (s > 0 ? 0 : 3)] = at[w] && !b.gone?.includes(w) ? this.face(w, "out")
        : w === opposite[on as string] ? this.face(on, "in") : this.reveal(on, s * right[x ? 0 : 1]);
    });
    out[1] = this.reveal(on, 0, 1);
    out[4] = this.reveal(on, 0, -1);
    return out;
  }
  /** The one box a covered room is from far away. */
  shell(out: number[]) {
    out.fill(0);
    walls.forEach((w) => { out[(w.endsWith("X") ? 0 : 2) + (w[0] === "+" ? 0 : 3)] = this.face(w, "out"); });
    return this.b.look ? this.rest(out) : out;
  }
  /** One side of a part of a traced piece, by the way it faces, between two corners of its plan. */
  side(solid: Solid, nx: number, nz: number, p: Point, q: Point) {
    return this.faceOf(solid, nx, nz) || (this.b.look && ownPart(this.b, solid) ? this.sideOf(p, q, nx, nz) : 0);
  }
  private sideOf(p: Point, q: Point, nx: number, nz: number) {
    const { b } = this;
    const turned = toPlan(b.frame, nx * 1000 + (b.frame?.x ?? 0), nz * 1000 + (b.frame?.z ?? 0), true);
    const n: [number, number, number] = [(turned.x - (b.frame?.x ?? 0)) / 1000, 0, (turned.z - (b.frame?.z ?? 0)) / 1000];
    // The low edge of a floor or a path: straight on from one side to the next.
    if (b.type === "floor") return this.whole(Math.abs(n[0]) > Math.abs(n[2]) ? [Math.sign(n[0]), 0, 0] : [0, 0, Math.sign(n[2])]);
    // A room's walls are straight, so the pattern lies on them as in the plan. Then it stays where it is when one of them gets a
    // color or a material of its own, and when a corner is cut off a rectangle.
    if (b.type === "room") return this.whole(n);
    const f = pieceBasis(n), long = onFace(f, [q[0] - p[0], 0, q[1] - p[1]])[0], a = this.farOn(p), c = this.farOn(q);
    const stretch = (c - a) / long, back = Math.sign(stretch);
    // A wall's end, and a corner so sharp that its outside is much longer than its middle.
    if (!(Math.abs(stretch) > 0.75 && Math.abs(stretch) < 1.3)) return this.whole(n);
    return this.whole(n, { from: p, at: a * back, stretch: Math.abs(stretch) });
  }
  private faceOf(solid: Solid, nx: number, nz: number) {
    if (solid.wall === undefined) return 0;
    const { out, right } = this.basis(solid.wall, "out"), facing = nx * out[0] + nz * out[1], along = nx * right[0] + nz * right[1];
    return facing > 0.9 ? this.face(solid.wall, "out") : facing < -0.9 ? this.face(solid.wall, "in") : Math.abs(along) > 0.9 ? this.reveal(solid.wall, Math.sign(along)) : 0;
  }
  cap(solid: Solid, top: boolean) {
    return this.capOf(solid, top) || (this.b.look && ownPart(this.b, solid) ? this.whole([0, top ? 1 : -1, 0]) : 0);
  }
  private capOf(solid: Solid, top: boolean) {
    if (solid.wall !== undefined) return this.reveal(solid.wall, 0, top ? 1 : -1);
    return top ? (solid.role === "foundation" ? this.face("floor") : 0) : solid.role === "roof" ? this.face("ceiling") : 0;
  }
}

/** At most so many rows, without working anything out. A test holds it against the real number. */
export const rowsAtMost = (b: Block) => 10 * (b.skins?.length ?? 0) + (b.cuts?.reduce((n, c) => n + (c.skins ? 4 + 2 * ("points" in c ? c.points.length : 4) : 0), 2) ?? 0) + (b.openings || b.doorTop ? 10 : 0) + (b.shape ? 80 : 0) + (!b.look ? 0 : !b.sketch || b.type === "floor" ? 12 : (b.type === "wall" ? 16 : 8) * b.sketch.points.length + 16);
/** Every row a piece can ask for, however much of it is shown. */
export function askRows(b: Block, rows: Rows) {
  const dress = new RoomSkins(b, rows);
  if (!b.sketch) {
    for (const { on, side } of b.skins ?? []) {
      dress.face(on, side);
      if (!isFlat(on) && side === "out") for (const way of [-1, 1]) { dress.reveal(on, way); dress.reveal(on, 0, way); }
    }
    for (const way of sixWays) dress.whole(way);
    if (b.shape || b.doorTop || b.cuts || b.openings?.some((o) => o.top))
      for (const p of architecture(b)) if (isBox(p)) dress.box(p, [0, 0, 0, 0, 0, 0]); else for (const f of p.shape.sides) dress.shape(p, f);
    return;
  }
  const list = solids(b), strip = isStrip(b);
  list.forEach((solid, k) => {
    dress.cap(solid, true);
    dress.cap(solid, false);
    const rim = solid.rim.map((p) => worldPoint(b, p)), n = rim.length;
    const turn = rim.reduce((s, p, i) => s + p[0] * rim[(i + 1) % n]![1] - p[1] * rim[(i + 1) % n]![0], 0) < 0 ? -1 : 1;
    rim.forEach((p, i) => {
      if (strip && ((i === 1 && k < list.length - 1) || (i === 3 && k > 0))) return;
      const q = rim[(i + 1) % n]!, long = distance(p, q) || 1;
      dress.side(solid, (turn * (q[1] - p[1])) / long, (turn * (p[0] - q[0])) / long, solid.rim[i]!, solid.rim[(i + 1) % n]!);
    });
  });
}
/** Refuses a world whose patterns wouldn't fit the table, before it or a change to it is taken. One without a pattern of its own isn't counted. */
export function checkRows(blocks: readonly Block[]) {
  if (!blocks.some((b) => b.look || ownSkins(b).some((k) => k.pattern))) return;
  if (blocks.reduce((n, b) => n + rowsAtMost(b), 1) <= MOST_ROWS) return;
  const rows = new Rows(MOST_ROWS);
  for (const b of blocks) if (hasOwnSkins(b)) askRows(b, rows);
}
