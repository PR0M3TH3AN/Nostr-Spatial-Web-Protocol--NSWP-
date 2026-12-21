import { expect, it } from "vitest";
import { studio, type Mark, type Layer, type Plant } from "../src/voxel/studio.js";
import { Landscape } from "../src/landscape.js";
import { cachedFilter, decisionKey, plantFilter } from "../src/region-cover.js";

// Several broad strokes in a row, each followed by a resettle that reuses the previous filter decisions away from
// the stroke. After every stroke the forest must be the one a fresh full scatter makes on the new ground, plant for
// plant: beside a pond, across 8 m chunk edges and over the map.
const mark = (kind: Layer, radius: number, x = 0, z = 0, h = 0): Mark => ({ kind, radius, points: [[x, z, h]] });
type Stroke = { x: number; z: number; r: number; h: number; hard?: true };
const base = (x: number, z: number) => 4000 + Math.round(500 * Math.sin(x / 9000) * Math.cos(z / 7000));
const groundAfter = (strokes: Stroke[]) => (x: number, z: number) => {
  let y = base(x, z);
  for (const s of strokes) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.r) y += s.hard ? s.h : Math.round(s.h * (1 - d / s.r) ** 2);
  }
  return y;
};

function trial(side: number | undefined, state: ReturnType<typeof studio>, strokes: Stroke[]) {
  const plan = new Landscape(side), clear = () => true;
  // The page's probe cache: one height per probe position, refreshed where a stroke moved it.
  const heights = new Map<number, number>();
  let ground = groundAfter([]);
  const sample = (x: number, z: number) => {
    const key = x * 1048576 + z;
    let y = heights.get(key);
    if (y === undefined) heights.set(key, y = ground(x, z));
    return y;
  };
  const record = (filter: (p: Plant) => boolean, into: Map<string, boolean>) => (p: Plant) => {
    const accepted = filter(p), k = decisionKey(p);
    if (k !== undefined) { into.set(k, accepted); seen.set(k, p); }
    return accepted;
  };
  let decisions = new Map<string, boolean>();
  const seen = new Map<string, Plant>();
  let forest = plan.compile(state, [], record(plantFilter(plan, state, sample, clear), decisions), sample);
  let tested = 0, reused = 0, changedForests = 0, rootFlips = 0;
  const done: Stroke[] = [];
  for (const s of strokes) {
    done.push(s);
    ground = groundAfter(done);
    const changed = new Map<number, number>();
    for (const [key, y] of heights) {
      const x = Math.round(key / 1048576), next = ground(x, key - x * 1048576);
      if (next !== y) { changed.set(key, next); heights.set(key, next); }
    }
    expect(changed.size).toBeGreaterThan(0);
    const before = forest.map(p => ({ ...p }));
    const exact = plantFilter(plan, state, sample, clear);
    // The test is only as strong as its strokes: count decisions that flip although the trunk's own probe stayed.
    for (const [k, was] of decisions) {
      const p = seen.get(k)!;
      if (!changed.has(p.x * 1048576 + p.z) && exact(p) !== was) rootFlips++;
    }
    const counted = (p: Plant) => { tested++; return exact(p); };
    const next = new Map<string, boolean>();
    const cached = cachedFilter(counted, decisions, changed);
    forest = plan.resettle(state, [], forest, record(p => { reused++; return cached(p); }, next), sample);
    decisions = next;
    // A fresh map on the same ground, nothing cached.
    const fresh = new Landscape(side), freshGround = groundAfter(done);
    const expected = fresh.compile(state, [], plantFilter(fresh, state, freshGround, clear), freshGround);
    expect(forest).toEqual(expected);
    if (JSON.stringify(forest) !== JSON.stringify(before)) changedForests++;
  }
  return { tested, decided: reused, plants: forest.length, changedForests, rootFlips };
}

it("resettles a small forest by a pond like a fresh scatter after each broad stroke", () => {
  const state = { ...studio(), marks: [mark("forest", 9000), mark("pond", 2500, 1500, -1000, 4300), mark("forest", 6000, -9000, 6000)] };
  const r = trial(undefined, state, [
    { x: 1500, z: -1000, r: 4000, h: 900 },  // at the pond's edge
    { x: 8000, z: 0, r: 6000, h: -700 },     // across a chunk edge
    { x: -8000, z: 8000, r: 6000, h: 1200 }, // across two
    { x: 0, z: 0, r: 24000, h: 300 },        // the whole map
    { x: -3000, z: 4000, r: 3500, h: 2500, hard: true }, // a sheer step: roots move where trunks do not
  ]);
  expect(r.plants).toBeGreaterThan(50);
  expect(r.changedForests).toBeGreaterThan(1);
  expect(r.rootFlips).toBeGreaterThan(0);
  expect(r.tested).toBeLessThan(r.decided);
});

it("resettles a 640 m forest like a fresh scatter, testing only plants near each 24 m stroke", () => {
  const state = { ...studio(), marks: [mark("forest", 60000), mark("forest", 40000, 120000, -80000), mark("pond", 9000, 20000, 10000, 4300)] };
  const r = trial(2560, state, [
    { x: 20000, z: 10000, r: 24000, h: 900 },
    { x: 120000, z: -80000, r: 24000, h: -600 },
    { x: 8000, z: -16000, r: 24000, h: 1500 },
    { x: 16000, z: 0, r: 12000, h: 3000, hard: true },
  ]);
  expect(r.plants).toBeGreaterThan(1000);
  expect(r.changedForests).toBeGreaterThan(1);
  expect(r.rootFlips).toBeGreaterThan(0);
  // Most decisions are reused; only plants whose probes moved are tested again.
  expect(r.tested * 3).toBeLessThan(r.decided);
}, 120000);
