import { expect, it } from "vitest";
import { crowded, heap } from "../src/crowded.js";
import { KeptHeights } from "../src/voxel/kept-heights.js";
import { profileHeight } from "../src/voxel/profile-height.js";
import { heightsAhead, hillGrid, type Patch } from "../src/voxel/residency.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";

let n = 1;
const rnd = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
function stroke(id: number, broad = false): Stroke {
  const kind = rnd(0, 5), radiusMm = broad ? 20000 : rnd(1500, 9000), x = rnd(-9000, 9000), z = rnd(-9000, 9000);
  const pointsMm = Array.from({ length: [1, 2, 5][rnd(0, 2)]! }, (_, i) => [x + i * 1300, rnd(-1000, 9000), z + i * rnd(-900, 900)] as [number, number, number]);
  const profile = { curve: (["round", "ridge", "linear"] as const)[rnd(0, 2)]!, core: rnd(0, 80), height: broad ? 15000 : rnd(100, 2000), noise: rnd(0, 2) * 35, scale: 4000, ...(broad ? { pitchMm: 1000 } : {}) };
  if (broad) return { id, op: rnd(0, 1) ? "add" : "dig", radiusMm, profile, pointsMm } as Stroke;
  if (kind === 0) return { id, op: "smooth", strength: rnd(1, 3), radiusMm, profile, pointsMm } as Stroke;
  if (kind === 1) return { id, op: "add", radiusMm, profile: { ...profile, curve: "level" }, pointsMm } as Stroke;
  if (kind === 2) return { id, op: "erode", pattern: rnd(0, 1) ? "runoff" : "strata", strength: rnd(1, 3), radiusMm, profile, pointsMm } as Stroke;
  return { id, op: rnd(0, 1) ? "dig" : "add", radiusMm, profile, pointsMm } as Stroke;
}
const TALL = { boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000] } as Partial<Recipe>;
const pieces: Patch[] = [
  { x: -8, z: -8, span: 8, surface: true, edges: [.25, .5, .25, .5] }, { x: 0, z: -8, span: 8, surface: true, edges: [.25, .25, .25, .25] },
  { x: 0, z: 0, span: 16, edges: [.5, 1, .5, .5] }, { x: -32, z: 0, span: 32, edges: [1, 1, 1, 1] },
];
/** What the piece looks like with and without what is kept, byte for byte. */
const differs = (r: Recipe, keep: KeptHeights, some = pieces) => some.flatMap((p) => {
  const want = hillGrid(r, p), got = hillGrid(r, p, keep);
  return (["positions", "normals", "relief"] as const).filter((k) => Buffer.compare(Buffer.from(want[k]!.buffer), Buffer.from(got[k]!.buffer))).map((k) => `${k} of ${p.x},${p.z}`);
});

it.each([["a map of 32 m height", {}, false], ["a map with mountains", TALL, true]] as const)("the ground is the same to the last bit, stroke after stroke, back and on: %s", (_, more, tall) => {
  n = 4711;
  const keep = new KeptHeights(), allowed = (s: Stroke) => { try { normalize({ ...newRecipe(7), ...more, edits: [s] }); return true; } catch { return false; } };
  let edits: Stroke[] = [], id = 0, broad = 0;
  for (let step = 0; step < 70; step++) {
    const what = rnd(0, 9);
    // Steps back, another stroke under the same number, somebody else's stroke taken out lower down, and a broad one.
    if (what === 0 && edits.length > 3) edits = edits.slice(0, -rnd(1, 3));
    else if (what === 1 && edits.length > 3) { const s = stroke(edits.at(-1)!.id); if (allowed(s)) edits = [...edits.slice(0, -1), s]; }
    else if (what === 2 && edits.length > 6) edits = edits.filter((_, i) => i !== edits.length - 4);
    else { const s = stroke(++id, tall && what === 9); if (allowed(s)) { edits = [...edits, s]; if (s.profile!.pitchMm) broad++; } }
    if (edits.length) expect(differs(normalize({ ...newRecipe(7), ...more, edits: structuredClone(edits) }), keep), `step ${step}`).toEqual([]);
  }
  expect(broad > 2).toBe(tall);
  expect(edits.length).toBeGreaterThan(20);
  // Both ways were taken many times: from what is kept, and whole.
  expect(Math.min(keep.hits, keep.misses)).toBeGreaterThan(100_000);
}, 60000);

