// A path as long as one likes. One piece of a path holds 24 points and 64 m, in every world that was ever saved. A longer drawing
// becomes several pieces, one after the other, that every Forge reads as ordinary paths. Two neighbours end at the same point with
// the same edges: the last stretch of the one and the first of the other lie on one straight line, equally long on both sides.
// Nobody draws that by hand, so the pieces of one path are found again by it. Nothing about it is written into the world.
import { MAX_KNOTS, distance, fitTrail, knots, lerp, nearest, rail, reshape, sides, smooth, trace, validateSketch, worldPoint, type Ground, type Point } from "./sketch.js";
import { boxOfPath, isPath, piecesOf } from "./frame.js";
export { boxOfPath, isPath, piecesOf };
import { removeBrush } from "./joints.js";
import type { Block, Finish, Studio } from "./studio.js";

/** The most of a line that goes into one piece, in mm. What a piece may measure across is 64 m, its width included. */
export const STRETCH = 62000;
const ACROSS = 64000;
/** Half the straight stretch over a joint. */
const LEAST = 100, MOST = 1000;

const last = <T>(a: T[]) => a[a.length - 1];

/** Every piece of the world with the pieces of one path counted once. */
export function whole(blocks: readonly Block[]): number[][] {
  const seen = new Set<number>(), all: number[][] = [];
  blocks.forEach((_, i) => {
    if (seen.has(i)) return;
    const group = piecesOf(blocks, i);
    group.forEach((j) => seen.add(j));
    all.push(group);
  });
  return all;
}
/** The points of a whole path in the world, without the ones its joints brought, and how high each lies over `y`. */
export function pathLine(blocks: readonly Block[], line: number[], heights: (b: Block) => number[], place = worldPoint) {
  const points: Point[] = [], up: number[] = [];
  line.forEach((i, k) => {
    const b = blocks[i], h = heights(b), pts = knots(b);
    pts.forEach((p, j) => {
      if ((k && j < 2) || (k < line.length - 1 && j >= pts.length - 2)) return;
      points.push(place(b, p));
      up.push(h[j]);
    });
  });
  return { points, heights: up };
}
export type Rules = {
  /** What the pieces are like: width, height, material and plane come from it. */
  like: Block;
  half: number;
  tall: boolean;
  /** The ground to lie on, or none for a level path. */
  ground?: Ground;
  /** How many pieces the world still takes. */
  room: number;
  /** The longest line of one piece. An edit leaves a piece whole that may stay whole. */
  stretch?: number;
  /** Stop where a path of this width can't follow the line at all, instead of beginning a new one there. */
  strict?: boolean;
};
/** The first or the last two points belong to a joint and stay where they are. */
export type Held = { start?: boolean; end?: boolean };
/** `apart`: the last piece begins anew where the one before it ends, without a joint. */
export type Laid = { blocks: Block[]; why?: string; apart?: boolean };

export const noGround = "The path ends here: there is no ground under the rest. Turn off Follow the ground to go on.";
export const noRoom = "The path ends here: this world is full of building pieces.";
const noWay = "The path ends here: the rest doubles back on itself.";
export const likePath = (width: number, y: number, finish: Finish) => trace("path", [[0, 0], [1000, 0]], y, 3000, 200, finish, width);

const plain = (like: Block, points: Point[]) => {
  const b = reshape(like, points);
  delete b.sketch!.grades;
  return b;
};
/** Whether an edge of the path would run backwards: a bend tighter than half its width. */
function folds(width: number, points: Point[]) {
  const line: Point[] = [];
  smooth(points).forEach((p, i, all) => {
    const n = i ? Math.ceil(distance(all[i - 1], p) / 750) : 1;
    for (let k = 1; k < n; k++) line.push(lerp(all[i - 1], p, k / n));
    line.push(p);
  });
  const edges = sides(line, width, false);
  return line.some((p, i) => {
    const next = line[i + 1];
    return !!next && edges[i].some((q, k) => (edges[i + 1][k][0] - q[0]) * (next[0] - p[0]) + (edges[i + 1][k][1] - q[1]) * (next[1] - p[1]) <= 0);
  });
}
/** Points `step` apart along the first `n` of a line, its ends with them. Answers with how many there are. */
function even(from: Float64Array, n: number, to: Float64Array, step: number) {
  let total = 0;
  for (let i = 1; i < n; i++) total += Math.hypot(from[2 * i] - from[2 * i - 2], from[2 * i + 1] - from[2 * i - 1]);
  const count = Math.min(to.length / 2 - 1, Math.max(2, Math.round(total / step)));
  let i = 1, passed = 0, long = Math.hypot(from[2] - from[0], from[3] - from[1]);
  for (let k = 0; k < count; k++) {
    const at = (total * k) / count;
    while (i < n - 1 && passed + long < at) { passed += long; i++; long = Math.hypot(from[2 * i] - from[2 * i - 2], from[2 * i + 1] - from[2 * i - 1]); }
    const t = Math.min(1, (at - passed) / (long || 1));
    for (let c = 0; c < 2; c++) to[2 * k + c] = from[2 * i - 2 + c] + (from[2 * i + c] - from[2 * i - 2 + c]) * t;
  }
  to[2 * count] = from[2 * n - 2]; to[2 * count + 1] = from[2 * n - 1];
  return count + 1;
}
/**
 * As few points as follow this line: close together where it bends, far apart where it is straight, and never a long stretch right
 * beside a short one. Rounding takes a quarter of each, so two unlike ones would make a tight spot of an easy bend.
 */
