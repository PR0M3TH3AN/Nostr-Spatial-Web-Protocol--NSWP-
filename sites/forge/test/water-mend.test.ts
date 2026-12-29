import { expect, it } from "vitest";
import { DRY, Landscape } from "../src/landscape.js";
import { highWater, openBanks, waterJoins } from "../src/new-kinds.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { FORMAT, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { canMend, mended, mendWords, unjoined } from "../src/water-mend.js";

// A lake at 3.9 m on flat ground at 4 m, and a river painted out of it the old way: at the height of the lake's bed.
const lake: Mark = { kind: "pond", natural: true, after: 0, points: [[0, 0, 3900]], radius: 6000, depth: 1200 };
const trench: Mark = { kind: "river", natural: true, after: 0, radius: 1800, depth: 500,
  points: Array.from({ length: 19 }, (_, i) => [0, 2000 + i * 1000, 2700]) };
const dig = (z: number, id = 1): Stroke => ({ id, op: "dig", radiusMm: 4000, pointsMm: [[0, 3700, z]],
  profile: { curve: "round", height: 900, core: 20, noise: 0, scale: 8000 } });
const world = (marks: Mark[], edits: Stroke[] = [], sea?: number) =>
  normalize({ seed: 4, terrain: { heightMm: 0 }, edits, studio: { ...studio(), marks, ...(sea === undefined ? {} : { sea }) } });
const water = (r: Recipe) => { const l = new Landscape(); l.compile(adjustedStudio(r)!, [], () => true); return l; };
const fall = (r: Recipe, from: number, to: number) => {
  const l = water(r); let most = 0;
  for (let z = from; z < to; z += 250) {
    const a = l.level(125, z), b = l.level(125, z + 250);
    if (a !== DRY && b !== DRY) most = Math.max(most, Math.abs(a - b));
  }
  return most;
};

it("opens an older world exactly as it was left: a stroke without the mark moves the water as it did", () => {
  // Heights of the Forge that was live before the mark (build eb8cd487), for the same strokes.
  const r = world([lake, { ...trench, points: [[0, 2000, 3900], [0, 12000, 3900], [0, 20000, 3300]] }], [dig(7000), dig(7000, 2), dig(-6000, 3)]);
  expect(r.format ?? 0).toBeLessThan(16);
  const l = water(r), { top } = fieldReader(r);
  expect([5125, 6125, 7125, 8125, 10125, 14125].map((z) => l.level(125, z))).toMatchInlineSnapshot(`
    [
      3900,
      3544,
      3540,
      3540,
      3540,
      3476,
    ]
  `);
  expect([-9000, -7000, -6000, -5000, 5000, 7000, 9000, 11000].map((z) => top(0, z))).toMatchInlineSnapshot(`
    [
      3791,
      3167,
      3975,
      3121,
      2908,
      2680,
      2794,
      3040,
    ]
  `);
});

it("lays a river that ran out of a lake as a trench at the lake's height, and marks every stroke beside the water", () => {
  const old = world([lake, trench], [dig(7000), dig(-28000, 2)]);
  expect(canMend(old)).toBe(true);
  expect(unjoined(old).map((s) => s.id)).toEqual([1]);
  expect(fall(old, 4000, 9000)).toBeGreaterThan(900);
  const now = normalize(mended(old)!);
  expect(now.format).toBe(17);
  expect(world([lake], [{ ...dig(7000), joins: true }]).format).toBe(16);
  expect(now.edits.map((s) => s.joins)).toEqual([true, undefined]);
  expect(now.studio!.marks![1].points.every((p) => p[2] === 3900 || p[2] === 3935)).toBe(true);
  expect(fall(now, 4000, 9000)).toBeLessThan(120);
  // The old world itself is untouched, and nothing is left to mend.
  expect(old.studio!.marks![1]).toEqual(trench);
  expect(canMend(now)).toBe(false);
  expect(mended(now)).toBeUndefined();
});

it("leaves water alone that meets no other water, inland above the sea too", () => {
  const brook: Mark = { ...trench, points: [[0, 9000, 3600], [0, 15000, 3500], [0, 21000, 3400]] };
  for (const sea of [undefined, 1500]) {
    const r = world([lake, brook], [], sea);
    expect(canMend(r)).toBe(false);
    expect(mended(r)).toBeUndefined();
  }
});

it("a Forge from before the mark refuses such a world by name, and this one writes it", () => {
  expect(FORMAT).toBeGreaterThanOrEqual(17);
  expect(waterJoins.open).toBe(true);
  expect(() => normalize({ seed: 4, edits: [{ ...dig(0), joins: false }] })).toThrow("Invalid water setting.");
});

it("says how many rivers and lakes it joined, and when nothing needed it", () => {
  const far: Mark = { ...lake, points: [[20000, -20000, 3900]] };
  const old = world([lake, trench, far], [dig(7000)]), now = mended(old)!;
  expect(mendWords(old, now)).toBe("1 river and 1 lake joined.");
  const both = world([lake, { ...trench, joins: true, points: [[0, 2000, 3900], [0, 20000, 3900]] }, far], [dig(-6000), { ...dig(-20000, 2), pointsMm: [[20000, 3700, -20000]] }]);
  expect(mendWords(both, mended(both))).toMatch(/2 lakes joined\.$/);
  expect(mended(now)).toBeUndefined();
  expect(canMend(now)).toBe(false);
  expect(mendWords(now, undefined)).toBe("Nothing here needed it.");
});

