import { isRound, leastRise, leastRound, rimOf, span, straight, type CutSkin, type FaceCut, type OutlineCut, type RoundCut } from "./face-cuts.js";
import { curvePieces, turning } from "./shapes.js";
import type { Point } from "./sketch.js";

/** What a hand can take hold of on a chosen shape, in mm on its face. */
export type Dot = { at: Point; does: "corner" | "bend" | "left" | "right" | "top" | "bottom" | "curve"; i: number };
export type ArchTop = "round" | "pointed" | "flat";

/** The curve of an arch that is a whole half circle, or its pointed likeness, as far as the height allows. */
export const fullRise = (top: ArchTop, w: number, h: number) => Math.max(leastRise, Math.min(h, Math.round(w * (top === "pointed" ? .866 : .5))));
/** An arch in the box between two points. */
export function archIn(on: FaceCut["on"], a: Point, b: Point, top: ArchTop, depth: number): RoundCut {
  const at: Point = [Math.min(a[0], b[0]), Math.min(a[1], b[1])], size: Point = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
  return { on, kind: "arch", at, size, sides: curvePieces(top), depth, v: 1, top, rise: fullRise(top, ...size) };
}
/** A true circle that starts at `a` and reaches as far as the longer way to `b`, inside the ranges along the face and up it. */
export function circleIn(on: FaceCut["on"], a: Point, b: Point, depth: number, within: [Point, Point]): RoundCut {
  const back = [b[0] < a[0], b[1] < a[1]], room = within.map(([lo, hi], k) => (back[k] ? a[k]! - lo : hi - a[k]!));
  const side = Math.min(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])), ...room);
  return { on, kind: "circle", at: [back[0] ? a[0] - side : a[0], back[1] ? a[1] - side : a[1]], size: [side, side], sides: curvePieces("circle"), depth, v: 1 };
}
/** An arch with another top. A whole curve stays a whole one. */
export function withTop(c: RoundCut, top: ArchTop): RoundCut {
  return { ...c, top, rise: fullRise(top, ...c.size) };
}
const isWhole = (c: RoundCut) => c.kind === "arch" && c.rise === fullRise(c.top!, ...c.size);
function sized(c: RoundCut, at: Point, size: Point): RoundCut {
  if (c.kind === "circle") return { ...c, at, size };
  return { ...c, at, size, rise: isWhole(c) ? fullRise(c.top!, ...size) : Math.min(c.rise!, size[1]) };
}

const isRectangle = (c: FaceCut) => !isRound(c) && c.points.length === 4 && straight(c);
/** The middle of an edge, and one step outward from it. */
function edge(points: readonly Point[], i: number) {
  const p = points[i]!, q = points[(i + 1) % points.length]!, dx = q[0] - p[0], dy = q[1] - p[1], long = Math.hypot(dx, dy) || 1, way = Math.sign(turning(points)) || 1;
  return { middle: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as Point, out: [way * dy / long, -way * dx / long] as Point, long };
}
export function dotsOf(c: FaceCut): Dot[] {
  if (isRound(c)) {
    const [u, v] = c.at, [w, h] = c.size, middle = u + w / 2, arch = c.kind === "arch", spring = v + h - (arch ? c.rise! : h / 2), side = arch ? v + (h - (c.top === "flat" ? 0 : c.rise!)) / 2 : spring;
    return [{ at: [middle, v + h], does: "top", i: 0 }, { at: [u, side], does: "left", i: 0 }, { at: [u + w, side], does: "right", i: 0 },
      ...(arch && c.top !== "flat" ? [{ at: [middle, spring] as Point, does: "curve" as const, i: 0 }] : []),
      ...(!arch || v > 0 ? [{ at: [middle, v] as Point, does: "bottom" as const, i: 0 }] : [])];
  }
  const corners = c.points.map((at, i): Dot => ({ at, does: "corner", i }));
  // A rectangle stays one: its corners size it. Any other outline bends at the middle of an edge.
  return isRectangle(c) ? corners : [...corners, ...c.points.map((_, i): Dot => {
    const { middle, out } = edge(c.points, i), bow = c.bends?.find((b) => b[0] === i)?.[1] ?? 0;
    return { at: [middle[0] + out[0] * bow, middle[1] + out[1] * bow], does: "bend", i };
  })];
}