function sparse(line: Point[], width: number, beside: number, behind: number): Point[] {
  const n = line.length - 1, step = distance(line[0], line[1]) || 1, apart = new Float64Array(n + 1).fill(20 * width);
  for (let i = 1; i < n; i++) {
    const a = line[i - 1], p = line[i], c = line[i + 1], ux = p[0] - a[0], uz = p[1] - a[1], vx = c[0] - p[0], vz = c[1] - p[1];
    apart[i] = Math.min(20 * width, (0.45 * step) / (Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) || 1e-9));
  }
  apart[0] = beside * 1.5; apart[n] = behind * 1.5;
  for (let i = 1; i <= n; i++) apart[i] = Math.min(apart[i], apart[i - 1] + 0.45 * step);
  for (let i = n - 1; i >= 0; i--) apart[i] = Math.min(apart[i], apart[i + 1] + 0.45 * step);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += step / apart[i];
  const count = Math.max(1, Math.ceil(sum)), out = [line[0]];
  for (let i = 0, had = 0; i < n && out.length < count; i++) {
    const more = step / apart[i];
    while (out.length < count && (out.length * sum) / count <= had + more) out.push(lerp(line[i], line[i + 1], ((out.length * sum) / count - had) / more));
    had += more;
  }
  return [...out, line[n]];
}
/**
 * The same line where the path can follow it, and rounder where it is too tight: there it straightens like a wire that springs
 * back, until every bend is as wide as this path needs. The rest stays as it was drawn, and both ends stay where they are.
 */
