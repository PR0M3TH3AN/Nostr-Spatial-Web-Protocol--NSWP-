// A large stroke lifts what was sculpted before it. What each large stroke adds under each older one is worked out once,
// not again for every copy of the world that a helper gets.
import { beforeEach, expect, it, vi } from "vitest";
import { crowded, heap, riverWood } from "../src/crowded.js";
import { normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { BrushCache, chunkField, forgetLifts, hillRange, hillsHeight, liftedBox, lifting, mostAdded, profileColumn } from "../src/voxel/field.js";

type Field = typeof import("../src/voxel/field.js");
const here = { chunkField, hillRange, hillsHeight, liftedBox } as Field;
const large = (id: number, [x, y, z]: readonly [number, number, number], height = 600): Stroke => ({
  id, op: "add", radiusMm: 25000, pointsMm: [[x * 1000 - 6000, y * 1000, z * 1000], [x * 1000 + 6000, y * 1000, z * 1000 + 3000]],
  profile: { curve: "round", core: 35, height, noise: 30, scale: 4000, pitchMm: 1000 },
});
const small = (id: number, [x, y, z]: readonly [number, number, number]): Stroke => ({ id, op: "add", radiusMm: 4500, pointsMm: [[x * 1000, y * 1000, z * 1000]], profile: { curve: "round", core: 35, height: 600, noise: 30, scale: 4000 } });
/** What a helper gets: a new copy of the whole world. */
const copy = (edits: Stroke[], r: Recipe = world) => normalize({ ...structuredClone(r), edits: structuredClone(edits) });
/** How far every stroke was lifted, and the ground itself at the hills and at the river. */
function ground(r: Recipe, of = here) {
  const at = ([x, , z]: readonly [number, number, number]) => {
    const c = { cx: x / 8, cy: Math.floor(of.hillsHeight(r, x * 1000, z * 1000) / 8000), cz: Math.floor(z / 8) };
    return [Buffer.from(of.chunkField(r, c, undefined, undefined, 0, true).values.buffer).toString("base64"), of.hillRange(r, x, z, 32)];
  };
  return [r.edits.map((s) => [...of.liftedBox(r, s)]), at(heap), at(riverWood)];
}
/** Whether it is what a page makes that has never seen another world. */
async function right(edits: Stroke[], r?: Recipe) {
  vi.resetModules();
  const now = ground(copy(edits, r));
  expect(now).toEqual(ground(copy(edits, r), await import("../src/voxel/field.js") as Field));
  return now;
}
const world = crowded(), all = world.edits, last = all.at(-1)!.id, broad = all.filter((s) => s.profile?.pitchMm);
/** All large strokes and every twelfth of the others: enough to see the ground differ, and quick to make. */
const old = all.filter((s, i) => s.profile?.pitchMm || i % 12 === 0);
beforeEach(() => { forgetLifts(); });

it("after one more large stroke, only that one is worked out, and after a small one nothing is", () => {
  const worked = (edits: Stroke[]) => { const r = copy(edits), before = lifting.worked; for (const s of r.edits) liftedBox(r, s); return lifting.worked - before; };
  const others = all.length - broad.length, one = large(last + 1, heap), two = large(last + 2, heap, 900), three = large(last + 3, riverWood);
  // What lies under a stroke isn't looked at where it can't matter.
  expect(worked(all)).toBe(0);
  const first = worked([...all, one]);
  expect(first).toBeGreaterThan(100); expect(first).toBeLessThanOrEqual(others);
  expect(worked([...all, one, two])).toBeLessThanOrEqual(others);
  expect(worked([...all, one, two])).toBe(0);
  // Few of the older strokes lie at the river.
  expect(worked([...all, one, two, three])).toBeLessThan(first / 4);
  expect(worked([...all, one, two, three, small(last + 4, heap)])).toBe(0);
});

it("no large stroke adds more than is said of it", () => {
  const p = { curve: "round" as const, core: 35, height: 9000, noise: 100, scale: 4000, pitchMm: 1000 }, s = large(1, heap);
  for (const one of [s, { ...s, profile: p }, { ...s, op: "dig" as const, profile: p }, { ...s, op: "erode" as const, strength: 4, profile: p }, { ...s, op: "smooth" as const, strength: 3, profile: p }, { ...s, profile: { ...p, curve: "level" as const } }]) {
    let most = 0;
    for (let x = -31000; x <= 31000; x += 700) for (let z = -25000; z <= 28000; z += 700) { const c = profileColumn(world, one, x, z); if (c) most = Math.max(most, Math.abs(c.delta * c.weight)); }
    expect(most).toBeLessThanOrEqual(mostAdded(one));
  }
});

it("near the top and the bottom of the world what lies below counts as before", async () => {
  const high = (id: number, height: number) => large(id, heap, height), few = old.slice(-4).map((s, i) => ({ ...s, id: last + 3 + i }));
  for (const [a, b, c] of [[20000, 20000, 20000], [100000, 200000, 150000]] as const) for (const op of ["add", "dig"] as const)
    await right([{ ...high(last + 1, a), op }, { ...high(last + 2, b), op }, ...few, { ...high(last + 9, c), op }]);
});

it("the ground is the same after Undo and Redo, and after another stroke with the same number", async () => {
  const one = large(last + 1, heap), two = large(last + 2, riverWood), first = await right([...old, one, two]);
  await right([...old, one]);
  await right(old);
  expect(await right([...old, one, two])).toEqual(first);
  expect(await right([...old, large(last + 1, heap, 2400), two])).not.toEqual(first);
});

it("and when a large stroke in the middle goes, changes or comes in another order", async () => {
  const more = [large(last + 1, heap), small(last + 2, heap), large(last + 3, heap, 1800), small(last + 4, riverWood), large(last + 5, riverWood)];
  const first = await right([...old, ...more]);
  const middle = old.findIndex((s) => s.profile?.pitchMm);
  expect(await right([...old.filter((_, i) => i !== middle), ...more])).not.toEqual(first);
  expect(await right([...old, more[0]!, more[1]!, large(last + 3, heap, 900), more[3]!, more[4]!])).not.toEqual(first);
  // Two people at once: theirs lands before mine.
  await right([...old, ...[more[2]!, more[0]!, more[4]!, more[1]!, more[3]!].map((s, i) => ({ ...s, id: last + 1 + i }))]);
  expect(await right([...old, ...more])).toEqual(first);
});

it("and in another world with the same strokes", async () => {
  const edits = [...old, large(last + 1, heap)], first = await right(edits);
  expect(await right(edits, { ...world, seed: world.seed + 1 })).not.toEqual(first);
  await right(edits.slice(-20));
  expect(await right(edits)).toEqual(first);
});

it("a stroke that grows in the hand after it was asked about is remembered as it was", async () => {
  const hand = large(last + 1, heap, 900), begun = structuredClone(hand);
  ground({ ...world, edits: [...old, hand] });
  hand.pointsMm.push([heap[0] * 1000 + 30000, heap[1] * 1000, heap[2] * 1000]);
  await right([...old, begun]);
  await right([...old, hand]);
});

it("what is remembered is bounded, goes with the world, and is given back", async () => {
  for (let i = 0; i < 24; i++) ground(copy([...old, large(last + 1, heap, 600 + i)]));
  expect(lifting.layers).toBeLessThanOrEqual(broad.length + 1 + 8);
  expect(lifting.places).toBeGreaterThan(0); expect(lifting.places).toBeLessThanOrEqual(65536);
  // More large strokes than are kept beside a world's own.
  await right([...old.slice(-3), ...Array.from({ length: 70 }, (_, i) => large(last + 1 + i, [heap[0] + i % 7, heap[1], heap[2] + i % 5], 100 + i))]);
  const cache = new BrushCache(), field = (r: Recipe) => cache.prepare(r);
  field(copy([...old, large(last + 1, heap)]));
  field(copy(old, { ...world, seed: world.seed + 1 }));
  expect(lifting.places).toBe(0); expect(lifting.layers).toBeLessThanOrEqual(broad.length);
  forgetLifts();
  expect([lifting.layers, lifting.places]).toEqual([0, 0]);
});
