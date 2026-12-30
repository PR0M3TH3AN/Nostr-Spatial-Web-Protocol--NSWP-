import type { Point } from "./sketch.js";

// What stands in a room and isn't a box: the wall around an arch, a round hole, a slanted outline. Numbers only. Drawing,
// walking, shots, plants and light all read the same shape from here, so nobody bumps into air under an arch.

export type Spot = [number, number, number];
export type Box = { x: number; y: number; z: number; w: number; h: number; d: number };
/** One flat side as it is drawn. An edge follows the outline: it brings smooth normals and its place along the curve. */
export type Side = { on: "face" | "edge"; rim: Spot[]; normal: Spot; soft?: Spot[]; lay?: Point[]; /** Which side of a free shape it is (free-shapes.ts). */ name?: string };
/** One convex piece of it: its planes as [nx, ny, nz, c], inside where n·p <= c, and its outline on the plan. */
export type Solid = { box: Box; plan: Point[]; planes: [number, number, number, number][] };
/** `flush`: it fills the wall around a hole, level with it, so it casts no shade on that wall. */
export type Shape = { box: Box; sides: Side[]; solids: Solid[]; flush?: true; /** It stands by itself, and may lean any way. */ free?: true };

/** An outline on a face, with the curve each of its edges belongs to (0: a straight line). */
export type Rim = { points: Point[]; curve: number[] };

const round = Math.round;
/** The points of an arc from a to c that rises `bow` to the right of the way from one to the other. Without its two ends. */
export function arc([ax, ay]: Point, [cx, cy]: Point, bow: number, sides: number): Point[] {
  const dx = cx - ax, dy = cy - ay, long = Math.hypot(dx, dy), r = (long * long / 4 + bow * bow) / (2 * bow);
  const half = Math.asin(Math.max(-1, Math.min(1, long / 2 / r))), out: Point[] = [];
  for (let i = 1; i < sides; i++) {
    const a = half * (2 * i / sides - 1), along = r * Math.sin(a) + long / 2, off = r * Math.cos(a) - r + bow;
    out.push([round(ax + (along * dx + off * dy) / long), round(ay + (along * dy - off * dx) / long)]);
  }
  return out;
}

export type Top = "round" | "pointed" | "circle" | "flat";
/** How many pieces a curve is drawn in: a whole circle twice those of the half circle over a door, so both are equally round. */
export const curvePieces = (top: Top) => (top === "circle" ? 48 : 24);
/**
 * An arch, a circle or a rectangle in the box [u, v] to [u + w, v + h]. `rise` is how much of the height is curve. A round top
 * is part of a circle up to a half one, and from there on half an ellipse. A pointed one is the arch of two equal arcs,
 * stretched to its rise.
 */
export function topped([u, v]: Point, [w, h]: Point, top: Top, rise: number, sides: number): Rim {
  const points: Point[] = [], curve: number[] = [], put = (p: Point, c: number) => {
    const q = points.at(-1);
    if (q && q[0] === p[0] && q[1] === p[1]) curve[curve.length - 1] = c;
    else { points.push(p); curve.push(c); }
  };
  const spring = v + h - rise, middle = u + w / 2;
  if (top === "circle") {
    for (let i = 0; i < sides; i++) {
      const a = 2 * Math.PI * i / sides - Math.PI / 2;
      put([round(middle + w / 2 * Math.cos(a)), round(v + h / 2 + h / 2 * Math.sin(a))], 1);
    }
  } else {
    put([u, v], 0); put([u + w, v], 0);
    if (top === "flat") { put([u + w, v + h], 0); put([u, v + h], 0); }
    else {
      put([u + w, spring], 1);
      const half = Math.max(1, round(sides / 2));
      if (top === "pointed") {
        const side = (k: number) => { const a = k / half * Math.PI / 3; return [w / 2 - w * (1 - Math.cos(a)), rise * Math.sin(a) / Math.sin(Math.PI / 3)] as Point; };
        for (let k = 1; k < half; k++) { const [x, y] = side(k); put([round(middle + x), round(spring + y)], 1); }
        put([round(middle), v + h], 2);
        for (let k = half - 1; k > 0; k--) { const [x, y] = side(k); put([round(middle - x), round(spring + y)], 2); }
      } else if (rise <= w / 2) for (const p of arc([u + w, spring], [u, spring], rise, sides)) put(p, 1);
      else for (let k = 1; k < sides; k++) { const a = Math.PI * k / sides; put([round(middle + w / 2 * Math.cos(a)), round(spring + rise * Math.sin(a))], 1); }
      put([u, spring], 0);
    }
  }
  const first = points[0]!, last = points.at(-1)!;
  if (first[0] === last[0] && first[1] === last[1]) { points.pop(); curve.pop(); }
  return { points, curve };
}