function rounded(points: Point[], width: number, held: Held, always = false): Point[] {
  if (!always && !folds(width, points)) return points;
  const from = held.start ? 1 : 0, to = points.length - (held.end ? 2 : 1), step = Math.max(width / 5, 80), way = points.slice(from, to + 1);
  if (way.length < 2) return points;
  let total = 0;
  for (let i = 1; i < way.length; i++) total += distance(way[i - 1], way[i]);
  // Beside a joint the line first goes on straight: the point before the first and the one after the last lie on its stretch.
  const beside = (p: Point, joint: Point) => lerp(p, joint, step / (distance(p, joint) || 1));
  const before = held.start ? beside(points[1], points[0]) : undefined, after = held.end ? beside(points[to], points[to + 1]) : undefined;
  let line = new Float64Array(2 * Math.max(way.length, Math.ceil((total * 1.5) / step) + 40)), other = new Float64Array(line.length);
  // First like a wire that springs open. A tangle that has no room for that shrinks away instead, until the rest can be followed.
  for (const [tight, open] of [[0.62, true], [0.8, true], [0.62, false], [0.8, false], [1.2, false]] as const) {
    way.forEach((p, i) => line.set(p, 2 * i));
    let n = even(line, way.length, other, step), rounds = 0;
    [line, other] = [other, line];
    // Beside a joint it always springs: there it can't turn at once.
    const limit = step / (width * tight), near = (2.5 * width) / step;
    for (let bent = true, most = Math.min(400, 100000 / n); bent && n > 3 && rounds < most; rounds++) {
      bent = false;
      if (rounds % 8 === 7) { n = even(line, n, other, step); [line, other] = [other, line]; }
      for (let k = 0; k < n; k++) {
        // Once from the one end, once from the other: no bend is pushed along in front.
        const i = rounds % 2 ? n - 1 - k : k, a = i ? undefined : before, c = i < n - 1 ? undefined : after;
        if ((!i && !a) || (i === n - 1 && !c)) continue;
        const x = line[2 * i], z = line[2 * i + 1], ax = a ? a[0] : line[2 * i - 2], az = a ? a[1] : line[2 * i - 1], cx = c ? c[0] : line[2 * i + 2], cz = c ? c[1] : line[2 * i + 3];
        const ux = x - ax, uz = z - az, vx = cx - x, vz = cz - z, dot = ux * vx + uz * vz;
        if (dot > 0 && Math.abs(ux * vz - uz * vx) <= dot * limit) continue;
        bent = true;
        // The point goes in and its neighbours go out, as with a wire. The ends don't move.
        const inx = ((ax + cx) / 2 - x) * 0.3, inz = ((az + cz) / 2 - z) * 0.3;
        if (i && i < n - 1) { line[2 * i] += inx; line[2 * i + 1] += inz; }
        if (!open && !(before && i < near) && !(after && n - 1 - i < near)) continue;
        if (i > 1) { line[2 * i - 2] -= inx / 2; line[2 * i - 1] -= inz / 2; }
        if (i < n - 2) { line[2 * i + 2] -= inx / 2; line[2 * i + 3] -= inz / 2; }
      }
    }
    const round: Point[] = n < 4 ? [way[0], last(way)] : Array.from({ length: n }, (_, i) => [line[2 * i], line[2 * i + 1]]);
    const out = tidy([...points.slice(0, from), ...sparse(round, width, held.start ? distance(points[0], points[1]) : 20 * width, held.end ? distance(points[to], points[to + 1]) : 20 * width).map((p) => p.map(Math.round) as Point), ...points.slice(to + 1)], held, Math.max(LEAST, width * 0.1));
    if (!folds(width, out)) return out;
  }
  return points;
}
/** One piece through these points, or none where the path can't go that way. */
function piece(points: Point[], { like, half, tall }: Rules): Block | undefined {
  const b = plain(like, points);
  try { validateSketch(b, half, tall); return b; } catch { return; }
}
const crosses = (a: Point, b: Point, c: Point, d: Point) => {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (const i of [0, 1]) if (Math.max(a[i], b[i]) < Math.min(c[i], d[i]) || Math.max(c[i], d[i]) < Math.min(a[i], b[i])) return false;
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
};
/** Where the line has to be cut, as the stretch of the line with the joint on it. Nothing: the rest is one piece. */
function cut(pts: Point[], rules: Rules, held: Held): { from: number; at: Point; reach: Point } | undefined {
  const width = rules.like.sketch!.width!, limit = rules.stretch ?? STRETCH, box = [Infinity, Infinity, -Infinity, -Infinity];
  let run = 0, best: { from: number; a: Point; b: Point; long: number } | undefined, over = false, total = 0;
  for (let i = 1; i < pts.length; i++) total += distance(pts[i - 1], pts[i]);
  // Behind the joint there is room to turn.
  const latest = total - Math.min(total / 4, 4 * width);
  const first = held.start ? 1 : 0, end = pts.length - (held.end ? 2 : 1);
  const grow = (p: Point) => { box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); };
  const wide = (p: Point) => Math.max(Math.max(box[2], p[0]) - Math.min(box[0], p[0]), Math.max(box[3], p[1]) - Math.min(box[1], p[1])) + width + 2 > ACROSS;
  grow(pts[0]);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], long = distance(a, b);
    // A piece may not cross itself, and two may: so the joint comes between the two stretches that meet.
    const crossed = pts.findIndex((p, j) => j < i - 1 && crosses(p, pts[j + 1], a, b));
    if (crossed >= 0) {
      over = true;
      if (best && best.from <= crossed) best = undefined;
      for (let j = Math.max(crossed + 1, first); j < i && !best; j++) best = longest(j, pts[j], pts[j + 1]);
      for (let j = Math.max(crossed + 2, first); j < i; j++) { const c = longest(j, pts[j], pts[j + 1]); if (c.long > best!.long) best = c; }
      break;
    }
    let part = 1;
    if (run + long > limit) part = (limit - run) / long;
    if (wide(lerp(a, b, part))) {
      let lo = 0, hi = part;
      for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; if (wide(lerp(a, b, t))) hi = t; else lo = t; }
      part = lo;
    }
    // Two more points go into a piece with its joint.
    const full = i + 3 > MAX_KNOTS;
    if (full && pts.length > MAX_KNOTS) { over = true; break; }
    if (part < 1) over = true;
    const c = longest(i, a, lerp(a, b, Math.max(0, Math.min(part, (latest - run) / (long || 1)))));
    // The longest stretch of the farther half: long pieces, and a joint where the line is straight.
    if (i >= first && i < end && c.long >= 4 * LEAST && (!best || run + c.long > Math.min(limit, latest) * 0.55 || c.long > best.long) &&
        (!best || run < Math.min(limit, latest) * 0.55 || c.long >= best.long)) best = c;
    if (part < 1) break;
    run += long;
    grow(b);
  }
  if (!over) return;
  if (!best || best.long < 4 * LEAST) return { from: -1, at: pts[0], reach: [0, 0] };
  const { from, a, b, long } = best, step = Math.max(Math.min(MOST, long / 4), width * 0.25), t = Math.max(0.5, 1 - (step + 2 * width) / long), way = lerp([0, 0], [b[0] - a[0], b[1] - a[1]], step / long);
  return { from, at: lerp(a, b, t).map(Math.round) as Point, reach: way.map(Math.round) as Point };
}
const longest = (from: number, a: Point, b: Point) => ({ from, a, b, long: distance(a, b) });
/** Points too close to one another, or to a joint's straight stretch, go. The ends stay. */
function tidy(points: Point[], held: Held, gap: number) {
  const first = held.start ? 2 : 1, fixed = held.end ? 2 : 1, out = points.slice(0, first), tail = points.slice(points.length - fixed);
  for (const p of points.slice(first, points.length - fixed)) if (distance(last(out), p) >= gap && distance(p, tail[0]) >= gap) out.push(p);
  while (out.length > first && distance(last(out), tail[0]) < gap) out.pop();
  return [...out, ...tail];
}
/**
 * Right behind a joint the hand's tremble shows: a point a little beside the way on would swing the path out and straight back again.
 * It goes, if the path without it stays as near to it as the hand can tell.
 */