/** Only as much of `v` 1 as the shape needs, so that a plain outline is written as it always was. */
export function tidy(c: FaceCut): FaceCut {
  if (isRound(c)) return c;
  const { on, points, depth, skins } = c, bends = c.bends?.filter((b) => b[1]).sort((a, b) => a[0] - b[0]);
  const next: OutlineCut = { on, points, depth };
  if (!bends?.length && !skins && straight(next)) return next;
  // In the reader's own order, so that both can be compared as text.
  return { ...next, v: 1, ...(bends?.length ? { bends } : {}), ...(skins ? { skins } : {}) };
}
const held = (bends: OutlineCut["bends"], points: readonly Point[]) => bends?.map(([i, bow]): [number, number] => {
  const most = Math.floor(edge(points, i).long / 2);
  return [i, Math.max(-most, Math.min(most, bow))];
});

/** The shape after one of its dots was brought to `p`. `even` keeps a circle round. */
export function dragDot(c: FaceCut, dot: Pick<Dot, "does" | "i">, p: Point, even = false): FaceCut {
  if (isRound(c)) {
    let [u, v] = c.at, [w, h] = c.size;
    const right = u + w, top = v + h;
    if (dot.does === "curve") return { ...c, rise: Math.max(leastRise, Math.min(h, top - p[1])) };
    if (dot.does === "left") { u = Math.min(p[0], right - leastRound); w = right - u; }
    if (dot.does === "right") w = Math.max(leastRound, p[0] - u);
    if (dot.does === "top") h = Math.max(leastRound, p[1] - v);
    if (dot.does === "bottom") { v = Math.min(p[1], top - leastRound); h = top - v; }
    if (even && c.kind === "circle") {
      const wide = dot.does === "left" || dot.does === "right", side = wide ? w : h;
      if (wide) v += (h - side) / 2; else u += (w - side) / 2;
      return sized(c, [Math.round(u), Math.round(v)], [side, side]);
    }
    return sized(c, [u, v], [w, h]);
  }
  if (dot.does === "bend") {
    const { middle, out, long } = edge(c.points, dot.i), bow = (p[0] - middle[0]) * out[0] + (p[1] - middle[1]) * out[1], most = Math.floor(long / 2);
    const rest = c.bends?.filter((b) => b[0] !== dot.i) ?? [], next = Math.abs(bow) < 40 ? 0 : Math.max(-most, Math.min(most, Math.round(bow / 10) * 10));
    return tidy({ ...c, bends: [...rest, [dot.i, next]] });
  }
  const from = c.points[dot.i]!, same = isRectangle(c);
  const points = c.points.map((q, i): Point => i === dot.i ? p : same ? [q[0] === from[0] ? p[0] : q[0], q[1] === from[1] ? p[1] : q[1]] : q);
  return tidy({ ...c, points, ...(c.bends ? { bends: held(c.bends, points)! } : {}) });
}

/** A hand's line with only the corners it needs: nothing of it lies further than `off` from them. */
export function simplified(line: readonly Point[], off: number): Point[] {
  if (line.length < 3) return [...line];
  const a = line[0]!, b = line.at(-1)!, dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let most = 0, at = 0;
  line.forEach((p, i) => {
    const d = long < 1 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / long;
    if (d > most) { most = d; at = i; }
  });
  return most <= off ? [a, b] : [...simplified(line.slice(0, at + 1), off).slice(0, -1), ...simplified(line.slice(at), off)];
}
/** Corners without those that lie on a straight line between their neighbors, or on top of one. */
export function cornersOf(points: readonly Point[], closed = true): Point[] {
  const out = [...points];
  for (let i = 0; out.length > 2 && i < out.length;) {
    if (!closed && (!i || i === out.length - 1)) { i++; continue; }
    const p = out[(i + out.length - 1) % out.length]!, q = out[i]!, r = out[(i + 1) % out.length]!;
    if ((q[0] - p[0]) * (r[1] - q[1]) === (q[1] - p[1]) * (r[0] - q[0])) { out.splice(i, 1); i = Math.max(0, i - 1); } else i++;
  }
  return out;
}
/** `p` seen from `a` straight along the face, up it or at 45 degrees, whichever is nearest. */
export function squared(a: Point, p: Point): Point {
  const dx = p[0] - a[0], dy = p[1] - a[1], x = Math.abs(dx), y = Math.abs(dy);
  if (y < x * .414) return [p[0], a[1]];
  if (x < y * .414) return [a[0], p[1]];
  const long = Math.round((x + y) / 2);
  return [a[0] + Math.sign(dx) * long, a[1] + Math.sign(dy) * long];
}

