import { Euler, Quaternion, Vector3 } from "three";
import { MOST_CUTS, type FreeShape, type ShapeKind, type ShapeSide, type ShapeSkin } from "./free-shapes.js";
import { radians, shifted, toPlan } from "./frame.js";
import type { Spot } from "./shapes.js";
import type { Block, Studio } from "./studio.js";

// What one can do to a piece that stands by itself. The tools at a desk and in a headset and the agents' commands all go through here.

const whole = (n: number) => Math.round(n) || 0;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const isShape = (b: Block): b is Block & { shape: FreeShape } => b.type === "shape" && !!b.shape;

/** The middle of a piece in the world, in mm. */
export function middleOf(b: Block) {
  const c = toPlan(b.frame, b.x + b.w / 2, b.z + b.d / 2);
  return new Vector3(c.x, b.y + b.h / 2, c.z);
}
/** How a piece stands: leaned about X, then about Z, then turned as its plan is. */
export function standing(b: Block) {
  const [a, c] = b.shape?.lean ?? [0, 0];
  return new Quaternion().setFromEuler(new Euler(a * Math.PI / 18000, b.frame ? -radians(b.frame) : 0, c * Math.PI / 18000, "YZX"));
}
/** The same piece standing like `q` with its middle at `c`. */
export function stand<B extends Block>(b: B, q: Quaternion, c = middleOf(b)): B {
  const e = new Euler().setFromQuaternion(q, "YZX"), turn = (r: number) => ((whole(r * 18000 / Math.PI) % 36000) + 36000) % 36000;
  const angle = turn(-e.y), lean: [number, number] = [turn(e.x), turn(e.z)], next = { ...b, x: whole(c.x - b.w / 2), y: whole(c.y - b.h / 2), z: whole(c.z - b.d / 2) };
  delete next.frame;
  if (angle) next.frame = { angle, x: whole(c.x), z: whole(c.z) };
  if (b.shape) {
    const shape = { ...b.shape };
    delete shape.lean;
    if (lean[0] || lean[1]) shape.lean = lean;
    next.shape = shape;
  }
  return next;
}
/** Turns a shape about a line through its middle. `degrees` as three.js counts them. */
export const turnShape = (b: Block, about: Vector3, degrees: number) => stand(b, new Quaternion().setFromAxisAngle(about, degrees * Math.PI / 180).multiply(standing(b)));

type Size = Pick<Block, "w" | "h" | "d">;
/** In how many pieces a new arch is made: none turns by more than 6° or is longer than 15 cm, as far as 64 go. */
function archSides(s: FreeShape, { w, h }: Size) {
  const [wide, high] = s.open!, rise = s.rise ?? 0;
  if (s.crown === "flat" || !rise) return 2;
  const pieces = (half: number, up: number) => {
    // A pointed one is two arcs of 60°, each stretched to its rise.
    if (s.crown === "pointed") { const across = 2 * half, tall = up / Math.sin(Math.PI / 3); return 2 * need(Math.PI / 3, across, tall); }
    return up < half ? need(2 * Math.asin(2 * half * up / (half * half + up * up)), (half * half + up * up) / (2 * up)) : need(Math.PI, half, up);
  };
  const need = (angle: number, a: number, b = a) => Math.max(angle * Math.max(a / b, b / a) / (Math.PI / 30), angle * Math.max(a, b) / 150);
  const n = Math.max(pieces(wide / 2, rise), s.fill ? 0 : pieces(w / 2, h - high + rise));
  return clamp(2 * Math.ceil(n / 2 - 1e-6), 4, 64);
}
/** A new cylinder's corners stand no more than 3 mm off a true circle. By fours it meets all four sides of its box alike. */
function cylinderSides({ w, d }: Size) {
  const r = Math.max(w, d) / 2;
  return clamp(4 * Math.ceil(Math.PI / Math.acos(r / (r + 3)) / 4), 24, 64);
}
const roundSides = (s: FreeShape, size: Size) => (s.kind === "arch" ? archSides(s, size) : s.kind === "cylinder" ? cylinderSides(size) : undefined);
/** A curve that is as round as it began stays so in another size. A number that somebody picked stays. */
export const asRound = (was: Block, now: Block): Block => {
  const a = was.shape, b = now.shape;
  return a?.sides && b?.kind === a.kind && a.sides === b.sides && a.sides === roundSides(a, was) ? { ...now, shape: { ...b, sides: roundSides(b, now)! } } : now;
};