it("leaves out a river that falls into the lake: nothing about it would change", () => {
  const falling: Mark = { ...trench, points: [[0, -26000, 9000], [0, -12000, 9000], [0, -9500, 3935], [0, -3000, 3935]] };
  const calm: Mark = { ...trench, points: [[0, 2000, 3900], [0, 20000, 3900]] };
  expect([canMend(world([lake, falling])), mended(world([lake, falling]))]).toEqual([false, undefined]);
  const old = world([lake, falling, calm]), now = mended(old)!;
  expect(now.studio!.marks!.map((m) => m.joins)).toEqual([undefined, undefined, true]);
  expect(mendWords(old, now)).toMatch(/^1 river /);
});

// Land at 6 m, and a seabed west of x = 0 under a sea at 2 m.
const shore = Array.from({ length: 6 }, (_, i): Stroke => ({ id: i + 1, op: "dig", radiusMm: 16000, pointsMm: [[-16000, 6000 - i * 1500, -30000], [-16000, 6000 - i * 1500, 30000]],
  profile: { curve: "round", core: 40, height: 1500, noise: 0, scale: 8000 } }));
const coastal = (marks: Mark[]) => normalize({ seed: 4, terrain: { baseMm: 6000, heightMm: 0 }, edits: shore, studio: { ...studio(), sea: 2000, marks } });

it("runs an older river that stops just short of the sea on into it, in one press", () => {
  const short: Mark = { kind: "river", joins: true, natural: true, after: 6, radius: 2000, depth: 700, points: [[16000, 0, 5935], [8000, 0, 5900], [500, 0, 5800]] };
  const old = coastal([short]);
  expect(canMend(old)).toBe(true);
  const now = mended(old)!;
  expect(now.studio!.marks![0]!.points.at(-1)![2]).toBeLessThan(2000);
  expect(now.studio!.marks![0]!.points.slice(0, 3)).toEqual(short.points);
  expect(normalize(now).format).toBe(17);
  expect(mendWords(old, now)).toBe("1 river joined.");
  expect(canMend(now)).toBe(false);
  // One that ends inland, on purpose, is left alone.
  expect(canMend(coastal([{ ...short, points: [[24000, 0, 5935], [14000, 0, 5900]] }]))).toBe(false);
});

it("opens an older pond that stands in the sea only once such ponds can be written", () => {
  const dam = coastal([{ kind: "pond", natural: true, after: 6, radius: 5000, depth: 900, points: [[4000, 0, 5935], [-12000, 0, 5935]] }]);
  openBanks.open = false;
  expect(canMend(dam)).toBe(false);
  expect(mended(dam)).toBeUndefined();
  openBanks.open = true;
  try {
    const old = structuredClone(dam), now = mended(old)!;
    expect(canMend(structuredClone(dam))).toBe(true);
    expect(now.studio!.marks![0]!).toMatchObject({ joins: 2, points: [[4000, 0, 2000], [-12000, 0, 2000]] });
    const a = fieldReader(old), b = fieldReader(normalize(now));
    expect(a.top(-17500, 0)).toBeGreaterThan(5000);
    expect(b.top(-17500, 0)).toBeLessThan(0);
  } finally { openBanks.open = true; }
});

it("doesn't look for water to mend again while somebody only digs", () => {
  const short: Mark = { kind: "river", joins: true, natural: true, after: 6, radius: 2000, depth: 700, points: [[24000, 0, 5935], [14000, 0, 5900]] };
  const old = coastal([short]);
  expect(canMend(old)).toBe(false);
  // The ground is only read through a world's strokes: one that can't be read shows that nobody does.
  const next = { ...old, edits: [...old.edits, new Proxy({ ...dig(20000), id: 7, joins: true as const }, { get: (s, k) => { if (k === "pointsMm" || k === "profile") throw Error("read again"); return Reflect.get(s, k); } })] };
  expect(canMend(next)).toBe(false);
});

it("mends a river at a steep, deep shore without writing a level that only a newer Forge reads", () => {
  highWater.open = openBanks.open = false;
  try {
    // On a tall map the seabed goes down two metres for each metre out, to 30 m under the sea.
    const cliff: Stroke = { id: 1, op: "dig", radiusMm: 64000, pointsMm: [[-64000, 3000, -30000], [-64000, 3000, 30000]], profile: { curve: "linear", core: 74, height: 33000, noise: 0, scale: 8000, pitchMm: 1000 } };
    const short: Mark = { kind: "river", joins: true, natural: true, after: 1, radius: 3500, depth: 700, points: [[20000, 0, 2935], [10000, 0, 2935], [1000, 0, 2935]] };
    const old = normalize({ seed: 4, boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000], terrain: { baseMm: 3000, heightMm: 0 }, edits: [cliff], studio: { ...studio(), sea: 0, marks: [short] } });
    expect([old.format, canMend(old)]).toEqual([17, true]);
    const now = normalize({ ...mended(old)!, format: undefined }), end = now.studio!.marks![0]!.points.at(-1)!;
    expect([now.format, end[2]]).toEqual([17, -8000]);
    expect(canMend(now)).toBe(false);
  } finally { highWater.open = openBanks.open = true; }
});