/** How high an arch is at `u`, from its foot. */
function under(c: RoundCut, u: number) {
  const { points } = rimOf(c);
  let top = 0;
  points.forEach(([x, y], i) => {
    const [X, Y] = points[(i + 1) % points.length]!;
    if (Math.min(x, X) <= u && u <= Math.max(x, X)) top = Math.max(top, x === X ? Math.max(y, Y) : y + (Y - y) * (u - x) / (X - x));
  });
  return top - c.at[1];
}
function variance(list: readonly number[]) {
  const mean = list.reduce((s, y) => s + y, 0) / list.length;
  return list.reduce((s, y) => s + (y - mean) ** 2, 0) / list.length;
}
/** The arch that somebody meant who drew one in steps or by hand, or nothing. Only on a wall, standing on one level foot. */
export function meantArch(c: FaceCut): RoundCut | undefined {
  if (isRound(c) || c.on === "floor" || c.on === "ceiling" || c.points.length < 8) return;
  const { points } = rimOf(c), [u, v, U, V] = span(c), w = U - u, h = V - v;
  if (w < 500 || h < 500 || !points.some((p) => p[0] === u && p[1] === v) || !points.some((p) => p[0] === U && p[1] === v)) return;
  // How high the drawn hole is, in 40 places across it. One that isn't open from its foot up is no arch.
  const places = Array.from({ length: 40 }, (_, i) => u + (i + .5) * w / 40), drawn: number[] = [];
  for (const x of places) {
    const hits = points.flatMap((p, i) => {
      const q = points[(i + 1) % points.length]!;
      return (p[0] <= x) === (q[0] <= x) ? [] : [p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])];
    });
    if (hits.length !== 2 || Math.min(...hits) > v + 1) return;
    drawn.push(Math.max(...hits) - v);
  }
  // Both shoulders have to climb, in two steps at least.
  const steps = (from: number, to: number) => new Set(drawn.slice(from, to).map((y) => Math.round(y / 20))).size;
  if (steps(0, 20) < 3 || steps(20, 40) < 3) return;
  const spread = Math.sqrt(variance(drawn));
  const limit = Math.min(Math.max(160, w * .07), spread * .6);
  const tried = (top: "round" | "pointed", rise: number) => {
    const arch: RoundCut = { on: c.on, kind: "arch", at: [u, v], size: [w, h], sides: curvePieces(top), depth: c.depth, v: 1, top, rise, ...(c.skins ? { skins: c.skins } : {}) };
    // Steps lie within the arch that was meant, or around it, by about half a step everywhere. Only what differs beyond that counts.
    return { arch, off: Math.sqrt(variance(places.map((x, i) => under(arch, x) - drawn[i]!))) * (top === "pointed" ? 1.25 : 1) };
  };
  // Most people who draw steps mean a whole half circle. Where that doesn't fit, the nearest curve is taken,
  // a pointed one only if it is clearly nearer.
  const whole = tried("round", fullRise("round", w, h));
  let best = whole;
  if (whole.off > limit) for (const top of ["round", "pointed"] as const) for (let rise = 100; rise <= h; rise += 50) {
    const next = tried(top, rise);
    if (next.off < best.off) best = next;
  }
  return best.off > limit ? undefined : best.arch;
}

/** A shape with this material on its front or on the inner sides, or without one of its own there. */
export function coated(c: FaceCut, on: CutSkin["on"], skin?: Omit<CutSkin, "on">): FaceCut {
  const skins = [...(c.skins?.filter((k) => k.on !== on) ?? []), ...(skin ? [{ ...skin, on }] : [])].sort((a, b) => (a.on < b.on ? -1 : 1)), { skins: _, ...rest } = c;
  return tidy(skins.length ? { ...rest, skins } as FaceCut : rest as FaceCut);
}