/** The numbers a new shape starts with, for a box of this size. */
export function firstShape(kind: ShapeKind, { w, h, d }: Size): FreeShape {
  if (kind === "cylinder") return { v: 1, kind, sides: cylinderSides({ w, h, d }) };
  if (kind !== "arch") return { v: 1, kind };
  const wall = clamp(Math.round(Math.min(w, h) * .15 / 50) * 50, 100, 500), open: [number, number] = [Math.max(100, w - 2 * wall), Math.max(100, h - wall)];
  const s: FreeShape = { v: 1, kind, sides: 2, open, crown: "round", rise: clamp(whole(open[0] / 2), 50, open[1]), fill: true };
  return { ...s, sides: archSides(s, { w, h, d }) };
}
/** A footprint that was drawn from `from` to `to` becomes a shape. An arch spans its long side, and a wedge rises the way it was drawn. */
export function drawnShape(b: Block, kind: ShapeKind, from: readonly number[], to: readonly number[]): Block {
  const across = b.d > b.w, c = middleOf(b), way = across ? to[2]! - from[2]! : to[0]! - from[0]!;
  const quarter = kind === "arch" ? (across ? 90 : 0) : kind === "wedge" ? (across ? (way < 0 ? 90 : 270) : way < 0 ? 180 : 0) : 0;
  const next = { ...b, type: "shape" as const, ...(quarter % 180 ? { w: b.d, d: b.w } : {}) };
  next.shape = firstShape(kind, next);
  return quarter ? stand(next, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), quarter * Math.PI / 180).multiply(standing(b)), c) : stand(next, standing(b), c);
}