/** Twice the area, more than 0 where the outline runs to the left. */
export const turning = (points: readonly Point[]) => points.reduce((s, [x, y], i) => { const q = points[(i + 1) % points.length]!; return s + x * q[1] - y * q[0]; }, 0);
export function bounds(points: readonly Point[]): [Point, Point] {
  const u = points.map((p) => p[0]), v = points.map((p) => p[1]);
  return [[Math.min(...u), Math.min(...v)], [Math.max(...u), Math.max(...v)]];
}

/** Where a point of a face lies in the piece's plan: along it, up it, and `d` into the room. */
export type Place = (u: number, v: number, d: number) => Spot;
const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const boxOf = (spots: readonly Spot[]): Box => {
  const lo = [0, 1, 2].map((k) => Math.min(...spots.map((p) => p[k]!))), hi = [0, 1, 2].map((k) => Math.max(...spots.map((p) => p[k]!)));
  return { x: lo[0]!, y: lo[1]!, z: lo[2]!, w: hi[0]! - lo[0]!, h: hi[1]! - lo[1]!, d: hi[2]! - lo[2]! };
};

/** Corners below this many degrees are smooth in the light. A curve with few sides shows its sides. */
const smooth = Math.cos(Math.PI / 6);

/**
 * The outline pushed through a wall, from `from` to `to`. `around`: what the wall keeps of the outline's box, so the outline is
 * the hole in it. Otherwise the outline itself is solid. `faces` says which of the two flat sides can be seen, first at `from`.
 */
export function pushed({ points, curve }: Rim, place: Place, from: number, to: number, around: boolean, faces: [boolean, boolean], open: (a: Point, b: Point) => boolean = () => true): Shape {
  const [[u0, v0], [u1, v1]] = bounds(points), sides: Side[] = [], solids: Solid[] = [], n = points.length;
  const origin = place(0, 0, 0), ways = [minus(place(1, 0, 0), origin), minus(place(0, 1, 0), origin), minus(place(0, 0, 1), origin)] as const;
  const way = (u: number, v: number, d: number): Spot => [0, 1, 2].map((k) => (u * ways[0][k]! + v * ways[1][k]! + d * ways[2][k]!) || 0) as Spot;
  const us = [...new Set(points.map((p) => p[0]))].sort((a, b) => a - b);
  for (let i = 1; i < us.length; i++) {
    const a = us[i - 1]!, c = us[i]!, lines: Point[] = [];
    points.forEach((p, k) => {
      const q = points[(k + 1) % n]!, [l, r] = p[0] < q[0] ? [p, q] : [q, p];
      if (l[0] > a || r[0] < c) return;
      const at = (u: number) => l[1] + (r[1] - l[1]) * (u - l[0]) / (r[0] - l[0]);
      lines.push([at(a), at(c)]);
    });
    lines.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
    if (around) { lines.unshift([v0, v0]); lines.push([v1, v1]); }
    for (let k = 0; k + 1 < lines.length; k += 2) {
      const low = lines[k]!, high = lines[k + 1]!;
      if (high[0] - low[0] < 1e-6 && high[1] - low[1] < 1e-6) continue;
      const flat: Point[] = [[a, low[0]], [c, low[1]], [c, high[1]], [a, high[0]]];
      const rim = flat.filter((p, j) => { const q = flat[(j + 1) % 4]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
      const spots = [from, to].flatMap((d) => rim.map(([u, v]) => place(u, v, d))), planes: Solid["planes"] = [];
      const plane = (nm: Spot, p: Spot) => planes.push([...nm, nm[0] * p[0] + nm[1] * p[1] + nm[2] * p[2]]);
      ([[from, -1], [to, 1]] as const).forEach(([d, s], j) => {
        const normal = way(0, 0, s);
        plane(normal, place(a, low[0], d));
        if (faces[j]) sides.push({ on: "face", rim: rim.map(([u, v]) => place(u, v, d)), normal });
      });
      rim.forEach((p, j) => {
        const q = rim[(j + 1) % rim.length]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]);
        plane(way((q[1] - p[1]) / long, (p[0] - q[0]) / long, 0), place(...p, from));
      });
      const box = boxOf(spots), corners = ways[2][1] ? rim.map(([u, v]) => place(u, v, from)) : [[box.x, 0, box.z], [box.x + box.w, 0, box.z], [box.x + box.w, 0, box.z + box.d], [box.x, 0, box.z + box.d]] as Spot[];
      solids.push({ box, planes, plan: corners.map((p): Point => [p[0], p[2]]) });
    }
  }
  // Away from the solid: out of the outline, or into it where the outline is the hole.
  const out = Math.sign(turning(points)) * (around ? -1 : 1), far = [0];
  const normals = points.map((p, i): Point => {
    const q = points[(i + 1) % n]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    far.push(far[i]! + long);
    return [out * (q[1] - p[1]) / long, out * (p[0] - q[0]) / long];
  });
  const corner = (i: number, own: number): Spot => {
    const a = normals[(i + n - 1) % n]!, b = normals[i % n]!, mine = normals[own]!;
    if (!(curve[(i + n - 1) % n] || curve[i % n]) || a[0] * b[0] + a[1] * b[1] < smooth) return way(mine[0], mine[1], 0);
    const long = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return way((a[0] + b[0]) / long, (a[1] + b[1]) / long, 0);
  };
  points.forEach((p, i) => {
    const q = points[(i + 1) % n]!, line = [u0, u1].some((u) => p[0] === u && q[0] === u) || [v0, v1].some((v) => p[1] === v && q[1] === v);
    // Where the hole ends at its box, the wall beside it is a box and shows its own side.
    if (around && line || !open(p, q)) return;
    const a = corner(i, i), b = corner(i + 1, i);
    sides.push({
      on: "edge", normal: way(...normals[i]!, 0), rim: [place(...p, from), place(...q, from), place(...q, to), place(...p, to)],
      soft: [a, b, b, a], lay: [[from, far[i]!], [from, far[i + 1]!], [to, far[i + 1]!], [to, far[i]!]],
    });
  });
  return { box: boxOf([from, to].flatMap((d) => [place(u0, v0, d), place(u1, v1, d)])), sides, solids, ...(around ? { flush: true } : {}) };
}