function calm(points: Point[], width: number) {
  const out = [...points], turn = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  while (out.length > 4) {
    const [at, on, p, next] = out, long = distance(on, next);
    if (turn(at, on, p) * turn(on, p, next) >= 0 || distance(on, p) > 3 * width || Math.abs(turn(on, p, next)) > (long * width) / 2) break;
    out.splice(2, 1);
  }
  return out;
}
/** Without the last points that lie this near, but never without its first `keep`. */
function clearing(points: Point[], keep: number, at: Point, near: number) {
  let n = points.length;
  while (n > keep && distance(points[n - 1], at) < near) n--;
  return points.slice(0, n);
}
const lie = (b: Block, ground?: Ground) => {
  if (ground) fitTrail(b, ground);
  return b.sketch!.grades;
};
const stands = (b: Block, { tall }: Rules) => (v: number) => Number.isFinite(v) && b.y + v >= (tall ? -128000 : -8000) && b.y + b.h + v <= (tall ? 384000 : 24000);

/** The pieces for a line through these points. What can't go on ends there and says why: the part before it is kept. */
export function layPath(points: Point[], rules: Rules, held: Held = {}): Laid {
  const width = rules.like.sketch!.width!, blocks: Block[] = [];
  // Nothing of a path lies outside the map.
  const rim = rules.half - width / 2 - 2, inside = rules.like.frame ? points : points.map((p) => p.map((v) => Math.max(-rim, Math.min(rim, v))) as Point);
  let rest = rounded(tidy(inside, held, LEAST), width, held), start = held.start, again = false, apart = false;
  const stop = (why: string): Laid => { level(blocks); return { blocks, why, apart }; };
  const good = (b: Block) => !(lie(b, rules.ground)?.some((v) => !stands(b, rules)(v)));
  for (let guard = 0; guard < 4096; guard++) {
    if (rest.length < 2 || (rest.length === 2 && distance(rest[0], rest[1]) < LEAST)) { if (blocks.length) break; return stop(noWay); }
    if (blocks.length >= rules.room) return stop(noRoom);
    const joint = cut(rest, rules, { start, end: held.end });
    if (joint?.from === -1) {
      // No straight stretch long enough for a joint: one point less makes one.
      const i = start ? 2 : 1;
      if (rest.length - i <= (held.end ? 2 : 1)) return stop(noWay);
      rest.splice(i, 1);
      continue;
    }
    // Its straight stretch may be longer than the part of the line it was put on. Points beside it would kink the path.
    const clear = joint && Math.hypot(...joint.reach) * 1.8, pts = joint ? [...clearing(rest.slice(0, joint.from + 1), start ? 2 : 1, joint.at, clear!), [joint.at[0] - joint.reach[0], joint.at[1] - joint.reach[1]] as Point, joint.at] : rest;
    const b = piece(tidy(pts, { start, end: joint ? true : held.end }, LEAST), rules);
    if (!b) {
      if (!again) { again = true; rest = rounded(rest, width, { start, end: held.end }, true); continue; }
      again = false;
      if (rules.strict || held.end) return stop(noWay);
      // As far as one piece goes, and from there a new one. It has no joint to keep to, so it can turn on the spot.
      let short: Block | undefined, n = Math.min(rest.length, MAX_KNOTS);
      for (; !short && n >= (start ? 3 : 2); n--) short = piece(tidy(rest.slice(0, n), { start }, LEAST), rules);
      if (short && good(short)) blocks.push(short);
      else if (short) return stop(noGround);
      rest = short ? [last(knots(short)), ...rest.slice(n + 1)] : [rest[0], ...rest.slice(2)];
      while (rest.length > 1 && distance(rest[0], rest[1]) < LEAST) rest.splice(1, 1);
      start = false;
      apart = true;
      continue;
    }
    again = false;
    const grades = lie(b, rules.ground), bad = grades?.findIndex((v) => !stands(b, rules)(v)) ?? -1;
    if (bad >= 0) {
      const short = before(b, bad, rules);
      if (short) blocks.push(short);
      return stop(noGround);
    }
    blocks.push(b);
    if (!joint) break;
    apart = false;
    const on: Point = [joint.at[0] + joint.reach[0], joint.at[1] + joint.reach[1]];
    rest = tidy([joint.at, on, ...clearing(rest.slice(joint.from + 1).reverse(), held.end ? 2 : 1, joint.at, clear!).reverse()], { start: true, end: held.end }, Math.max(LEAST, width * 0.05));
    if (!held.end) rest = calm(rest, width);
    start = true;
  }
  level(blocks);
  return { blocks, apart };
}
/** The piece as far as the ground carries it. */
function before(b: Block, bad: number, rules: Rules) {
  for (let i = bad - 1; i > 0; i = Math.floor(i / 2)) {
    const line = rail(b).slice(0, i + 1), end = last(line).map(Math.round) as Point, pts = knots(b), kept: Point[] = [pts[0]];
    for (const p of pts.slice(1)) {
      let at = 0;
      const all = rail(b);
      all.forEach((q, j) => { if (distance(p, q) < distance(p, all[at])) at = j; });
      if (at >= i || distance(p, end) < LEAST * 4) break;
      kept.push(p);
    }
    const next = distance(last(kept), end) >= LEAST ? piece([...kept, end], rules) : undefined;
    if (!next) continue;
    if (lie(next, rules.ground)?.every(stands(next, rules)) ?? true) return next;
  }
}
/** Both edges of a joint at one height, whatever a rounded millimetre did to the place they were measured at. */
function level(blocks: Block[]) {
  for (let i = 1; i < blocks.length; i++) {
    const a = blocks[i - 1].sketch!, b = blocks[i].sketch!, h = a.grades ? last(a.grades) : 0;
    if (!b.grades && !h) continue;
    b.grades ??= rail(blocks[i]).map(() => 0);
    b.grades[0] = h;
    if (b.grades.every((v) => !v)) delete b.grades;
  }
}