/** How high the curve of an arch is at its roundest: a half circle, or two equal arcs that meet in a point. */
export const roundest = (s: FreeShape) => Math.max(50, Math.min(s.open![1], Math.round(s.open![0] * (s.crown === "pointed" ? Math.sqrt(3) / 2 : .5))));
/** What the numbers of a shape become when its box changes: walls beside an opening stay as thick, and a cut goes along with the box. */
function fitted(s: FreeShape, was: Pick<Block, "w" | "h" | "d">, now: Pick<Block, "w" | "h" | "d">): FreeShape {
  const out = { ...s };
  if (s.kind === "arch") {
    const [wide, high] = s.open!, open: [number, number] = [clamp(wide + now.w - was.w, 100, Math.max(100, now.w - 100)), clamp(high + now.h - was.h, 100, Math.max(100, now.h - 50))];
    out.open = open;
    if (s.rise !== undefined) out.rise = clamp(whole(s.rise * open[0] / wide), 50, open[1]);
  }
  if (s.base || s.cap) {
    const most = Math.max(0, now.h - 100), all = (s.base ?? 0) + (s.cap ?? 0), k = Math.min(1, most / all);
    if (s.base) out.base = Math.floor(s.base * k);
    if (s.cap) out.cap = Math.floor(s.cap * k);
  }
  if (s.cuts) {
    const k = [now.w / was.w, now.h / was.h, now.d / was.d];
    out.cuts = s.cuts.map(({ at, way }) => {
      const n = way.map((v, i) => v / k[i]!), long = Math.hypot(...n);
      return { at: at.map((v, i) => whole(v * k[i]!)) as Spot, way: n.map((v) => whole(v / long * 1000)) as Spot };
    });
  }
  return out;
}
/** Another size. `hold` is the spot of the box that stays where it is, from -1 to 1 along each of its own sides. */
export function sizeShape(b: Block, size: Partial<Pick<Block, "w" | "h" | "d">>, hold: Spot = [0, -1, 0]): Block {
  if (!isShape(b)) return b;
  const now = { w: size.w ?? b.w, h: size.h ?? b.h, d: size.d ?? b.d }, q = standing(b);
  const off = new Vector3(hold[0] * (b.w - now.w) / 2, hold[1] * (b.h - now.h) / 2, hold[2] * (b.d - now.d) / 2).applyQuaternion(q);
  return stand(asRound(b, { ...b, ...now, shape: fitted(b.shape, b, now) }), q, middleOf(b).add(off));
}
/** Puts the foot of a shape on a face: `at` in mm in the world, `normal` out of it. It turns no further than it has to. */
export function layOn(b: Block, at: Vector3, normal: Vector3): Block {
  const up = new Vector3(0, 1, 0), n = normal.clone().normalize(), yaw = new Quaternion().setFromAxisAngle(up, b.frame ? -radians(b.frame) : 0);
  // Upside down there is no shortest way. Over its long side it is.
  const tip = n.y < -.9999 ? new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI) : new Quaternion().setFromUnitVectors(up, n);
  return stand(b, tip.multiply(yaw), at.clone().addScaledVector(n, b.h / 2));
}
/** Cuts a shape straight through. What lies on the side that `way` points to goes. Both in the world, `at` in mm. */
export function cutShape(b: Block, at: Vector3, way: Vector3): Block {
  if (!isShape(b)) throw Error("Only shapes can be cut for now.");
  if ((b.shape.cuts?.length ?? 0) >= MOST_CUTS) throw Error("Up to " + MOST_CUTS + " cuts a piece.");
  const back = standing(b).invert(), p = at.clone().sub(middleOf(b)).applyQuaternion(back), n = way.clone().normalize().applyQuaternion(back).multiplyScalar(1000);
  return { ...b, shape: { ...b.shape, cuts: [...(b.shape.cuts ?? []), { at: [whole(p.x), whole(p.y), whole(p.z)], way: [whole(n.x), whole(n.y), whole(n.z)] }] } };
}
/** The last cut keeps the other side, or is taken back. */
export function changeCut(b: Block, what: "other" | "remove"): Block {
  const cuts = b.shape?.cuts;
  if (!cuts?.length) return b;
  const last = cuts.at(-1)!, shape = { ...b.shape!, cuts: [...cuts.slice(0, -1), ...(what === "other" ? [{ at: last.at, way: last.way.map((v) => -v || 0) as Spot }] : [])] };
  if (!shape.cuts.length) delete (shape as FreeShape).cuts;
  return { ...b, shape };
}
/** A material on one side of a shape. Undefined: as the piece itself. */
export function coatShape(b: Block, on: ShapeSide, coat?: Omit<ShapeSkin, "on">): Block {
  const skins = [...(b.shape!.skins ?? []).filter((k) => k.on !== on), ...(coat ? [{ ...coat, on }] : [])], shape = { ...b.shape!, skins };
  if (!skins.length) delete (shape as FreeShape).skins;
  return { ...b, shape };
}
/** Which piece it is and where, so that another one in its place is no copy. */
export const placeOf = (i: number, p: Block) => [i, p.x, p.y, p.z].join();
/** Stands a second one beside a piece. It has no doors in common with anything. */
export function copyPiece(s: Studio, index: number, by: { x?: number; y?: number; z?: number }) {
  const b = structuredClone(s.blocks[index]!), x = by.x ?? 0, z = by.z ?? 0;
  if (b.type === "room" && s.joints?.some((pair) => pair.includes(index))) throw Error("Rooms with a shared door can't be copied one by one yet.");
  if (b.sketch?.width) throw Error("A path can't be copied yet.");
  s.blocks.push({ ...shifted(b, x, z), y: b.y + (by.y ?? 0),
    ...(b.base ? { base: Math.max(0, b.base + (by.y ?? 0)) } : {}) });
  return s.blocks.length - 1;
}
