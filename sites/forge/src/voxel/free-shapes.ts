import type { Point } from "./sketch.js";
import type { Shape, Side, Solid, Spot } from "./shapes.js";
import { readCoat, type Skin } from "./skins.js";

// Pieces that stand by themselves and aren't boxes (world format 59): a block that leans, a wedge, a column, an arch. A piece is a
// few convex bodies. A straight cut takes a part off each of them, so it never needs a net of its own, and nothing but numbers is saved.

export const shapeKinds = ["block", "wedge", "cylinder", "arch"] as const;
export type ShapeKind = (typeof shapeKinds)[number];
/** What a material can be put on. A cylinder's `side` goes all the way round, `in` is what one sees under an arch. */
export const shapeSides = ["side", "top", "bottom", "in", "cut"] as const;
export type ShapeSide = (typeof shapeSides)[number];
export type ShapeSkin = Omit<Skin, "on" | "side"> & { on: ShapeSide };
/** What lies on the side that `way` points to goes. `at` is measured from the middle of the piece in mm, `way` in thousandths. */
export type Slice = { at: Spot; way: Spot };
export type FreeShape = {
  /** Which arithmetic made it. A later one gets a number of its own, so what stands never changes. */
  v: 1;
  kind: ShapeKind;
  /** How it leans, about X and then about Z, in hundredths of a degree. Which way it looks on the plan is the piece's `frame`. */
  lean?: [number, number];
  /** Cylinder and arch: in how many flat pieces the curve is made. */
  sides?: number;
  /** Cylinder: how wide its top is, in percent of its foot. 0 is a cone. */
  taper?: number;
  /** Cylinder: how high the wider foot and head of a column are, and how wide its shaft is in percent. */
  base?: number;
  cap?: number;
  shaft?: number;
  /** Arch: the opening, how much of its height is curve, and whether the wall above is filled up to a rectangle. */
  open?: [number, number];
  crown?: "round" | "pointed" | "flat";
  rise?: number;
  fill?: true;
  cuts?: Slice[];
  skins?: ShapeSkin[];
};
export const MOST_CUTS = 8;
/** What the box of a shape can be, in mm. A room and a wall end at 12 m. */
export const SHAPE_HIGH = 48000;

type Face = { name: ShapeSide; rim: Spot[]; normal: Spot; soft?: Spot[]; lay?: Point[]; inside?: true };
type Body = Face[];
const sub = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Spot, b: Spot): Spot => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Spot): Spot => { const n = Math.hypot(...a) || 1; return [a[0] / n || 0, a[1] / n || 0, a[2] / n || 0]; };
const mix = <T extends number[]>(a: T, b: T, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as T;
/** Neighbors that meet at less than this are one curve in the light. */
const smooth = Math.cos(Math.PI / 6);

type Edge = { name: ShapeSide; inside?: true; soft?: [Point, Point]; lay?: [number, number] };
/** A flat convex outline, X to the right and Y up, pushed from the back of the box to its front. It runs to the left. */
function prism(rim: Point[], edges: Edge[], deep: number): Body {
  const back = -deep / 2, front = deep / 2, out: Body = [
    { name: "side", normal: [0, 0, 1], rim: rim.map(([x, y]) => [x, y, front]) },
    { name: "side", normal: [0, 0, -1], rim: rim.map(([x, y]): Spot => [x, y, back]).reverse() },
  ];
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % rim.length]!, e = edges[i]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 1e-6) return;
    const normal: Spot = [(q[1] - p[1]) / long, (p[0] - q[0]) / long, 0], [a, b] = e.soft ?? [];
    out.push({
      name: e.name, normal, ...(e.inside ? { inside: true } : {}),
      rim: [[...p, front], [...p, back], [...q, back], [...q, front]],
      ...(a && b ? { soft: [[...a, 0], [...a, 0], [...b, 0], [...b, 0]] as Spot[] } : {}),
      ...(e.lay ? { lay: [[front, e.lay[0]], [back, e.lay[0]], [back, e.lay[1]], [front, e.lay[1]]] as Point[] } : {}),
    });
  });
  return out;
}

