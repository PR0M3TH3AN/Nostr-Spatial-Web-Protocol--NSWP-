import { expect, it } from "vitest";
import { crowded, heap } from "../src/crowded.js";
import { KeptHeights } from "../src/voxel/kept-heights.js";
import { profileHeight } from "../src/voxel/profile-height.js";
import { hillGrid, type Patch } from "../src/voxel/residency.js";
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