/** Lays the pieces of one path on the ground again, or level. */
export function refit(s: Studio, line: number[], ground?: Ground) {
  const next = line.map((i) => {
    const b: Block = { ...s.blocks[i], sketch: { ...s.blocks[i].sketch! } };
    delete b.sketch!.grades;
    lie(b, ground);
    return b;
  });
  level(next);
  next.forEach((b, k) => (s.blocks[line[k]] = b));
}
/** The same change on every piece of the path that this one belongs to. */
export function each(s: Studio, index: number, edit: (b: Block) => void) {
  for (const i of piecesOf(s.blocks, index)) edit(s.blocks[i]);
}
/** New points or a new width for one piece. What no longer fits into it goes on in more of them, and its joints stay where they are. */
export function relay(blocks: readonly Block[], index: number, like: Block, points: Point[], rules: Omit<Rules, "like">): Laid {
  const line = piecesOf(blocks, index), k = line.indexOf(index);
  return layPath(points, { ...rules, like, stretch: Infinity, strict: true }, { start: k > 0, end: k < line.length - 1 });
}
/** Puts what `relay` made in the piece's place. The others go to the end of the list, where nothing else counts on a number. */
export function put(s: Studio, index: number, laid: Block[]) {
  s.blocks[index] = laid[0];
  s.blocks.push(...laid.slice(1));
}
/** Lays the whole path anew through these points, in the plane of its first piece. For a line that no longer goes piece by piece. */
function anew(s: Studio, line: number[], like: Block, points: Point[], rules: Omit<Rules, "like">) {
  const { blocks, why } = layPath(points, { ...rules, like });
  if (why || !blocks.length) throw Error(why ?? noWay);
  blocks.slice(0, line.length).forEach((b, k) => (s.blocks[line[k]] = b));
  s.blocks.push(...blocks.slice(line.length));
  // Wider bends are shorter, so it can take fewer pieces.
  for (const i of line.slice(blocks.length).sort((a, b) => b - a)) removeBrush(s, i);
  return s.blocks.indexOf(blocks[0]);
}
const wide = (width: number) => { if (!(width >= 400 && width <= 6000)) throw Error("Path width must be 0.4–6 m."); };
/** A path of another width. A bend that is too tight for it gets rounder. Answers with where the path stands in the list now. */
export function widen(s: Studio, index: number, width: number, rules: Omit<Rules, "like">): number {
  wide(width);
  const line = piecesOf(s.blocks, index), graded = line.some((i) => s.blocks[i].sketch!.grades);
  const made = line.map((i) => { const b = s.blocks[i]; return relay(s.blocks, i, reshape(b, knots(b), width), knots(b), { ...rules, ground: undefined }); });
  if (made.some((laid) => laid.why || !laid.blocks.length)) {
    const first = s.blocks[line[0]];
    index = anew(s, line, reshape(first, knots(first), width), pathLine(s.blocks, line, () => [], (_, p) => p).points, rules);
  } else made.forEach((laid, k) => put(s, line[k], laid.blocks));
  if (rules.ground || graded) refit(s, piecesOf(s.blocks, index), rules.ground);
  return index;
}
/** Heights along one line, taken over by the pieces that stand for it now: each cross section gets the height at its share of the way. */
function carry(old: Block, grades: number[], laid: Block[]) {
  const along = (line: Point[], from = 0) => line.map((p, i) => (from += i ? distance(line[i - 1], p) : 0));
  const was = along(rail(old)), rails = laid.map(rail), same = laid.length === 1 && rails[0].length === was.length;
  const total = rails.reduce((n, r) => n + last(along(r)), 0);
  let from = 0;
  laid.forEach((b, k) => {
    const at = along(rails[k], from);
    from = last(at);
    b.sketch!.grades = same ? grades : at.map((d) => {
      const to = (d / total) * last(was);
      let i = 1;
      while (i < was.length - 1 && was[i] < to) i++;
      const t = Math.min(1, Math.max(0, (to - was[i - 1]) / (was[i] - was[i - 1])));
      return Math.round(grades[i - 1] + (grades[i] - grades[i - 1]) * t) || 0;
    });
  });
}
/** The path bigger or smaller round its middle. */
export function scalePath(s: Studio, index: number, by: number, rules: Omit<Rules, "like">) {
  const line = piecesOf(s.blocks, index), old = line.map((i) => s.blocks[i]), box = boxOfPath(s.blocks, line), x = box.x + box.w / 2, z = box.z + box.d / 2;
  const at = ([a, b]: Point): Point => [Math.round(x + (a - x) * by), Math.round(z + (b - z) * by)];
  const width = Math.round(old[0].sketch!.width! * by);
  wide(width);
  // Both sides of a joint take the same step from it.
  const steps = old.slice(1).map((b) => {
    const [a, c] = b.sketch!.points, d: Point = [(c[0] - a[0]) * by, (c[1] - a[1]) * by], long = Math.hypot(...d), k = Math.max(1, (LEAST + 1) / long);
    return [Math.round(d[0] * k), Math.round(d[1] * k)] as Point;
  });
  const made = old.map((b, k) => {
    const pts = knots(b).map(at), n = pts.length, a = steps[k - 1], c = steps[k];
    if (a) pts[1] = [pts[0][0] + a[0], pts[0][1] + a[1]];
    if (c) pts[n - 2] = [pts[n - 1][0] - c[0], pts[n - 1][1] - c[1]];
    const like = reshape(b, knots(b), width);
    like.h = Math.round(b.h * by);
    like.thickness = Math.min(500, Math.max(100, Math.round(b.thickness * by)));
    const laid = layPath(pts, { ...rules, ground: undefined, like, stretch: Infinity, strict: true }, { start: !!a, end: !!c });
    if (laid.why || !laid.blocks.length) throw Error("The path can't be made that size.");
    return laid.blocks;
  });
  made.forEach((laid, k) => {
    const { grades } = old[k].sketch!;
    if (grades) carry(old[k], grades.map((h) => Math.round(h * by) || 0), laid);
    put(s, line[k], laid);
  });
  if (old.some((b) => b.sketch!.grades) && rules.ground) refit(s, piecesOf(s.blocks, line[0]), rules.ground);
}