/** The curve over an opening from its right end to its left one. */
function crown(top: FreeShape["crown"], half: number, spring: number, rise: number, sides: number): Point[] {
  if (top === "flat" || !rise) return [[half, spring + rise], [-half, spring + rise]];
  if (top === "pointed") {
    const n = Math.max(1, Math.round(sides / 2)), right = Array.from({ length: n + 1 }, (_, k): Point => {
      const a = k / n * Math.PI / 3;
      return [half - 2 * half * (1 - Math.cos(a)), spring + rise * Math.sin(a) / Math.sin(Math.PI / 3)];
    });
    right[n] = [0, spring + rise];
    return [...right, ...right.slice(0, -1).reverse().map(([x, y]): Point => [-x, y])];
  }
  // Part of a circle up to a half one, and from there on half an ellipse.
  const r = (half * half + rise * rise) / (2 * rise), from = rise < half ? Math.asin(half / r) : Math.PI / 2;
  return Array.from({ length: sides + 1 }, (_, k): Point => {
    const a = from * (1 - 2 * k / sides);
    return rise < half ? [r * Math.sin(a), spring + rise - r + r * Math.cos(a)] : [half * Math.sin(a), spring + rise * Math.cos(a)];
  });
}
/** The curve's edges, each with the light of its neighbors and its place along the curve. `way`: 1 where the solid lies outside of it. */
function along(points: Point[], name: ShapeSide, way: 1 | -1): Edge[] {
  let far = 0;
  const flat = points.slice(1).map((q, i): Point => { const p = points[i]!, n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [way * (p[1] - q[1]) / n, way * (q[0] - p[0]) / n]; });
  const at = (i: number, own: number): Point => {
    const a = flat[i - 1], b = flat[i], mine = flat[own]!;
    if (!a || !b || a[0] * b[0] + a[1] * b[1] < smooth) return mine;
    const n = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / n, (a[1] + b[1]) / n];
  };
  return flat.map((_, i) => {
    const from = far;
    far += Math.hypot(points[i + 1]![0] - points[i]![0], points[i + 1]![1] - points[i]![1]);
    return { name, soft: [at(i, i), at(i + 1, i)], lay: [from, far] };
  });
}

function archBodies(s: FreeShape, w: number, h: number, d: number): Body[] {
  const [wide, high] = s.open!, low = -h / 2, a = wide / 2, b = w / 2, rise = s.rise ?? 0, spring = low + high - rise;
  const inner = crown(s.crown, a, spring, rise, s.sides!), under = along(inner, "in", 1), out: Body[] = [], within: Edge = { name: "in", inside: true };
  const side: Edge = { name: "side" }, foot: Edge = { name: "bottom" }, top: Edge = { name: "top" }, jamb: Edge = { name: "in" };
  if (s.fill) {
    // Beside the curve a jamb goes on inside the wall.
    const up = spring > low + 1e-6;
    out.push(prism([[a, low], [b, low], [b, h / 2], [a, h / 2], ...(up ? [[a, spring] as Point] : [])], [foot, side, top, within, jamb], d),
      prism([[-b, low], [-a, low], ...(up ? [[-a, spring] as Point] : []), [-a, h / 2], [-b, h / 2]], [foot, ...(up ? [jamb] : []), within, top, side], d));
    for (let i = 0; i + 1 < inner.length; i++) {
      const p = inner[i]!, q = inner[i + 1]!, e = under[i]!;
      if (p[0] - q[0] < 1e-6) continue;
      out.push(prism([q, p, [p[0], h / 2], [q[0], h / 2]], [{ ...e, soft: [e.soft![1], e.soft![0]], lay: [e.lay![1], e.lay![0]] }, within, top, within], d));
    }
    return out;
  }
  const outer = crown(s.crown, b, spring, h / 2 - spring, s.sides!), over = along(outer, "top", -1);
  if (spring > low) out.push(prism([[a, low], [b, low], [b, spring], [a, spring]], [foot, side, within, jamb], d), prism([[-b, low], [-a, low], [-a, spring], [-b, spring]], [foot, jamb, within, side], d));
  for (let i = 0; i + 1 < inner.length; i++) {
    const e = under[i]!, first = !i && spring <= low, last = i + 2 === inner.length && spring <= low;
    out.push(prism([inner[i + 1]!, inner[i]!, outer[i]!, outer[i + 1]!], [{ ...e, soft: [e.soft![1], e.soft![0]], lay: [e.lay![1], e.lay![0]] }, first ? foot : within, over[i]!, last ? foot : within], d));
  }
  return out;
}

