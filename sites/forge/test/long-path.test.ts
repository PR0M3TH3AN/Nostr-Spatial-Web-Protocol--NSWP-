import { expect, it } from "vitest";
import { pathControls } from "../src/path-drawing.js";
import { distance, knots, rail, sides, worldPoint, type Point } from "../src/voxel/sketch.js";
import { boxOfPath, layPath, likePath, noGround, noRoom, PathPen, piecesOf, refit, scalePath, whole, widen, type Rules } from "../src/voxel/long-path.js";
import { rotate, translate } from "../src/voxel/frame.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";

const width = 3000, m = 1000;
const rules = (more: Partial<Rules> = {}): Rules => ({ like: likePath(width, 4000, "orange"), half: 320000, tall: true, room: 256, ...more });
const straight: Point[] = [[-250 * m, 10 * m], [250 * m, 10 * m]];
/** 5 m to each side, every 20 m. */
const winding = (long = 300) => Array.from({ length: long * 2 + 1 }, (_, i): Point => [Math.round((i / 2 - long / 2) * m), Math.round(5000 * Math.sin((i / 2 / 20) * 2 * Math.PI)) || 0]);
const hill = (x: number, z: number) => 4000 + 30000 * Math.exp(-(x * x + z * z) / 6e9), hollow = (x: number, z: number) => 8000 - hill(x, z);
const world = (blocks: Block[]) => layout({ ...studio(), blocks }, 320000, true);
const ends = (b: Block) => { const s = sides(rail(b), b.sketch!.width!, false); return [s[0], s[s.length - 1]].map((e) => e.map((p) => worldPoint(b, p))); };
/** No gap and no step: both edges and the height are the same on both sides of every joint. */
function joined(blocks: Block[]) {
  for (let i = 1; i < blocks.length; i++) {
    const [a, b] = [blocks[i - 1], blocks[i]], [, end] = ends(a), [start] = ends(b);
    for (const k of [0, 1]) expect(distance(end[k], start[k])).toBeLessThan(0.001);
    expect(b.y + (b.sketch!.grades?.[0] ?? 0)).toBe(a.y + (a.sketch!.grades?.at(-1) ?? 0));
  }
}
/** A line no path can follow may begin anew somewhere, at the very same point. */
function unbroken(blocks: Block[], line: Point[]) {
  for (let i = 1; i < blocks.length; i++) expect(knots(blocks[i])[0]).toEqual(knots(blocks[i - 1]).at(-1));
  for (const path of whole(blocks)) joined(path.map((i) => blocks[i]));
  expect(knots(blocks[0])[0]).toEqual(line[0]);
  expect(distance(knots(blocks.at(-1)!).at(-1)!, line.at(-1)!)).toBeLessThan(101);
}
const length = (blocks: Block[]) => blocks.reduce((n, b) => n + rail(b).reduce((l, p, i, all) => l + (i ? distance(all[i - 1], p) : 0), 0), 0);
const drawn = (line: Point[], more: Partial<Rules> = {}, scale = 1) => {
  const pen = new PathPen(), r = rules(more);
  let raw: Point[] = [], longest = 0;
  for (const p of line) {
    if (raw.length && distance(raw.at(-1)!, p) < 150) continue;
    if (raw.length === 256) raw = raw.filter((_, i) => i % 2 === 0);
    raw.push(p);
    const from = performance.now(), at = pen.lay(pathControls(raw, r.like.sketch!.width!, scale, Infinity), r);
    longest = Math.max(longest, performance.now() - from);
    if (at) { let n = 0; raw.forEach((q, i) => { if (distance(q, at) < distance(raw[n], at)) n = i; }); raw = [at, ...raw.slice(n + 1)]; }
  }
  pen.lay(pathControls(raw, r.like.sketch!.width!, scale, Infinity), r, true);
  return { pen, longest };
};

it("lays a straight path of 500 m and a winding one of 300 m, on flat land, over a hill and across a hollow", () => {
  for (const [line, long] of [[straight, 500], [winding(), 340]] as const) for (const ground of [undefined, hill, hollow]) {
    const { blocks, why } = layPath(pathControls(line, width, 1, Infinity), rules({ ground }));
    expect(why).toBeUndefined();
    joined(blocks);
    expect(length(blocks) / m).toBeGreaterThan(long * 0.94);
    expect(blocks.length).toBeLessThan(14);
    expect(knots(blocks[0])[0]).toEqual(line[0]);
    expect(knots(blocks.at(-1)!).at(-1)).toEqual(line.at(-1));
    const s = world(blocks);
    expect(s.blocks).toEqual(blocks);
    for (let i = 0; i < blocks.length; i++) expect(piecesOf(s.blocks, i)).toEqual(blocks.map((_, k) => k));
  }
});

it("keeps what lies behind the hand while drawing, and ends where the hand let go", () => {
  const line = Array.from({ length: 2501 }, (_, i): Point => [-250 * m + i * 200, 10 * m]);
  for (const [path, long, scale] of [[line, 500, 0.004], [line, 500, 1], [winding(), 335, 0.004], [winding(), 335, 1]] as const) {
    const { pen } = drawn(path, { ground: hill }, scale);
    expect(pen.why).toBe("");
    joined(pen.blocks);
    expect(length(pen.blocks) / m).toBeGreaterThan(long * 0.9);
    expect(knots(pen.blocks.at(-1)!).at(-1)).toEqual(path.at(-1));
    world(pen.blocks);
  }
});

