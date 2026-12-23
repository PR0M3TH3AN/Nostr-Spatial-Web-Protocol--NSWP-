import { expect, it } from "vitest";
import { DRY, Landscape } from "../src/landscape.js";
import { basin, bedAt } from "../src/voxel/basins.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { drop, resolveMouths } from "../src/voxel/hydrology.js";
import { flares, widening } from "../src/voxel/mouths.js";
import { normalize, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { paintedLevel } from "../src/water-level.js";
import { mended } from "../src/water-mend.js";

const lake: Mark = { kind: "pond", natural: true, after: 0, points: [[0, 0, 3935]], radius: 9000, depth: 1400 };
const river = (points: Mark["points"], joins = true): Mark => ({ kind: "river", natural: true, after: 0, radius: 2000, depth: 600, points, ...(joins ? { joins } : {}) });
const into = (joins = true) => river(Array.from({ length: 24 }, (_, i) => [0, -26000 + i * 1000, 3935]), joins);
const out = (joins = true) => river(Array.from({ length: 24 }, (_, i) => [0, 3000 + i * 1000, 3935]), joins);
const world = (marks: Mark[], half = 32000, sea?: number, edits: unknown[] = []): Recipe =>
  normalize({ seed: 4, boundsMm: [-half, -8000, -half, half, 24000, half], terrain: { heightMm: 0 }, edits, studio: { ...studio(), marks, ...(sea === undefined ? {} : { sea }) } });
const water = (r: Recipe) => { const l = new Landscape(r.boundsMm[3] / 125); l.compile(adjustedStudio(r)!, [], () => true); return l; };
const across = (l: Landscape, z: number, wet = (y: number) => y !== DRY) => {
  let n = 0; for (let x = -12000; x < 12000; x += 250) if (wet(l.level(x + 125, z))) n++; return n / 4;
};

it("opens a river into a lake and out of it, step by step, and leaves the rest of it as wide as it was painted", () => {
  const plain = water(world([lake, into(false), out(false)])), open = water(world([lake, into(), out()]));
  for (const side of [-1, 1]) {
    // From far out to the shore, nine metres from the lake's middle.
    const widths = [22, 18, 14, 12, 11, 10].map((z) => across(open, side * z * 1000 + 125)), before = across(plain, side * 11000 + 125);
    expect(before).toBe(4);
    expect(widths[0]).toBe(4);
    for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1]);
    expect(widths.at(-1)!).toBeGreaterThan(1.6 * before);
  }
  // One level surface over all of it.
  for (let z = -24000; z <= 24000; z += 250) expect(open.level(125, z + 125)).toBe(3935);
});

it("holds the water in at a mouth on every size of map: no edge over lower dry ground, no ground above the water", () => {
  for (const half of [32000, 160000, 320000]) {
    const r = world([lake, into(), out()], half), l = water(r), { top } = fieldReader(r);
    for (let x = -14000; x < 14000; x += 250) for (let z = -20000; z < 20000; z += 250) {
      const y = l.level(x + 125, z + 125);
      if (y === DRY) continue;
      if (Math.hypot(x, z) < 6000) expect(top(x + 125, z + 125)).toBeLessThan(y);
      for (const [a, b] of [[250, 0], [-250, 0], [0, 250], [0, -250]]) {
        if (l.level(x + 125 + a, z + 125 + b) === DRY) expect(top(x + 125 + a, z + 125 + b)).toBeGreaterThan(y - 150);
      }
    }
  }
});

it("cuts the same bed on both sides of a border between two pieces of the largest map", () => {
  // The mouth lies across a border, 32 m pieces apart. Each is cut by itself.
  const move = (m: Mark): Mark => ({ ...m, points: m.points.map(([x, z, y]) => [x - 2000, z + 14000, y]) });
  const plan = basin(world([lake, into(), out()].map(move), 320000))!, small = basin(world([lake, into(), out()].map(move), 160000))!;
  let seen = 0;
  for (let x = -16000; x <= 12000; x += 250) for (let z = -8000; z <= 34000; z += 250) {
    const a = bedAt(plan.cut, x, z), b = bedAt(small.cut, x, z);
    expect(a).toBe(b);
    if (a !== 32767) seen++;
  }
  expect(seen).toBeGreaterThan(4000);
});

it("opens into the sea and builds no banks out there", () => {
  // A beach falling from 4 m to the seabed, and the river running down over it.
  const beach = { id: 1, op: "dig", radiusMm: 30000, pointsMm: [[-60000, 4000, 40000], [60000, 4000, 40000]], profile: { curve: "round", core: 0, height: 2000, noise: 0, scale: 8000 } };
  const edits = [beach, { ...beach, id: 2 }, { ...beach, id: 3 }], bare = world([], 160000, 2500, edits), ground = fieldReader(bare).top;
  let h = Infinity;
  const line = Array.from({ length: 60 }, (_, i) => { const z = -10000 + i * 800; h = Math.min(h, paintedLevel(ground(0, z), 2500, 2500, 600)); return [0, z, h] as [number, number, number]; });
  const r = world([{ ...river(line), after: 3 }], 160000, 2500, edits), { top } = fieldReader(r);
  const coast = r.studio!.marks![0].points.find((p) => p[2] <= 2500)![1];
  expect(resolveMouths(r.studio!.marks!, 2500)[0].flare?.[0].coast).toBeGreaterThan(0);
  for (let x = -14000; x <= 14000; x += 250) for (let z = coast + 3000; z < 38000; z += 250) expect(top(x, z)).toBeLessThanOrEqual(ground(x, z) + 1);
});

it("keeps a waterfall's width, stays inside a small lake, and leaves a river without the mark alone", () => {
  const steep = (fall: number, run: number) => !!drop(fall, run);
  expect(flares(into(false), [lake], undefined, steep)).toBeUndefined();
  expect(flares(river([[0, -26000, 9000], [0, -12000, 9000], [0, -9500, 3935], [0, -3000, 3935]]), [lake], undefined, steep)).toBeUndefined();
  expect(flares(river([[0, -26000, 3935], [0, 0, 3935]]), [{ ...lake, radius: 2200 }], undefined, steep)).toBeUndefined();
  expect(widening(into())).toBeUndefined();
  const plain = [lake, into(false), out(false)];
  expect(resolveMouths(plain)).toEqual(plain);
  expect(world(plain).format ?? 0).toBeLessThan(16);
  // Its own number: the Forge that reads only the strokes' mark (16) would drop this one without a word.
  expect(world([lake, into()]).format).toBe(17);
});

it("is never saved, and an older world gets its mouths with the one press", () => {
  const old = world([lake, into(false), out(false)]), now = normalize(mended(old)!);
  expect(now.studio!.marks!.map((m) => m.joins)).toEqual([undefined, true, true]);
  adjustedStudio(now);
  expect(JSON.stringify(now)).not.toContain("flare");
  expect(mended(now)).toBeUndefined();
});