it("a stroke and its Undo, to and fro, work out no column a second time, and the ground is the same to the last bit", () => {
  n = 815;
  const world = (edits: Stroke[]) => normalize({ ...newRecipe(7), edits: structuredClone(edits) }), at = pieces.slice(0, 2);
  const low = (id: number, op: "add" | "dig"): Stroke => ({ id, op, radiusMm: 7000, pointsMm: [[rnd(-3000, 3000), rnd(2000, 5000), rnd(-6000, -2000)]], profile: { curve: "round", core: 40, height: rnd(300, 1500), noise: 0, scale: 4000 } });
  for (let round = 0; round < 6; round++) {
    const keep = new KeptHeights(), older = Array.from({ length: 12 }, (_, i) => low(i + 1, i % 3 ? "add" : "dig"));
    // High enough that nothing kept around the old ground helps with the new one.
    const tip: Stroke = { ...low(13, "add"), radiusMm: 9000, pointsMm: [[0, 9000 + round * 300, -4000]], profile: { curve: "level", core: 70, height: 1000, noise: 0, scale: 4000 } };
    const look = (edits: Stroke[], why: string) => { const was = keep.misses; expect(differs(world(edits), keep, at), `${round} ${why}`).toEqual([]); return keep.misses - was; };
    look(older, "before"); expect(look([...older, tip], "drawn")).toBeGreaterThan(300); look(older, "taken back"); look([...older, tip], "drawn again");
    const again = [look(older, "back"), look([...older, tip], "on"), look(older, "back"), look([...older, tip], "on")];
    // Only columns of a seam where no stroke reaches are looked at each time.
    expect(Math.max(...again), `round ${round}`).toBeLessThan(30);
    // Another stroke stays below the one that goes to and fro: what was put aside gets it too.
    const more = [...older, low(14, "add")], next = { ...tip, id: 15 } as Stroke;
    for (const list of [more, [...more, next], more, [...more, next], [...older, next], more]) look(list, "with one more");
  }
}, 60000);

it("filled ahead, and broken off in the middle by any other stroke, the ground is the same to the last bit", () => {
  n = 1225;
  const keep = new KeptHeights(), allowed = (s: Stroke) => { try { normalize({ ...newRecipe(7), ...TALL, edits: [s] }); return true; } catch { return false; } };
  const next = (id: number, broad: boolean) => { for (;;) { const s = stroke(id, broad); if (allowed(s)) return s; } };
  let edits = Array.from({ length: 8 }, (_, i) => next(i + 1, i === 4));
  const world = (list = edits) => normalize({ ...newRecipe(7), ...TALL, edits: structuredClone(list) });
  for (let step = 0; step < 18; step++) {
    const p = pieces[step % 3]!, r = world(), begun = heightsAhead(r, p, keep);
    for (let rows = rnd(3, 30); rows; rows--) begun.next();
    // Somebody draws before it is done: small, broad, or takes the last one back and draws another under its number.
    const id = edits.at(-1)!.id, tip = [...edits, next(id + 1, step % 3 === 1)], other = [...edits.slice(0, -1), next(id, step % 6 === 2)];
    expect(differs(world(tip), keep, [p]), `${step} drawn`).toEqual([]);
    if (step % 2) expect(differs(world(other), keep, [p]), `${step} another`).toEqual([]);
    while (!begun.next().done);
    expect(differs(world(tip), keep, [p]), `${step} drawn, filled`).toEqual([]);
    expect(differs(r, keep, [p]), `${step} taken back`).toEqual([]);
    edits = step % 4 === 3 ? edits.slice(0, -2) : step % 5 === 2 ? other : tip;
  }
}, 60000);

it("a large stroke costs only the pieces it reaches, and one filled ahead is found by the first small one", () => {
  // A few columns of a seam lie outside, where no small stroke reaches: those are looked at each time.
  const seam = 12, all = (keep: KeptHeights, r: Recipe, p: Patch) => { const was = keep.misses; expect(differs(r, keep, [p])).toEqual([]); return keep.misses - was; };
  const low = (id: number, x: number): Stroke => ({ id, op: "add", radiusMm: 5000, pointsMm: [[x, 3000, -4000]], profile: { curve: "round", core: 30, height: 600, noise: 0, scale: 4000 } });
  const wide = (id: number, x: number): Stroke => ({ id, op: "add", radiusMm: 20000, pointsMm: [[x, 4000, 0]], profile: { curve: "round", core: 30, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } });
  const world = (...edits: Stroke[]) => normalize({ ...newRecipe(7), ...TALL, edits }), here = pieces[1]!, keep = new KeptHeights();
  const old = [wide(1, 0), low(2, 2000), low(3, 5000)];
  for (const _ of heightsAhead(world(...old), here, keep));
  expect(all(keep, world(...old, low(4, 3000)), here)).toBeLessThan(seam);
  // Far away it changes nothing here. Over the place all is new, and taken back it is still there.
  expect(all(keep, world(...old, wide(4, 90000), low(5, 3000)), here)).toBeLessThan(seam);
  expect(all(keep, world(...old, wide(4, 3000)), here)).toBe(0);
  expect(all(keep, world(...old, low(4, 2500)), here)).toBeLessThan(seam);
  expect(all(keep, world(...old, wide(4, 3000), low(5, 3000)), here)).toBeGreaterThan(1000);
  // Another broad one under the same number is another ground.
  for (const _ of heightsAhead(world(...old, wide(4, 2000)), here, keep));
  expect(all(keep, world(...old, wide(4, 2500), low(5, 3000)), here)).toBeGreaterThan(1000);
});