function cylinderBodies(s: FreeShape, w: number, h: number, d: number): Body[] {
  const n = s.sides!, raw = Array.from({ length: n }, (_, i): Point => { const a = 2 * Math.PI * (i + .5) / n; return [Math.cos(a), Math.sin(a)]; });
  // Flat sides look straight out of the box, and the widest places touch it.
  const wide = Math.max(...raw.map((p) => Math.abs(p[0]))), deep = Math.max(...raw.map((p) => Math.abs(p[1])));
  const ring = raw.map(([x, z]): Point => [x / wide * w / 2, z / deep * d / 2]), taper = (s.taper ?? 100) / 100, shaft = (s.shaft ?? 75) / 100;
  const far = [0];
  ring.forEach((p, i) => { const q = ring[(i + 1) % n]!; far.push(far[i]! + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const part = (y0: number, y1: number, k0: number, k1: number, shut: [boolean, boolean]): Body => {
    const at = (i: number, k: number, y: number): Spot => [ring[i % n]![0] * k, y, ring[i % n]![1] * k], out: Body = [];
    out.push({ name: "bottom", normal: [0, -1, 0], rim: ring.map((_, i) => at(i, k0, y0)), ...(shut[0] ? { inside: true } : {}) });
    if (k1 > 1e-6) out.push({ name: "top", normal: [0, 1, 0], rim: ring.map((_, i) => at(i, k1, y1)).reverse(), ...(shut[1] ? { inside: true } : {}) });
    const flat = ring.map((_, i) => unit(cross(sub(at(i, k1, y1), at(i, k0, y0)), sub(at(i + 1, k0, y0), at(i, k0, y0)))).map((v) => v || 0) as Spot);
    const soft = (i: number, own: number) => { const a = flat[(i + n - 1) % n]!, b = flat[i % n]!; return dot(a, b) < smooth ? flat[own]! : unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]); };
    ring.forEach((_, i) => {
      const a = soft(i, i), b = soft(i + 1, i), point = k1 <= 1e-6;
      out.push({
        name: "side", normal: flat[i]!, rim: point ? [at(i, k0, y0), at(i + 1, k0, y0), [0, y1, 0]] : [at(i, k0, y0), at(i + 1, k0, y0), at(i + 1, k1, y1), at(i, k1, y1)],
        soft: point ? [a, b, flat[i]!] : [a, b, b, a],
        lay: point ? [[far[i]!, y0], [far[i + 1]!, y0], [(far[i]! + far[i + 1]!) / 2, y1]] : [[far[i]!, y0], [far[i + 1]!, y0], [far[i + 1]!, y1], [far[i]!, y1]],
      });
    });
    return out;
  };
  const low = -h / 2 + (s.base ?? 0), high = h / 2 - (s.cap ?? 0), thin = s.base || s.cap ? shaft : 1;
  // The head of a column is as wide as its foot. Between them the shaft tapers.
  return [
    ...(s.base ? [part(-h / 2, low, 1, 1, [false, false])] : []),
    part(low, high, thin, thin * taper, [!!s.base, !!s.cap]),
    ...(s.cap ? [part(high, h / 2, 1, 1, [false, false])] : []),
  ];
}

function bodiesOf(s: FreeShape, w: number, h: number, d: number): Body[] {
  if (s.kind === "arch") return archBodies(s, w, h, d);
  if (s.kind === "cylinder") return cylinderBodies(s, w, h, d);
  const side: Edge = { name: "side" }, foot: Edge = { name: "bottom" }, top: Edge = { name: "top" }, x = w / 2, y = h / 2;
  // A wedge rises toward +X.
  if (s.kind === "wedge") return [prism([[-x, -y], [x, -y], [x, y]], [foot, side, top], d)];
  return [prism([[-x, -y], [x, -y], [x, y], [-x, y]], [foot, side, top, side], d)];
}

/** What of a convex body lies behind the plane n·p = c. */
function clipped(body: Body, n: Spot, c: number): Body | undefined {
  const off = (p: Spot) => dot(n, p) - c, near = 1e-6, seam: Spot[] = [];
  let took = false, left = false;
  const out: Body = [];
  for (const f of body) {
    const rim: Spot[] = [], soft: Spot[] = [], lay: Point[] = [];
    f.rim.forEach((p, i) => {
      const j = (i + 1) % f.rim.length, q = f.rim[j]!, a = off(p), b = off(q);
      if (a > near) took = true; else { if (a < -near) left = true; else seam.push(p); rim.push(p); if (f.soft) soft.push(f.soft[i]!); if (f.lay) lay.push(f.lay[i]!); }
      if ((a > near && b < -near) || (a < -near && b > near)) {
        const t = a / (a - b), m = mix(p, q, t);
        rim.push(m); seam.push(m);
        if (f.soft) soft.push(unit(mix(f.soft[i]!, f.soft[j]!, t)));
        if (f.lay) lay.push(mix(f.lay[i]!, f.lay[j]!, t));
      }
    });
    if (rim.length > 2) out.push({ ...f, rim, ...(f.soft ? { soft } : {}), ...(f.lay ? { lay } : {}) });
  }
  if (!took) return body;
  if (!left) return;
  const middle = seam.reduce<Spot>((s, p) => [s[0] + p[0] / seam.length, s[1] + p[1] / seam.length, s[2] + p[2] / seam.length], [0, 0, 0]);
  const right = unit(cross(Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0], n)), up = cross(n, right);
  const turn = (p: Spot) => { const v = sub(p, middle); return Math.atan2(dot(v, up), dot(v, right)); };
  const rim = seam.map((p) => ({ p, a: turn(p) })).sort((p, q) => p.a - q.a).map(({ p }) => p).filter((p, i, all) => Math.hypot(...sub(p, all[(i + 1) % all.length]!)) > 1e-4);
  if (rim.length > 2) out.push({ name: "cut", rim, normal: n });
  return out;
}