/** A frame `wide` broad that follows the curve of an outline on its outside, from `from` to `to`. */
export function band({ points, curve }: Rim, place: Place, from: number, to: number, wide: number): Shape {
  const n = points.length, left = Math.sign(turning(points)), whole = curve.every(Boolean), first = curve.findIndex(Boolean);
  const run = points.filter((_, i) => curve[i] || curve[(i + n - 1) % n]).length, along = Array.from({ length: whole ? n + 1 : run }, (_, k) => (first + k) % n);
  const way = (i: number): Point => { const p = points[i]!, q = points[(i + 1) % n]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]); return [left * (q[1] - p[1]) / long, left * (p[0] - q[0]) / long]; };
  const outer = along.map((i, k): Point => {
    const a = way(!whole && !k ? i : (i + n - 1) % n), b = way(!whole && k === along.length - 1 ? (i + n - 1) % n : i), x = a[0] + b[0], y = a[1] + b[1], long = Math.max(.5, (x * x + y * y) / 2);
    return [round(points[i]![0] + wide * x / long), round(points[i]![1] + wide * y / long)];
  });
  const half = whole ? Math.ceil(along.length / 2) : along.length, parts: Shape[] = [];
  for (let a = 0; a < along.length - 1; a += half - 1) {
    const b = Math.min(along.length, a + half), inner = along.slice(a, b).map((i) => points[i]!), rest = outer.slice(a, b).reverse();
    const rim: Rim = { points: [...inner, ...rest], curve: [...inner.map((_, i) => Number(i < inner.length - 1)), ...rest.map((_, i) => 2 * Number(i < rest.length - 1))] };
    parts.push(pushed(rim, place, from, to, false, [true, true], (p, q) => !whole || inner.includes(p) === inner.includes(q)));
  }
  return { box: boxOf(parts.flatMap(({ box: b }) => [[b.x, b.y, b.z], [b.x + b.w, b.y + b.h, b.z + b.d]] as Spot[])), sides: parts.flatMap((p) => p.sides), solids: parts.flatMap((p) => p.solids) };
}