it("on the crowded map a small stroke takes nearly every column from what is kept", () => {
  const world = crowded(), keep = new KeptHeights(), piece: Patch = { x: Math.floor(heap[0] / 8) * 8, z: Math.floor(heap[2] / 8) * 8, span: 8, surface: true, edges: [.25, .25, .25, .25] };
  const under = (k: number) => normalize({ ...structuredClone(world), edits: [...structuredClone(world.edits), ...Array.from({ length: k }, (_, i) => ({
    id: world.edits.at(-1)!.id + 1 + i, op: "add", radiusMm: 4500, pointsMm: [[heap[0] * 1000 + 2000 + i * 300, heap[1] * 1000, heap[2] * 1000 + 3000]], profile: { curve: "round", core: 35, height: 600, noise: 0, scale: 4000 } }) as Stroke)] });
  hillGrid(under(1), piece, keep);
  const { hits, misses } = keep;
  for (const k of [2, 3, 4, 3, 5]) expect(differs(under(k), keep, [piece])).toEqual([]);
  expect(keep.hits - hits).toBeGreaterThan(20 * (keep.misses - misses));
}, 60000);

it("keeps no more than its room, and nothing once it is told to forget", () => {
  n = 9;
  const r = normalize({ ...newRecipe(7), edits: [stroke(1), stroke(2), { ...stroke(3), op: "add", radiusMm: 9000, pointsMm: [[0, 2000, 0]] } as Stroke] });
  const small = new KeptHeights(200_000);
  for (const p of pieces) hillGrid(r, p, small);
  expect(small.kept).toBeGreaterThan(0);
  expect(small.kept).toBeLessThanOrEqual(200_000);
  small.forget();
  expect(small.kept).toBe(0);
  expect(profileHeight(r, 0, 0, 8, small)(1000, 1000)).toBe(profileHeight(r, 0, 0, 8)(1000, 1000));
});

it("what is made ahead gets a third of the room, and ground somebody drew on keeps the rest", () => {
  const low = (id: number, x = 0): Stroke => ({ id, op: "add", radiusMm: 30000, pointsMm: [[x, 3000, 0]], profile: { curve: "round", core: 30, height: 100, noise: 0, scale: 4000 } });
  const under = (k: number) => world(low(1), low(2), low(k));
  const world = (...edits: Stroke[]) => normalize({ ...newRecipe(7), edits }), at = (x: number, z: number): Patch => ({ x, z, span: 8, surface: true, edges: [.25, .25, .25, .25] });
  const one = new KeptHeights(); hillGrid(world(low(1), low(2)), at(0, 0), one);
  const keep = new KeptHeights(one.kept * 6 + 10), r = world(low(1), low(2)), fill = (p: Patch) => { for (const _ of heightsAhead(r, p, keep)); return keep.last !== undefined; };
  // How many columns have to be worked out anew to have the piece ready.
  const misses = (p: Patch) => { const was = keep.misses; fill(p); return keep.misses - was; }, draw = (p: Patch) => hillGrid(r, p, keep);
  const drawn = [at(0, 0), at(0, -8), at(-8, 0), at(-8, -8)], ahead = [at(8, 0), at(-16, 0), at(0, 8)];
  drawn.forEach(draw);
  expect(ahead.map(fill)).toEqual([true, true, true]);
  // The third one took the first one's place. All that was drawn on is there.
  expect(misses(at(0, 8))).toBeLessThan(20);
  for (const p of drawn) expect(misses(p)).toBeLessThan(20);
  expect(misses(at(8, 0))).toBeGreaterThan(100);
  // Drawn on until everything is full, a new place still gets its piece: the longest unused goes.
  for (const p of [at(8, 0), at(0, 8), ...drawn]) draw(p);
  expect(keep.kept).toBeLessThanOrEqual(one.kept * 6 + 10);
  const next = under(3);
  for (const _ of heightsAhead(next, at(8, -8), keep));
  expect(keep.last).toBeDefined();
  // Never one that the stroke in hand has just drawn on.
  const busy = under(4);
  for (const p of [at(8, 0), at(0, 8), ...drawn]) hillGrid(busy, p, keep);
  for (const _ of heightsAhead(busy, at(-16, 0), keep));
  expect(keep.last).toBeUndefined();
});