it("rounds a bend that is too tight, crosses itself and doubles back without losing the drawing", () => {
  const hairpin: Point[] = [[0, 0], [20 * m, 0], [20 * m, 1000], [0, 1000]];
  const eight = Array.from({ length: 200 }, (_, i): Point => [Math.round(20000 * Math.sin((i / 100) * 2 * Math.PI)), Math.round(9000 * Math.sin((i / 100) * 4 * Math.PI))]);
  const zigzag = Array.from({ length: 60 }, (_, i): Point => [i * 1500, i % 2 ? 2500 : 0]);
  let state = 7;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const scribble = Array.from({ length: 60 }, (): Point => [Math.round(next() * 60000), Math.round(next() * 60000)]);
  for (const line of [hairpin, eight, zigzag, scribble]) for (const w of [400, 3000, 6000]) {
    const like = likePath(w, 4000, "gray"), laid = layPath(line, rules({ like }));
    expect(laid.why).toBeUndefined();
    unbroken(laid.blocks, line);
    world(laid.blocks);
    const { pen } = drawn(line, { like });
    expect(pen.why).toBe("");
    unbroken(pen.blocks, line);
    world(pen.blocks);
  }
}, 30_000);

it("keeps the part before a hole in the ground or before the world is full, and says why", () => {
  const hole = (x: number) => (x > 100 * m ? NaN : 4000), cliff = layPath(straight, rules({ ground: hole }));
  expect(cliff.why).toBe(noGround);
  expect(length(cliff.blocks) / m).toBeGreaterThan(330);
  joined(cliff.blocks);
  world(cliff.blocks);
  const full = layPath(straight, rules({ room: 3 }));
  expect(full.why).toBe(noRoom);
  expect(full.blocks).toHaveLength(3);
  joined(full.blocks);
});

it("moves, turns, widens, scales and refits all its pieces as one, and leaves others alone", () => {
  const { blocks } = layPath(pathControls(winding(), width, 1, Infinity), rules({ ground: hill }));
  const other = layPath([[0, 60 * m], [20 * m, 60 * m]], rules()).blocks[0], n = blocks.length;
  const start = () => { const s = studio(); s.blocks = structuredClone([other, ...blocks]); return s; };
  const check = (s: ReturnType<typeof studio>) => {
    world(s.blocks);
    expect(s.blocks[0]).toEqual(other);
    const line = piecesOf(s.blocks, 1);
    expect(line).toHaveLength(s.blocks.length - 1);
    joined(line.map((i) => s.blocks[i]));
    expect(whole(s.blocks)).toHaveLength(2);
    return line.map((i) => s.blocks[i]);
  };
  let s = start();
  expect(check(s)).toHaveLength(n);
  translate(s, 3, 1250, -700); check(s);
  rotate(s, 2, 3111); check(s);
  const r = { half: 320000, tall: true, room: 200, ground: hill };
  for (const w of [600, 6000]) { s = start(); widen(s, 3, w, r); expect(check(s).every((b) => b.sketch!.width === w)).toBe(true); }
  for (const by of [0.5, 0.93, 1.9]) {
    s = start(); scalePath(s, 2, by, r);
    const line = check(s);
    expect(length(line) / length(blocks)).toBeCloseTo(by, 1);
    expect(boxOfPath(line, line.map((_, i) => i)).w / m).toBeCloseTo((300 + 3) * by, -1);
  }
  s = start(); refit(s, piecesOf(s.blocks, 4), hollow); check(s);
  refit(s, piecesOf(s.blocks, 4)); expect(check(s).every((b) => !b.sketch!.grades)).toBe(true);
});

it("takes two paths drawn end to end for two", () => {
  const a = layPath([[0, 0], [10 * m, 0]], rules()).blocks[0], b = layPath([[10 * m, 0], [30 * m, 4000]], rules()).blocks[0];
  expect(whole([a, b])).toHaveLength(2);
});

it("doesn't swing out and back behind a joint when a hand draws bends on a small picture of the map", () => {
  // From the whole-map view a pixel is 65 cm, and the hand's points lie on that grid.
  const px = 645, grid = (v: number) => Math.round((v * m) / px) * px || 0;
  const turn = (a: Point, b: Point, c: Point) => Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]));
  let joints = 0;
  for (const [out, every] of [[5, 40], [4, 50], [8, 60]]) for (let phase = 0; phase < 6; phase++) {
    const line = Array.from({ length: 601 }, (_, i): Point => [grid(i / 2 - 150), grid(out * Math.sin((i / 2 / every + phase / 6) * 2 * Math.PI))]);
    const { pen } = drawn(line, {}, 0.0031);
    joined(pen.blocks);
    for (const b of pen.blocks.slice(1)) {
      const [at, on, p, next] = knots(b), there = turn(at, on, p), back = next ? turn(on, p, next) : 0;
      joints++;
      // Out by more than 15 degrees and back again within two widths of the joint.
      expect(there * back < 0 && Math.min(Math.abs(there), Math.abs(back)) > 0.26 && distance(on, p) < 2 * width).toBe(false);
    }
  }
  expect(joints).toBeGreaterThan(100);
});