/** The same shape in other units: a piece is written in mm, and walked in metres. */
export function scaled(s: Shape, k: number): Shape {
  const spot = (p: Spot): Spot => [p[0] * k, p[1] * k, p[2] * k], point = (p: Point): Point => [p[0] * k, p[1] * k];
  const box = (b: Box): Box => ({ x: b.x * k, y: b.y * k, z: b.z * k, w: b.w * k, h: b.h * k, d: b.d * k });
  return {
    ...(s.flush ? { flush: true } : {}), box: box(s.box), sides: s.sides.map((f) => ({ ...f, rim: f.rim.map(spot), ...(f.lay ? { lay: f.lay.map(point) } : {}) })),
    solids: s.solids.map((f) => ({ box: box(f.box), plan: f.plan.map(point), planes: f.planes.map(([x, y, z, c]) => [x, y, z, c * k]) })),
  };
}

/** The nearest place of a convex outline on the plan, and how far away it is. */
function nearest(plan: readonly Point[], x: number, z: number): { x: number; z: number; off: number } {
  let sign = 0, inside = true, best = Infinity, at: Point = [x, z];
  plan.forEach((a, i) => {
    const b = plan[(i + 1) % plan.length]!, dx = b[0] - a[0], dz = b[1] - a[1], turn = dx * (z - a[1]) - dz * (x - a[0]);
    if (turn) { if (sign && Math.sign(turn) !== sign) inside = false; sign ||= Math.sign(turn); }
    const long = dx * dx + dz * dz, t = long ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / long)) : 0;
    const p: Point = [a[0] + t * dx, a[1] + t * dz], off = Math.hypot(p[0] - x, p[1] - z);
    if (off < best) { best = off; at = p; }
  });
  return inside ? { x, z, off: 0 } : { x: at[0], z: at[1], off: best };
}
/** How low and how high it is solid over a place of its plan, and how level its top is there (1: flat). */
function column({ planes }: Solid, x: number, z: number) {
  let low = -Infinity, high = Infinity, level = 1;
  for (const [nx, ny, nz, c] of planes) {
    if (Math.abs(ny) < 1e-9) continue;
    const y = (c - nx * x - nz * z) / ny;
    if (ny < 0) low = Math.max(low, y); else if (y < high) { high = y; level = ny; }
  }
  return { low, high, level };
}
/** Slopes up to 45 degrees are walked on. Anything steeper is a wall. */
const walkable = Math.SQRT1_2 - 1e-6;

/** The highest top under a foot, between `base` and `from`. */
export function underfoot(s: Shape, x: number, z: number, from: number, base: number, foot: number) {
  for (const p of s.solids) {
    if (!close(p.box, x, z, foot)) continue;
    const at = nearest(p.plan, x, z);
    if (at.off >= foot) continue;
    const { high, level } = column(p, at.x, at.z);
    if (level >= walkable && high <= from && high > base) base = high;
  }
  return base;
}
const close = (b: Box, x: number, z: number, r: number) => x + r > b.x && x - r < b.x + b.w && z + r > b.z && z - r < b.z + b.d;
const eight = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)] as const);
/** Whether somebody `foot` wide who reaches from `low` to `high` would stand in it. A slope one can walk on counts under the middle only. */
export function inWay(s: Shape, x: number, z: number, low: number, high: number, foot: number) {
  return s.solids.some((p) => {
    if (p.box.y >= high || p.box.y + p.box.h <= low || !close(p.box, x, z, foot)) return false;
    const at = nearest(p.plan, x, z);
    if (at.off >= foot) return false;
    const hits = (u: number, v: number, slopes = true) => { const c = column(p, u, v); return c.low < high && c.high > low && (slopes || c.level > 1 - 1e-6 || c.level < walkable); };
    return hits(at.x, at.z) || eight.some(([c, d]) => { const u = x + c * foot * .999, v = z + d * foot * .999; return !nearest(p.plan, u, v).off && hits(u, v, false); });
  });
}
/** Whether a ball touches it. Near a corner it may say yes a little early. */
export const touches = (s: Shape, [x, y, z]: Spot, r: number) => s.solids.some((p) => p.planes.every(([a, b, c, d]) => a * x + b * y + c * z - d <= r));
/** Where a ray enters it, by its distance in lengths of `way`, and the way out of the side it meets. */
export function struck(s: Shape, o: Spot, way: Spot): { t: number; normal: Spot } | undefined {
  let best: { t: number; normal: Spot } | undefined;
  for (const p of s.solids) {
    let near = 0, far = Infinity, normal: Spot | undefined;
    for (const [a, b, c, d] of p.planes) {
      const by = a * way[0] + b * way[1] + c * way[2], off = d - a * o[0] - b * o[1] - c * o[2];
      if (Math.abs(by) < 1e-12) { if (off < 0) near = Infinity; }
      else if (by < 0) { if (off / by > near) { near = off / by; normal = [a, b, c]; } }
      else far = Math.min(far, off / by);
    }
    if (normal && near <= far && !(best && best.t <= near)) best = { t: near, normal };
  }
  return best;
}
/** Upright boxes on a grid over one convex piece. A large piece gets coarser ones, so there are never more than 20 to a side. */
function columns(p: Solid, step: number): Box[] {
  const { box } = p, level = p.planes.every((n) => n.slice(0, 3).filter((v) => Math.abs(v!) > 1e-9).length === 1);
  if (level) return [box];
  const nx = Math.min(20, Math.max(1, Math.ceil(box.w / step))), nz = Math.min(20, Math.max(1, Math.ceil(box.d / step))), w = box.w / nx, d = box.d / nz, out: Box[] = [];
  let last: (Box | undefined)[] = [];
  for (let i = 0; i < nx; i++) {
    const here: (Box | undefined)[] = [];
    let under: Box | undefined;
    for (let j = 0; j < nz; j++) {
      const x = box.x + (i + .5) * w, z = box.z + (j + .5) * d, { low, high } = nearest(p.plan, x, z).off ? { low: 0, high: 0 } : column(p, x, z), same = (b?: Box) => !!b && Math.abs(b.y - low) < 1 && Math.abs(b.h - high + low) < 1;
      if (!(high > low)) { under = undefined; continue; }
      if (same(under)) { under!.d += d; continue; }
      under = { x: box.x + i * w, y: low, z: box.z + j * d, w, h: high - low, d };
      here.push(under);
    }
    for (const b of here) {
      const before = last.find((c) => c && c.z === b!.z && Math.abs(c.d - b!.d) < 1 && Math.abs(c.y - b!.y) < 1 && Math.abs(c.h - b!.h) < 1);
      if (before) { before.w += w; here[here.indexOf(b)] = before; } else out.push(b!);
    }
    last = here;
  }
  return out;
}
/**
 * Upright boxes that follow it to within a step, for the readers that take only boxes and need no more than that: contact
 * shade, the coarse room light, cables. Never for walking, shots or drawing.
 */
