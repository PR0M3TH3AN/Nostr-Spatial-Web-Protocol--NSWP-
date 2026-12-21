import { expect, it } from "vitest";
import { BakeQueue, volumePages, levelAt, pageKey, pagesAcross, residentBytes, residentPlan, stalePages } from "../src/bake-plan.js";
import { original } from "../src/catalog.js";
import { newRecipe, normalize, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

it("picks a finer level nearer the viewer", () => {
  expect([0, 16, 17, 40, 41, 80, 81, 500].map(levelAt)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  expect(pagesAcross(32000)).toBe(2);
  expect(pagesAcross(160000)).toBe(10);
  expect(pagesAcross(320000)).toBe(20);
});

it("keeps a 640 m map's baked ground within a Quest 3S budget wherever the viewer stands", () => {
  for (const [x, z] of [[0, 0], [16, 16], [-300, 250], [5, -7]]) {
    const plan = residentPlan(320000, x, z);
    expect(plan.size).toBe(400);
    const counts = [1, 2, 3, 4].map((l) => [...plan.values()].filter((v) => v === l).length);
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[0]).toBeLessThanOrEqual(5);
    // Uncompressed with mips, and as ASTC 4×4 without the factor of four.
    expect(residentBytes(plan)).toBeLessThan(40e6);
    expect(residentBytes(plan, 1)).toBeLessThan(10e6);
  }
  // Standing at a page corner, the four pages around are finest.
  const corner = residentPlan(320000, 0, 0);
  for (const k of ["9,9", "10,9", "9,10", "10,10"]) expect(corner.get(k)).toBe(1);
});

function world(): Recipe {
  return normalize({ ...newRecipe(1, 640), studio: { ...studio(), paint: original } });
}

it("marks only the pages an edit touches as stale, and every page when the palette changes", () => {
  const a = world();
  const b: Recipe = structuredClone(a);
  b.studio!.marks = [{ kind: "grass", radius: 2000, points: [[10000, 10000, 0]] }];
  const touched = stalePages(a, normalize(b));
  expect(touched).toEqual(new Set([pageKey(10, 10)]));
  // A stroke across a page edge reaches both sides.
  const c: Recipe = structuredClone(a);
  c.studio!.marks = [{ kind: "road", radius: 2500, road: { surface: "asphalt", line: "None", walk: 0 }, points: [[-1000, 5000, 0], [1000, 5000, 0]] }];
  expect(stalePages(a, normalize(c))).toEqual(new Set([pageKey(9, 10), pageKey(10, 10)]));
  c.edits = [{ id: 1, op: "add", radiusMm: 1500, pointsMm: [[-100000, 4000, -100000]] }];
  const sculpt = stalePages(normalize(structuredClone(c)), normalize({ ...c, edits: [] }));
  expect(sculpt).toEqual(new Set([pageKey(6, 6)]));
  const d: Recipe = structuredClone(a);
  d.studio!.paint = { ...original, angle: 30 };
  expect(stalePages(a, normalize(d))).toBe("all");
  expect(stalePages(undefined, a)).toBe("all");
  expect(stalePages(a, a)).toEqual(new Set());
});

it("bakes coarse levels first, nearest first, refines as the viewer comes nearer, and drops bakes that went stale", () => {
  const q = new BakeQueue(32000);
  q.stale("all");
  // A 64 m map has four pages. Each gets level 4 first, nearest page first.
  const first = q.next(10, 10)!;
  expect(first).toMatchObject({ key: "1,1", level: 4 });
  expect(q.done(first.key, first.level, first.version)).toBe(true);
  const seen = new Set([first.key]);
  for (let i = 0; i < 3; i++) {
    const job = q.next(10, 10)!;
    expect(job.level).toBe(4);
    seen.add(job.key);
    q.done(job.key, job.level, job.version);
  }
  expect(seen.size).toBe(4);
  // Then the page under the viewer refines down to level 1.
  const levels: number[] = [];
  for (let job = q.next(10, 10); job; job = q.next(10, 10)) {
    if (job.key === "1,1") levels.push(job.level);
    q.done(job.key, job.level, job.version);
  }
  expect(levels).toEqual([3, 2, 1]);
  expect(q.level("1,1")).toBe(1);
  // An edit during a bake makes that result stale.
  q.stale(new Set(["1,1"]));
  const job = q.next(10, 10)!;
  q.stale(new Set(["1,1"]));
  expect(q.done(job.key, job.level, job.version)).toBe(false);
  expect(q.level("1,1")).toBeUndefined();
});

it("invalidates generated terrain edits and keeps cave pages live on either side of a seam",()=>{
  const a=world(),b=structuredClone(a);
  b.terrain.heightMm+=1;
  expect(stalePages(a,b)).toBe("all");
  b.edits=[{op:"dig",id:1,radiusMm:1000,pointsMm:[[0,3000,12000]]}];
  expect(volumePages(b)).toEqual(new Set(["9,10","10,10"]));
  expect(volumePages(a).size).toBe(0);
});
