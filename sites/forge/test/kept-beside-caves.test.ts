import { expect, it } from "vitest";
import { besideRoom, crowdedCave, overTunnel, riverWood } from "../src/crowded.js";
import { BrushCache, chunkField, fieldReader, type ChunkField } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { border, previewTiles, tilePlan, type Tile } from "../src/voxel/residency.js";
import { landscapePitch } from "../src/voxel/strokes.js";

// Beside a cave, water or a graded room the ground is made in every layer. There a stroke was worked out through all older ones each time.
const world = crowdedCave(), first = world.edits.at(-1)!.id + 1, top = fieldReader(world).top;
type At = readonly [number, number, number];
const small = (id: number, at: At, points = 3, op: "add" | "dig" | "smooth" | "erode" = "smooth"): Stroke => ({
  id, op, radiusMm: 2500, ...(op === "smooth" ? { strength: 2 } : op === "erode" ? { strength: 2, pattern: "strata" } : {}),
  pointsMm: Array.from({ length: points }, (_, i) => { const x = at[0] * 1000 + i * 700, z = at[2] * 1000 + i * 150; return [x, Math.round(top(x, z)), z] as [number, number, number]; }),
  profile: { curve: "round", core: 30, height: 700, noise: op === "add" ? 30 : 0, scale: 4000 },
} as Stroke);
const broad = (id: number, x: number, z: number): Stroke => ({ id, op: "add", radiusMm: 25000, pointsMm: [[x, 6000, z], [x + 9000, 6000, z]],
  profile: { curve: "round", core: 35, height: 3000, noise: 30, scale: 8000, pitchMm: landscapePitch(25000) } });
const like = (edits: Stroke[], more: Partial<Recipe> = {}) => normalize(structuredClone({ ...world, ...more, edits }));
const bytes = (a?: { buffer: ArrayBufferLike; byteOffset: number; byteLength: number } | null) => a ? Buffer.from(a.buffer, a.byteOffset, a.byteLength) : Buffer.alloc(0);

/** The exact pieces with ground in them that a small stroke at this place asks for. */
function pieces(at: At) {
  const plan = tilePlan(world, [{ x: at[0], z: at[2], radius: 4 }]), wanted = new Map<string, Tile>();
  previewTiles(world, plan, small(first, at), wanted);
  return [...wanted.values()].filter((t) => t.span === 8 && !t.surface && chunkField(world, { cx: t.x / 8, cy: t.cy, cz: t.z / 8 }, undefined, undefined, 0, true).crosses);
}
/** What isn't the same as worked out anew, to the last bit: the ground, how worn it is, and the finished mesh with its seams. */
function differs(r: Recipe, read: (c: { cx: number; cy: number; cz: number }) => ChunkField, some: Tile[]) {
  return some.flatMap((t) => {
    const c = { cx: t.x / 8, cy: t.cy, cz: t.z / 8 }, want = chunkField(r, c), got = read(c), out: string[] = [];
    if (Buffer.compare(bytes(want.values), bytes(got.values))) out.push("ground");
    if (Buffer.compare(bytes(want.wear), bytes(got.wear))) out.push("wear");
    if (want.crosses !== got.crosses) out.push("crosses");
    const [a, b] = [want, got].map((f) => { const m = f.crosses ? meshChunk(f, 250, true) : null; if (m) border(r, { ...t, edges: [.5, .25, 1, .25] }, m); return m; });
    for (const k of ["positions", "normals", "indices", "wear"] as const) if (Buffer.compare(bytes(a?.[k]), bytes(b?.[k]))) out.push(k);
    return out.map((what) => `${what} of ${Object.values(c)}`);
  });
}

it("the map has all three: a tunnel under ground, a graded room, and a river, and none of them at the places measured before", () => {
  const read = fieldReader(world), [x, , z] = overTunnel, ground = top(x * 1000, z * 1000);
  // Three metres of roof at least, and a hollow to stand in.
  expect([ground / 1000 > 11, read(x * 1000, 7800, z * 1000) > 0, read(x * 1000, ground - 1500, z * 1000) < 0]).toEqual([true, true, true]);
  for (const at of [overTunnel, besideRoom, riverWood]) expect(pieces(at).length, at.join()).toBeGreaterThan(0);
  expect(Math.abs(top(besideRoom[0] * 1000, besideRoom[2] * 1000) - 10250)).toBeLessThan(400);
  expect(pieces([0, 14, 0])).toEqual([]);
});