export function chips(s: Shape, step: number): Box[] {
  if (s.free) return s.solids.flatMap((p) => columns(p, step));
  // A piece in the floor or ceiling has a slanted outline, one in a wall slanted tops. All are slices of one shape, cut the same way.
  let long: "x" | "z" | undefined;
  for (const { plan, planes } of s.solids) {
    const steep = planes.find(([, y]) => Math.abs(y) > 1e-9 && Math.abs(y) < 1 - 1e-9);
    if (steep) long = Math.abs(steep[0]) > Math.abs(steep[2]) ? "x" : "z";
    else if (plan.some((p, i) => { const q = plan[(i + 1) % plan.length]!; return p[0] !== q[0] && p[1] !== q[1]; }))
      long = plan.some((p, i) => p[0] === plan[(i + 1) % plan.length]![0]) ? "x" : "z";
    if (long) break;
  }
  if (!long) return s.solids.map(({ box }) => box);
  const [size, cross, deep, k, j] = long === "x" ? ["w", "z", "d", 0, 1] as const : ["d", "x", "w", 1, 0] as const;
  const n = Math.max(1, Math.ceil(s.box[size] / step)), wide = s.box[size] / n, out: Box[] = [];
  let last: Box[] = [];
  for (let i = 0; i < n; i++) {
    const from = s.box[long] + i * wide, middle = from + wide * .4999, here: Box[] = [];
    for (const solid of s.solids) {
      if (middle < solid.box[long] || middle >= solid.box[long] + solid.box[size]) continue;
      const on: number[] = [];
      solid.plan.forEach((p, m) => { const q = solid.plan[(m + 1) % solid.plan.length]!; if ((p[k] - middle) * (q[k] - middle) <= 0 && p[k] !== q[k]) on.push(p[j] + (q[j] - p[j]) * (middle - p[k]) / (q[k] - p[k])); });
      const a = Math.min(...on), b = Math.max(...on), { low, high } = long === "x" ? column(solid, middle, (a + b) / 2) : column(solid, (a + b) / 2, middle);
      if (!(high > low && b > a)) continue;
      const before = last.find((c) => c.y === low && c.h === high - low && c[cross] === a && c[deep] === b - a);
      if (before) { before[size] += wide; here.push(before); }
      else { const c = { ...solid.box, [long]: from, [size]: wide, [cross]: a, [deep]: b - a, y: low, h: high - low }; here.push(c); out.push(c); }
    }
    last = here;
  }
  return out;
}