/** The outline of a few points on the plan, running to the left. */
function hull(points: Point[]): Point[] {
  const all = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) { while (out.length > 1 && turn(out.at(-2)!, out.at(-1)!, p) <= 1e-6) out.pop(); out.push(p); }
    return out.slice(0, -1);
  };
  return [...half(all), ...half(all.reverse())];
}

export type Framed = { x: number; y: number; z: number; w: number; h: number; d: number };
/** The piece in its building's own plan, in mm: what is drawn of it, and what one bumps into. */
export function freeShape(box: Framed, s: FreeShape): Shape {
  const { w, h, d } = box, middle: Spot = [box.x + w / 2, box.y + h / 2, box.z + d / 2];
  let bodies = bodiesOf(s, w, h, d);
  for (const { at, way } of s.cuts ?? []) { const n = unit(way), c = dot(n, at); bodies = bodies.flatMap((b) => { const left = clipped(b, n, c); return left ? [left] : []; }); }
  const [a, b] = (s.lean ?? [0, 0]).map((v) => v * Math.PI / 18000), [ca, sa, cb, sb] = [Math.cos(a!), Math.sin(a!), Math.cos(b!), Math.sin(b!)];
  const turn = ([x, y, z]: Spot): Spot => { const v = ca * y - sa * z; return [cb * x - sb * v || 0, sb * x + cb * v || 0, sa * y + ca * z || 0]; };
  const place = (p: Spot): Spot => { const q = turn(p); return [q[0] + middle[0], q[1] + middle[1], q[2] + middle[2]]; };
  const round = (list: readonly Spot[]) => {
    const lo = [0, 1, 2].map((k) => Math.min(...list.map((p) => p[k]!))), hi = [0, 1, 2].map((k) => Math.max(...list.map((p) => p[k]!)));
    return { x: lo[0]!, y: lo[1]!, z: lo[2]!, w: hi[0]! - lo[0]!, h: hi[1]! - lo[1]!, d: hi[2]! - lo[2]! };
  };
  const sides: Side[] = [], solids: Solid[] = [], every: Spot[] = [];
  for (const body of bodies) {
    const planes: Solid["planes"] = [], spots: Spot[] = [];
    for (const f of body) {
      const rim = f.rim.map(place), normal = turn(f.normal);
      planes.push([...normal, dot(normal, rim[0]!)]);
      spots.push(...rim);
      if (!f.inside) sides.push({ on: f.lay ? "edge" : "face", name: f.name, rim, normal, ...(f.soft ? { soft: f.soft.map(turn) } : {}), ...(f.lay ? { lay: f.lay } : {}) });
    }
    solids.push({ box: round(spots), planes, plan: hull(spots.map((p): Point => [p[0], p[2]])) });
    every.push(...spots);
  }
  return { box: every.length ? round(every) : { ...box, w: 0, h: 0, d: 0 }, sides, solids, free: true };
}