/** An end of a path that stands already, where a new drawing can go on: `on` lies straight beyond it, as a joint needs it. */
export type End = { /** The piece there, as it is once the drawing goes on from it. */ block: Block; index: number; at: Point; on: Point; /** Where its line begins, not where it ends. */ first: boolean; /** Its height over the piece's own. */ height: number; line: number[] };
/** The end nearest to this place, if one lies within `reach` and about as high as `top`. Turned paths have a plane of their own and are left out. */
export function endNear(blocks: readonly Block[], place: Point, top: number, reach: number, fits: (b: Block) => boolean = () => true): End | undefined {
  let best: End | undefined;
  for (const line of whole(blocks)) for (const first of [true, false]) {
    const index = first ? line[0] : last(line), block = blocks[index];
    if (!isPath(block) || block.frame || !fits(block)) continue;
    const pts = knots(block), at = first ? pts[0] : last(pts), far = distance(at, place), { grades } = block.sketch!, height = grades ? (first ? grades[0] : last(grades)) : 0;
    if (far > reach || Math.abs(block.y + block.h + height - top) > reach + 1000 || (best && far >= distance(best.at, place))) continue;
    best = { block, index, at, on: at, first, height, line };
  }
  return best && readied(best);
}
/** A joint is as long on both sides. After a long straight stretch the drawing couldn't turn for as long, so the piece gets a point close to its end. */
function readied(end: End): End {
  const { block, first } = end, pts = knots(block), n = pts.length, i = first ? 1 : n - 2, long = distance(end.at, pts[i]);
  const step = Math.max(Math.min(MOST, long / 4), block.sketch!.width! * 0.25), mirror = (p: Point): Point => [2 * end.at[0] - p[0], 2 * end.at[1] - p[1]];
  if (n < MAX_KNOTS && long > step * 2 && step >= LEAST) {
    const close = lerp(end.at, pts[i], step / long).map(Math.round) as Point, next = plain(block, first ? [end.at, close, ...pts.slice(1)] : [...pts.slice(0, -1), close, end.at]);
    if (!folds(block.sketch!.width!, knots(next))) {
      if (block.sketch!.grades) carry(block, block.sketch!.grades, [next]);
      return { ...end, block: next, on: mirror(close) };
    }
  }
  return { ...end, on: mirror(pts[i]) };
}
/** The same pieces, each drawn from its other end. */
const turnedRound = (blocks: Block[]) => blocks.map((b) => {
  const next = plain(b, knots(b).reverse()), { grades } = b.sketch!;
  if (grades) next.sketch!.grades = [...grades].reverse();
  return next;
});