it("filled ahead over the tunnel, the first touch finds its ground, and nothing that comes in between spoils it", () => {
  const [t] = pieces(overTunnel), c = { cx: t!.x / 8, cy: t!.cy, cz: t!.z / 8 }, cache = new BrushCache(), r = like(world.edits);
  const drawn = like([...world.edits, small(first, overTunnel, 2)]), over = like([...world.edits, broad(first, overTunnel[0] * 1000, overTunnel[2] * 1000)]);
  const found = (q: Recipe) => { const was = cache.checkpointHits; expect(differs(q, cache.prepare(q), [t!])).toEqual([]); return cache.checkpointHits - was; };
  let parts = 1;
  for (const _ of cache.ahead(r, c)) parts++;
  expect(parts).toBeGreaterThan(5);
  expect(found(drawn)).toBe(1);
  // Large strokes go without what is kept, and leave it.
  expect([found(over), found(drawn)]).toEqual([0, 1]);
  // Filled again, it is there already. Given back in the middle, the late piece isn't taken. A hand that was quicker goes on from the half that is there.
  expect(cache.ahead(r, c).next().done).toBe(true);
  cache.forget();
  const late = cache.ahead(r, c); late.next(); cache.forget(); while (!late.next().done);
  expect(cache.kept).toBe(0);
  const slow = cache.ahead(r, c); slow.next();
  expect(found(drawn)).toBe(1);
  while (!slow.next().done);
  expect([found(drawn), found(like([...drawn.edits, small(first + 1, overTunnel, 2, "add")]))]).toEqual([1, 1]);
}, 60000);

it.each([["over the tunnel", overTunnel], ["beside the room", besideRoom], ["at the river", riverWood]] as const)("%s the kept ground is the same to the last bit, whatever comes in between", (_, at) => {
  const cache = new BrushCache(), some = pieces(at).slice(0, at === overTunnel ? 2 : 1), told: string[] = [];
  let edits = world.edits, more: Partial<Recipe> = {}, before: [Recipe, ReturnType<BrushCache["prepare"]>] | undefined;
  /** Whether every piece was found again, or none, or some. */
  const look = (what: string, list = edits) => {
    const r = like(list, more), was = cache.checkpointHits, read = cache.prepare(r);
    expect(differs(r, read, some), what).toEqual([]);
    const found = cache.checkpointHits - was;
    told.push(what + ": " + (found === some.length ? "found" : found ? "some" : "anew"));
    return [r, read] as [Recipe, ReturnType<BrushCache["prepare"]>];
  };
  const next = () => edits.at(-1)!.id + 1;
  look("the first touch", [...edits, small(next(), at, 1)]);
  look("the hand goes on", [...edits, small(next(), at, 3)]);
  edits = [...edits, small(next(), at, 3)];
  before = look("let go");
  edits = [...edits, small(next(), at, 2, "add")];
  look("a second stroke");
  // The stroke before is only being finished now.
  expect(differs(before[0], before[1], some)).toEqual([]);
  edits = edits.slice(0, -1);
  look("Undo");
  edits = [...edits, small(next(), at, 4, "erode")];
  look("another under the same number");
  // Somebody else's: on top of ours, and one that goes in below it.
  edits = [...edits, small(next() + 40, at, 2, "dig")];
  look("somebody else's stroke");
  edits = edits.filter((s) => s.id !== first);
  look("one below taken back");
  edits = [...edits, broad(next(), 120000, 120000)];
  look("a large stroke far away");
  edits = [...edits, small(next(), at, 2)];
  look("and a small one after it");
  edits = [...edits, broad(next(), at[0] * 1000 - 4000, at[2] * 1000)];
  look("a large stroke over the place");
  edits = [...edits, small(next(), at, 2)];
  look("a small one on top of that");
  edits = [...edits, small(next(), at, 3, "add")];
  look("and the next");
  // The room goes somewhere else, and the river: both lie on top of what is kept.
  const { studio } = world, moved = studio!.blocks.map((b) => ({ ...b, x: b.x + 1500 }));
  more = { studio: { ...studio!, blocks: moved, marks: studio!.marks!.map((m) => m.kind === "river" ? { ...m, depth: 1100 } : m) } };
  look("the room and the river moved");
  expect(told).toEqual(["the first touch: anew", "the hand goes on: found", "let go: found", "a second stroke: found", "Undo: found", "another under the same number: found",
    "somebody else's stroke: found", "one below taken back: anew", "a large stroke far away: found", "and a small one after it: found", "a large stroke over the place: anew",
    "a small one on top of that: anew", "and the next: found", "the room and the river moved: found"]);
}, 90000);