const whole = (n: unknown, min: number, max: number): number => {
  if (!Number.isSafeInteger(n) || (n as number) < min || (n as number) > max) throw Error("That shape is outside the editor limits.");
  return (n as number) || 0;
};
const fields: Record<ShapeKind, readonly string[]> = { block: [], wedge: [], cylinder: ["sides", "taper", "base", "cap", "shaft"], arch: ["sides", "open", "crown", "rise", "fill"] };
const three = (v: unknown, most: number): Spot => {
  if (!Array.isArray(v) || v.length !== 3) throw Error("Invalid cut.");
  return v.map((n) => whole(n, -most, most)) as Spot;
};
/** Checks the numbers of a shape and leaves out what is as usual. */
export function readShape(box: Framed, s: FreeShape | undefined): FreeShape {
  if (!s || typeof s !== "object" || Array.isArray(s)) throw Error("Invalid shape.");
  if (s.v !== 1 || !shapeKinds.includes(s.kind)) throw Error("Unknown shape.");
  if (Object.keys(s).some((k) => !["v", "kind", "lean", "cuts", "skins", ...fields[s.kind]].includes(k))) throw Error("Invalid shape.");
  const out: FreeShape = { v: 1, kind: s.kind };
  if (s.lean !== undefined) {
    if (!Array.isArray(s.lean) || s.lean.length !== 2) throw Error("Invalid angle.");
    const lean = s.lean.map((n) => whole(n, 0, 35999)) as [number, number];
    if (lean[0] || lean[1]) out.lean = lean;
  }
  if (s.kind === "cylinder") {
    out.sides = whole(s.sides, 3, 64);
    const taper = whole(s.taper ?? 100, 0, 100), base = whole(s.base ?? 0, 0, box.h), cap = whole(s.cap ?? 0, 0, box.h), column = base || cap;
    if (taper !== 100) out.taper = taper;
    if (base) out.base = base;
    if (cap) out.cap = cap;
    if (base + cap > box.h - 100) throw Error("Leave some of the shaft between foot and head.");
    if (s.shaft !== undefined && !column) throw Error("Only a column has a shaft.");
    const shaft = whole(s.shaft ?? 75, 20, 100);
    if (column && shaft !== 75) out.shaft = shaft;
  }
  if (s.kind === "arch") {
    out.sides = whole(s.sides, 2, 64);
    if (!Array.isArray(s.open) || s.open.length !== 2) throw Error("An arch needs an opening.");
    out.open = [whole(s.open[0], 100, box.w), whole(s.open[1], 100, box.h)];
    if (box.w - out.open[0] < 100 || box.h - out.open[1] < 50) throw Error("Leave some wall around the opening.");
    if (!["round", "pointed", "flat"].includes(s.crown!)) throw Error("Unknown arch.");
    out.crown = s.crown;
    if (s.crown === "flat" ? s.rise !== undefined : s.rise === undefined) throw Error("Invalid arch.");
    if (s.crown !== "flat") out.rise = whole(s.rise, 50, out.open[1]);
    if (s.fill !== undefined && s.fill !== true) throw Error("Invalid arch.");
    if (s.fill) out.fill = true;
  }
  if (s.cuts !== undefined) {
    if (!Array.isArray(s.cuts) || !s.cuts.length || s.cuts.length > MOST_CUTS) throw Error("Up to " + MOST_CUTS + " cuts a piece.");
    const cuts: Slice[] = [];
    for (const c of s.cuts) {
      if (!c || Object.keys(c).some((k) => k !== "at" && k !== "way")) throw Error("Invalid cut.");
      const cut: Slice = { at: three(c.at, 2 * SHAPE_HIGH), way: three(c.way, 1000) };
      if (Math.hypot(...cut.way) < 500) throw Error("Invalid cut.");
      const before = freeShape(box, { ...out, lean: undefined, cuts }), middle: Spot = [box.x + box.w / 2, box.y + box.h / 2, box.z + box.d / 2], n = unit(cut.way), c0 = dot(n, cut.at);
      let low = Infinity, high = -Infinity;
      for (const { rim } of before.sides) for (const p of rim) { const v = dot(n, sub(p, middle)) - c0; low = Math.min(low, v); high = Math.max(high, v); }
      if (high < 10) throw Error("That cut only grazes the piece. Move it further in.");
      if (low > -10) throw Error("That cut would leave nothing of the piece.");
      cuts.push(cut);
    }
    out.cuts = cuts;
  }
  if (s.skins !== undefined) {
    if (!Array.isArray(s.skins) || !s.skins.length) throw Error("Invalid material of a shape.");
    const list = s.skins.map((k) => {
      if (!k || !shapeSides.includes(k.on)) throw Error("Unknown side of a shape.");
      const { on, ...coat } = k;
      return { on, ...readCoat(coat) } as ShapeSkin;
    });
    if (new Set(list.map((k) => k.on)).size !== list.length) throw Error("One material per side.");
    out.skins = shapeSides.flatMap((on) => list.filter((k) => k.on === on));
  }
  return out;
}
