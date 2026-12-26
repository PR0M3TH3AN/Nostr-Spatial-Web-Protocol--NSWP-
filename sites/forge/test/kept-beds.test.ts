import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { BasinCache, type Plan } from "../src/voxel/basins.js";
import { previewBasin, sculptedBasin } from "../src/voxel/field.js";
import { landscapeBounds, newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";

let n = 1;
const rnd = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
type P = Mark["points"];
const line = (x: number, z: number, h: number, dx: number, dz: number, fall: number, many: number): P => Array.from({ length: many }, (_, i) => [x + i * dx, z + i * dz + rnd(-1500, 1500), h - i * fall]);
const LAKE: Mark = { kind: "pond", natural: true, enclosed: true, after: 0, radius: 2500, points: [[40000, -9000, 3000], [62000, -12000, 3000], [66000, 9000, 3000], [44000, 12000, 3000], [40000, -9000, 3000]] };
/** Water of every kind, over many pages: into a lake, into the sea, over a fall, across each other, and from before strokes had numbers. */
const water = (): Mark[] => [
  { kind: "river", natural: true, joins: true, after: 0, radius: 2200, points: line(-90000, 0, 5200, 11000, 0, 140, 13).concat([[52000, 0, 3000]]) },
  LAKE,
  { kind: "river", natural: true, joins: true, after: 3, radius: 1800, points: line(-60000, -70000, 4000, 9000, 12000, 330, 14) },
  { kind: "river", natural: true, after: 0, radius: 1500, points: [[-30000, 60000, 9000], [-30000, 50000, 8800], [-30000, 47000, 3500], [-30000, 20000, 3300]] },
  { kind: "river", radius: 1200, points: line(80000, 60000, 3800, -9000, 2000, 60, 8) },
  { kind: "pond", after: 0, radius: 5000, points: [[-100000, 90000, 3200]] },
];
/** A stroke of any kind the ground brushes make, mostly near the water. */
function stroke(id: number, x = rnd(-95000, 85000), z = rnd(-60000, 70000)): Stroke {
  const kind = rnd(0, 6), radiusMm = rnd(2000, 25000), more = { ...(rnd(0, 1) ? { bank: true as const } : {}), ...(rnd(0, 1) ? { joins: true as const } : {}) };
  const pointsMm = Array.from({ length: rnd(1, 7) }, (_, i) => [x + i * 1900, rnd(1000, 7000), z + i * rnd(-1500, 1500)]) as Stroke["pointsMm"];
  const profile = { curve: (["round", "ridge", "linear"] as const)[rnd(0, 2)]!, core: 35, height: rnd(300, 2000), noise: 30, scale: rnd(0, 1) ? 4000 : 9000 };
  if (kind === 0) return { id, op: "dig", radiusMm: Math.min(radiusMm, 4000), pointsMm, ...more };
  if (kind === 1) return { id, op: "smooth", strength: 2, radiusMm, profile, pointsMm, ...more };
  if (kind === 2) return { id, op: "add", radiusMm, profile: { ...profile, curve: "level" }, pointsMm, ...more };
  if (kind === 3) return { id, op: "erode", pattern: rnd(0, 1) ? "runoff" : "strata", strength: 2, radiusMm, profile, pointsMm, ...more };
  return { id, op: kind > 4 ? "dig" : "add", radiusMm, profile, pointsMm, ...more };
}
const broad = (id: number): Stroke => ({ id, op: "add", bank: true, joins: true, radiusMm: 60000, profile: { curve: "round", core: 35, height: 9000, noise: 30, scale: 40000, pitchMm: 2000 }, pointsMm: [[-20000, 4000, 0], [20000, 4000, 9000]] });
const over = (x: number, z: number) => ({ op: "add" as const, bank: true as const, joins: true as const, radiusMm: 9000, profile: { curve: "round" as const, core: 35, height: 900, noise: 30, scale: 4000 }, pointsMm: [[x, 4000, z]] as Stroke["pointsMm"] });
const world = (edits: Stroke[], marks: Mark[], sea?: number): Recipe => {
  const r = newRecipe(7, 640);
  return { ...r, edits, boundsMm: landscapeBounds(r.boundsMm, edits), studio: { ...studio(), marks, ...(sea === undefined ? {} : { sea }) } };
};
const bytes = (a?: { buffer: ArrayBufferLike }) => Buffer.from(a?.buffer ?? new ArrayBuffer(0));
function same(kept: Plan, r: Recipe, why: string) {
  const fresh = sculptedBasin(structuredClone(r))!;
  expect([...kept.pages!.keys()], why).toEqual([...fresh.pages!.keys()]);
  for (const [key, page] of fresh.pages!) for (const part of ["cut", "fill"] as const) expect(Buffer.compare(bytes(kept.pages!.get(key)![part]), bytes(page[part])), `${why}, ${part} of page ${key}`).toBe(0);
}

it.each([1, 2, 3])("every bed is the same to the last bit as one made from nothing, whatever is done to the world (%i)", (seed) => {
  n = 1000 + seed;
  const cache = new BasinCache(), marks = water(), gone: Stroke[] = [];
  let edits = Array.from({ length: 6 }, (_, i) => stroke(i + 1)), now = marks, sea: number | undefined, before: Plan | undefined, kept = 0;
  const steps = ["stroke", "across", "undo", "undo", "redo", "stroke", "below", "changed", "drain", "stroke", "sea", "stroke", "drained elsewhere", "somebody", "lake", "stroke", "dry", "stroke", "first broad", "stroke", "second broad", "undo", "undo", "undo", "stroke"];
  for (const [step, what] of steps.entries()) {
    const next = (edits.at(-1)?.id ?? 0) + 1;
    if (what === "stroke" || what === "somebody") edits = [...edits, stroke(next)];
    if (what === "across") edits = [...edits, { id: next, ...over(-46000, 0) }];
    // Undo gives the number free again: another stroke may carry it afterwards.
    if (what === "undo") { gone.push(edits.at(-1)!); edits = edits.slice(0, -1); }
    if (what === "redo") edits = [...edits, gone.pop()!];
    if (what === "below") edits = edits.filter((_, i) => i !== 2);
    if (what === "changed") edits = edits.map((s, i) => i === 1 ? stroke(s.id) : s);
    if (what === "drain") now = [...now.slice(0, 3), { kind: "drain", radius: 3000, points: [[-57000, 0, 0], [-50000, 1000, 0]] }, ...now.slice(3)];
    if (what === "drained elsewhere") now = [{ kind: "drain", radius: 3000, points: [[20000, 0, 0]] }, ...now];
    if (what === "sea") sea = 2000;
    if (what === "lake") now = now.map((m) => m === LAKE ? { ...m, points: m.points.map(([x, z]) => [x + 3000, z, 3200]) as P } : m);
    if (what === "dry") { sculptedBasin(world(edits, []), cache); expect(cache.sculpted).toBeUndefined(); }
    if (what.endsWith("broad")) edits = [...edits, broad(next)];
    const r = world(edits, now, sea), plan = sculptedBasin(r, cache)!;
    same(plan, r, step + " " + what);
    if (before?.pages) for (const [key, page] of plan.pages!) if (before.pages.get(key) === page) kept++;
    before = plan;
    // The next stroke is drawn meanwhile: its preview takes the same beds, and leaves them as they are.
    const tip = stroke(next + 1), shown = { ...r, edits: [...edits, tip] };
    previewBasin(r, shown, tip, [{ x: tip.pointsMm[0]![0] / 1000, z: tip.pointsMm[0]![2] / 1000, span: 32 }], cache);
    same(sculptedBasin(r, cache)!, r, step + " " + what + ", after a preview");
  }
  expect(kept).toBeGreaterThan(80);
}, 60000);

it("a stroke makes only the pages again that it reaches, and one across a stream those below it too", () => {
  n = 5;
  const cache = new BasinCache(), marks = water(), edits = [1, 2, 3, 4].map((id) => ({ id, ...over(-46000, 60000) }));
  let was = sculptedBasin(world(edits, marks), cache)!;
  const total = was.pages!.size;
  const again = (list: Stroke[]) => { const now = sculptedBasin(world(list, marks), cache)!, made = [...now.pages!].filter(([key, page]) => was.pages!.get(key) !== page).length; was = now; return made; };
  expect(total).toBeGreaterThan(24);
  // Far from any water: nothing at all.
  expect(again([...edits, { id: 5, ...over(150000, -150000) }])).toBe(0);
  // Beside the round pond, on its bank.
  const pond = again([...edits, { id: 5, ...over(-108000, 96000) }]);
  expect(pond).toBeGreaterThan(0); expect(pond).toBeLessThanOrEqual(4);
  const across = again([...edits, { id: 5, ...over(-108000, 96000) }, { id: 6, ...over(-46000, 0) }]);
  expect(across).toBeGreaterThan(0); expect(across).toBeLessThan(total / 2);
});

it("a stream that only touches a page's edge, and one that stands for another number, are told too", () => {
  const cache = new BasinCache(), stream = (x: number, h: number): Mark => ({ kind: "river", natural: true, after: 0, radius: 1500, points: [[x, 4000, h], [x, 14000, h - 100], [x, 28000, h - 200]] });
  const drain: Mark = { kind: "drain", radius: 2000, points: [[-200000, -200000, 0]] }, bank = [{ id: 1, ...over(8000, 14000) }];
  // Its bed ends before the next page begins at 32 m, but not before that page's samples do.
  for (const x of [34600, 35200, 35800, 36400, 37000]) for (const [h, first] of [[4000, drain], [4600, drain], [4600, { ...drain, kind: "pond" }], [4000, drain]] as const) {
    const r = world(bank, [first, stream(8000, 4000), stream(x, h)] as Mark[]);
    same(sculptedBasin(r, cache)!, r, `${x} at ${h}, after a ${first.kind}`);
  }
  // A bank remembers its stream by number, and a stroke asks that stream whether it was there first.
  const pond: Mark = { kind: "pond", natural: true, after: 5, radius: 2000, points: [[-200000, -200000, 3000]] }, late = { ...stream(60000, 4000), after: 5 };
  const marks = (first: Mark) => [pond, first, stream(8000, 4000), late] as Mark[];
  for (const first of [{ ...drain, points: [[-150000, 0, 0]] as P }, { ...pond, points: [[-150000, 0, 3000]] as P }]) {
    const r = world(bank, marks(first));
    same(sculptedBasin(r, cache)!, r, `a ${first.kind} elsewhere`);
  }
});

it("the first stroke in a world, and another one in its place under the same number, are told", () => {
  const cache = new BasinCache(), marks = water(), at = over(-46000, 60000), hill = over(-108000, 96000);
  for (const [why, edits] of [
    ["no stroke yet", []], ["the first", [{ id: 1, ...hill }]], ["a deeper one", [{ id: 1, ...hill, profile: { ...hill.profile, height: 1900 } }]],
    ["a dug one", [{ id: 1, ...hill, op: "dig" }]], ["one more", [{ id: 1, ...hill, op: "dig" }, { id: 2, ...at }]], ["in the other order", [{ id: 1, ...at }, { id: 2, ...hill, op: "dig" }]],
  ] as [string, Stroke[]][]) {
    const r = world(edits, marks);
    same(sculptedBasin(r, cache)!, r, why);
  }
});

// Taken from the Forge of 24 December 2026, before the strokes were gone through point by point.
it.each([[1, "e565143eb6291b39"], [2, "5db555596f919eb8"], [3, "ce8127741b9b66ae"]])("the beds are the ones they always were (%i)", (seed, was) => {
  n = 77 * seed;
  const edits = Array.from({ length: 30 }, (_, i) => stroke(i + 1)), hash = createHash("sha256");
  if (seed === 3) edits.splice(9, 0, { ...broad(10) });
  for (const page of sculptedBasin(world(edits.map((s, i) => ({ ...s, id: i + 1 })), water(), seed === 2 ? 2000 : undefined))!.pages!.values()) hash.update(bytes(page.cut)).update(bytes(page.fill));
  expect(hash.digest("hex").slice(0, 16)).toBe(was);
});