/** A path while it is drawn: what lies behind the hand stays as it is, and only the last piece is worked out again. */
export class PathPen {
  done: Block[] = [];
  /** The last piece, still following the hand. */
  tail: Block[] = [];
  why = "";
  private joint?: { at: Point; on: Point };
  /** Where the hand was when the path last reached it. */
  private at?: Point;
  /** The end of another path that this drawing goes on from. */
  from?: End;
  reset(from?: End) { this.at = undefined; this.done = []; this.tail = []; this.why = ""; this.from = from; this.to = undefined; this.joint = from && { at: from.at, on: from.on }; }
  /** Gives up the end it began at once the hand clearly goes the other way, back over that path: it's a path of its own then. */
  turns(hand: Point, width: number) {
    const { from } = this;
    if (!from || this.done.length || distance(hand, from.at) < width) return;
    const [x, z] = [from.on[0] - from.at[0], from.on[1] - from.at[1]], u = hand[0] - from.at[0], v = hand[1] - from.at[1];
    if (distance(hand, from.at) < 3 * width && x * u + z * v < -0.35 * Math.hypot(x, z) * Math.hypot(u, v)) this.reset();
  }
  /** What goes into the world: every line in the direction of the path it goes on from. */
  get finished() { return this.from?.first || this.to?.first === false ? turnedRound(this.blocks) : this.blocks; }
  /** The end of another path that it was let go at. */
  to?: End;
  /** The hand let go at another path's end: the drawing meets it there, if the path can go that way. */
  meet(to: End, points: Point[], rules: Rules) {
    const { from, joint } = this, width = rules.like.sketch!.width!;
    // Both ends would need a line in the other direction.
    if (from && from.first === to.first) return false;
    if (from && from.line.includes(to.line[0])) return false;
    const pts = joint ? [joint.at, joint.on, ...points.slice(1).filter((p) => distance(p, joint.at) > distance(joint.at, joint.on) + width / 4)] : points;
    // `on` lies straight beyond the other end, which is where this line comes from.
    const near = distance(to.at, to.on) * 1.8 + width / 4, laid = layPath([...clearing(pts, joint ? 2 : 1, to.at, near), to.on, to.at], { ...rules, strict: true, room: rules.room - this.done.length }, { start: !!joint, end: true });
    if (laid.why || !laid.blocks.length || laid.apart) return false;
    this.tail = laid.blocks;
    // Heights are kept over the piece's own, and the pieces of one path have that in common.
    for (const b of this.blocks) if (b.y !== to.block.y) {
      const up = b.y - to.block.y, grades = (b.sketch!.grades ?? rail(b).map(() => 0)).map((v) => v + up);
      b.y = to.block.y;
      if (grades.some((v) => v)) b.sketch!.grades = grades; else delete b.sketch!.grades;
    }
    this.why = "";
    this.to = to;
    this.ends(rules);
    return true;
  }
  /** Both edges at the height of what the path goes on from. */
  private ends({ ground }: Rules) {
    const all = this.blocks, set = (b: Block, i: number, h: number) => {
      if (!b.sketch!.grades && !h) return;
      const grades = (b.sketch!.grades ??= rail(b).map(() => 0));
      grades[i < 0 ? grades.length - 1 : i] = h;
      if (grades.every((v) => !v)) delete b.sketch!.grades;
    };
    if (!all.length) return;
    // A level path goes on at the height of the one before it.
    if (!ground && this.from?.height) for (const b of this.tail) b.sketch!.grades = rail(b).map(() => this.from!.height);
    if (this.from) set(all[0], 0, this.from.height);
    if (this.to) set(last(all), -1, this.to.height);
  }
  get blocks() { return [...this.done, ...this.tail]; }
  /** How long the line is so far, in mm. */
  get long() { return this.blocks.reduce((n, b) => knots(b).reduce((m, p, i, all) => m + (i ? distance(all[i - 1], p) : 0), n), 0); }
  /**
   * `points`: the line since the last joint, rounded and thinned. Answers with the place the hand's own points before it are
   * no longer needed from, when a piece was finished. `done`: the hand let go here.
   */
  lay(points: Point[], rules: Rules, done = false): Point | undefined {
    const { joint } = this, width = rules.like.sketch!.width!, gap = Math.max(LEAST, width * 0.25), hand = last(points);
    let pts = points;
    if (joint) {
      // The hand's line goes on from the joint. Points beside its straight stretch would make a kink.
      const reach = distance(joint.at, joint.on);
      const on = points.slice(1).filter((p, i, all) => i === all.length - 1 || distance(p, joint.at) > reach + gap);
      if (!on.length || distance(last(on), joint.on) < LEAST) return;
      pts = calm([joint.at, joint.on, ...on], width);
    }
    const lay = (strict: boolean) => layPath(pts, { ...rules, strict, room: rules.room - this.done.length }, { start: !!joint });
    let laid = lay(true);
    // Just turning, the hand often makes room for a rounder bend a moment later. If it doesn't, the path begins anew there.
    if (laid.why === noWay) {
      if (!done && this.at && distance(this.at, hand) < 2 * width) return;
      laid = lay(false);
    }
    this.why = laid.why ?? "";
    // What was drawn is never taken back because the hand went where the path can't follow.
    if (laid.blocks.length) this.tail = laid.blocks;
    if (joint && this.tail[0] && this.done.length) level([last(this.done), this.tail[0]]);
    this.ends(rules);
    this.at = hand;
    if (this.tail.length < 2 || laid.why) return;
    // With some way behind the joint the piece before it gets as long as it can be.
    if (this.tail.length === 2 && !laid.apart && rail(this.tail[1]).reduce((n, p, i, all) => n + (i ? distance(all[i - 1], p) : 0), 0) < 7 * width) return;
    this.done.push(...this.tail.slice(0, -1));
    this.tail = this.tail.slice(-1);
    const [at, on] = knots(this.tail[0]);
    this.joint = laid.apart ? undefined : { at, on };
    return at;
  }
}
