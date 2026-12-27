import { expect, it } from "vitest";
import * as T from "three";
import { Coast, type Land } from "../src/coast.js";
import { Landscape } from "../src/landscape.js";
import { adjustedStudio, bedChunks, chunksTouched, fieldReader, keyOf } from "../src/voxel/field.js";
import { changedChannels } from "../src/voxel/basins.js";
import { normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Mark, type Studio } from "../src/voxel/studio.js";
import { stillColumns } from "../src/voxel/touched.js";
import { boxColumns, chunkColumns, shoreColumns, shoreGround } from "../src/voxel/shore-ground.js";

const half = 160000, surf = { surf: 60 };
const pond = (x: number, z: number, radius: number, depth = 900): Mark => ({ kind: "pond", natural: true, after: 0, points: [[x, z, 4000]], radius, depth });
const river: Mark = { kind: "river", natural: true, points: [[-9000, 60000, 5200], [26000, 60500, 4300]], radius: 2000 };
const world = (s: Partial<Studio>, edits: Stroke[] = []) =>
  ({ ...normalize({ seed: 41, terrain: { heightMm: 2500 }, studio: studio() }), studio: { ...studio(), ...s }, boundsMm: [-half, -8000, -half, half, 24000, half], edits }) as Recipe;
const land = (r: Recipe): Land => { const top = fieldReader(r).top; return (columns) => shoreGround(r, top, columns); };
/** What the drawn ground would say under a roof of rock. */
const under = (_x: number, _z: number, ceiling: number) => (ceiling === Infinity ? NaN : 2000);
const planOf = (r: Recipe, plan = new Landscape(half / 125)) => { plan.compile({ ...adjustedStudio(r)!, plants: [] }, [], () => true); return plan; };
const whole = (r: Recipe) => { const c = new Coast(new T.Group()); c.update(planOf(r), under, surf, undefined, land(r)); return c; };
const raise = (id: number, x: number, z: number, height: number, radiusMm = 7000): Stroke =>
  ({ id, op: height > 0 ? "add" : "dig", radiusMm, pointsMm: [[x, 4000, z], [x + 5000, 4000, z + 3000]], profile: { curve: "round", core: 10, height: Math.abs(height), noise: 0, scale: 2000 } });
function keysFor(before: Recipe, after: Recipe) {
  const strokes = [...after.edits.filter((s) => !before.edits.includes(s)), ...before.edits.filter((s) => !after.edits.includes(s))];
  const cuts = changedChannels({ ...before, studio: adjustedStudio(before) }, { ...after, studio: adjustedStudio(after) });
  return { cuts, keys: [...strokes.flatMap((s) => chunksTouched(after, s)), ...bedChunks(after, cuts)].map(keyOf) };
}
function apart(a: Coast, b: Coast) {
  const worst = [0, 0, 0, 0];
  for (let i = 0; i < a.data.length; i++) worst[i % 4] = Math.max(worst[i % 4]!, Math.abs(a.data[i]! - b.data[i]!));
  return worst;
}

it("knows the same shore after every stroke as a full reading, on a sea and beside ponds and a river", { timeout: 60000 }, () => {
  for (const s of [{ sea: 4300, marks: [pond(-60000, -40000, 6000)] }, { marks: [pond(-60000, -40000, 6000), pond(-44000, -40000, 1500), river] }]) {
    let r = world(s), plan = planOf(r);
    const coast = new Coast(new T.Group());
    coast.update(plan, under, surf, undefined, land(r));
    const bank: Stroke[] = [raise(1, -54000, -40000, 1800), raise(2, -50000, -41000, -1600), raise(3, 0, 60000, -1500), raise(4, 80000, 30000, 3000, 14000), raise(5, 156000, 157000, 1500)];
    const steps = [bank.slice(0, 1), bank.slice(0, 2), bank.slice(0, 1), bank.slice(0, 3), bank.slice(0, 5), []];
    for (const edits of steps) {
      const next = { ...r, edits }, { cuts, keys } = keysFor(r, next);
      r = next;
      if (cuts.length) plan = planOf(r, plan);
      coast.update(plan, under, surf, keys, land(r), !!cuts.length);
      expect(apart(coast, whole(r)), `${edits.length} strokes`).toEqual([0, 0, 0, 0]);
    }
  }
});

it("reads only the columns a stroke reaches, and knows the same shore, digging free, taking back and beside the columns' edges", { timeout: 60000 }, () => {
  const free = (id: number, x: number, z: number): Stroke => ({ id, op: "dig", radiusMm: 4000, pointsMm: [[x, 3000, z]] });
  for (const s of [{ sea: 4300, marks: [pond(-60000, -40000, 6000)] }, { marks: [pond(-60000, -40000, 6000), pond(-44000, -40000, 1500), river] }]) {
    let r = world(s), plan = planOf(r), read = 0, left = 0;
    const coast = new Coast(new T.Group()), page: number[] = [];
    coast.update(plan, under, surf, undefined, land(r));
    const bank: Stroke[] = [raise(1, -54000, -40000, 1800), raise(2, -50000, -41000, -1600), raise(3, 0, 60000, -1500), free(4, -52000, -44000), free(5, -44000, 60000),
      // The box of this one ends exactly between two columns.
      free(6, -60000, -44000), { ...raise(7, -61000, -37000, 1200, 3000), pointsMm: [[-61000, 4000, -37000]] }];
    for (const n of [1, 2, 3, 4, 3, 4, 5, 6, 5, 6, 7, 2, 7, 0]) {
      const next = { ...r, edits: bank.slice(0, n) }, { cuts, keys: touched } = keysFor(r, next);
      // The pieces of ground around a stroke come along with it, as they do on a real map: their shore stays as it is.
      const keys = [...new Set(touched.flatMap((k) => { const [x, y, z] = k.split(",").map(Number) as [number, number, number]; return [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [x + dx, y, z + dz].join())); }))];
      const moved = chunkColumns(keys, half);
      const still = cuts.length ? new Set<number>() : stillColumns(r, next, moved);
      r = next;
      if (cuts.length) plan = planOf(r, plan);
      const wanted = [...moved].filter((c) => !still.has(c)), all = land(r);
      read += wanted.length; left += still.size;
      coast.stage(all(wanted), still);
      coast.update(plan, under, surf, keys, (columns) => { page.push(...columns); return all(columns); }, !!cuts.length);
      expect(apart(coast, whole(r)), `${n} strokes`).toEqual([0, 0, 0, 0]);
      if (!cuts.length) expect(still.size, `${n} strokes`).toBeGreaterThan(0);
    }
    // The page itself had nothing to read, and a good part was left alone.
    expect(page).toEqual([]);
    expect(left).toBeGreaterThan(read / 5);
  }
});

it("asks for the ground only where it changed, and for nothing the worker has read", () => {
  const r = world({ sea: 4300 }), top = fieldReader(r).top, plan = planOf(r), asked: number[] = [];
  const page: Land = (columns) => { asked.push(...columns); return shoreGround(r, top, columns); };
  const coast = new Coast(new T.Group()), all = shoreColumns(r.studio, half);
  expect(all).toHaveLength(40 * 40);
  expect(coast.unread(all, half)).toHaveLength(all.length);
  coast.stage(shoreGround(r, top, all));
  coast.update(plan, under, surf, undefined, page);
  expect(asked).toEqual([]);
  expect(coast.side).toBe(320);
  expect(coast.unread(all, half)).toEqual([]);
  // Two layers of one chunk are one column. The page reads it when nobody has.
  const version = coast.texture.version;
  coast.update(plan, under, surf, ["0,0,0", "0,1,0"], page);
  expect(asked).toEqual([20 + 40 * 20]);
  // The same ground again: nothing new goes to the graphics card.
  expect(coast.texture.version).toBe(version);
  coast.update(plan, under, surf, [], page);
  expect(asked).toHaveLength(1);
  // Dry land for a while: afterwards everything is read anew.
  coast.update(undefined, under, surf, [], page);
  expect(coast.unread(all, half)).toHaveLength(all.length);
});

it("sends only the changed rows, but the whole picture until the card has taken one", () => {
  let r = world({ sea: 4300 });
  const plan = planOf(r), coast = new Coast(new T.Group()), sent = () => coast.texture.updateRanges.length;
  coast.update(plan, under, surf, undefined, land(r));
  const step = (edits: Stroke[]) => { const next = { ...r, edits }, { keys } = keysFor(r, next); r = next; coast.update(plan, under, surf, keys, land(r)); };
  step([raise(1, 0, 0, 2500, 3000)]);
  expect(sent()).toBe(0);
  coast.texture.onUpdate!(coast.texture);
  step([raise(1, 0, 0, 2500, 3000), raise(2, 9000, 0, 2500, 3000)]);
  expect(sent()).toBeGreaterThan(20);
  expect(sent()).toBeLessThan(160);
  for (const { start, count } of coast.texture.updateRanges) expect(Math.floor(start / 1280)).toBe(Math.floor((start + count - 1) / 1280));
});

it("lets a puddle join a lake and leave it again", () => {
  const puddle = (c: Coast) => c.data[4 * (160 - 44 + 320 * (160 - 40)) + 1]!;
  const a = world({ marks: [pond(-60000, -40000, 6000), pond(-43500, -39500, 1700)] });
  const b = { ...a, studio: { ...a.studio!, marks: [...a.studio!.marks!, pond(-49000, -40000, 6500)] } } as Recipe;
  const coast = new Coast(new T.Group()), plan = planOf(a);
  coast.update(plan, under, surf, undefined, land(a));
  expect(puddle(coast)).toBe(255);
  for (const [from, to] of [[a, b], [b, a]] as const) {
    coast.update(planOf(to, plan), under, surf, bedChunks(to, changedChannels(from, to)).map(keyOf), land(to), true);
    expect(apart(coast, whole(to))).toEqual([0, 0, 0, 0]);
    expect(puddle(coast) === 255).toBe(to === a);
  }
});

it("tells all of a wide, shallow water when one end of it is dug deep, and again when it is filled", () => {
  // Eighty metres of water ten centimetres deep on a high plain, with a hole at its western end or without.
  const r = world({ sea: 4300 }), plan = planOf(r), n = 40;
  const flat = (hole: boolean): Land => (columns) => {
    const g = shoreGround(r, () => 9000, columns);
    columns.forEach((c, k) => { if (Math.floor(c / n) === 20 && c % n >= 10 && c % n < 20) g.tops.fill(hole && c % n === 10 ? 2000 : 4200, k * 64, k * 64 + 64); });
    return g;
  };
  const fresh = (hole: boolean) => { const c = new Coast(new T.Group()); c.update(plan, under, surf, undefined, flat(hole)); return c; };
  const coast = fresh(false), east = 4 * (158 + 320 * 160) + 1;
  expect(coast.data[east]).toBe(255);
  for (const hole of [true, false]) {
    coast.update(plan, under, surf, ["-10,0,0"], flat(hole));
    expect(coast.data[east] === 255).toBe(!hole);
    expect(apart(coast, fresh(hole))).toEqual([0, 0, 0, 0]);
  }
});

it("finds the water under a roof of rock that somebody dug free, and only there", () => {
  const dug: Stroke = { id: 1, op: "dig", radiusMm: 3000, pointsMm: [[-60000, 4000, 20000]] };
  const r = world({ sea: 4300 }, [dug]), n = 40, c = Math.floor((-60000 + half) / 8000) + n * Math.floor((20000 + half) / 8000);
  const read = shoreGround(r, fieldReader(r).top, [c, 0]);
  expect([...read.hollow]).toEqual([1, 0]);
  const roof: Land = (columns) => { const g = shoreGround(r, fieldReader(r).top, columns); g.tops.fill(9000); return g; };
  const coast = new Coast(new T.Group());
  coast.update(planOf(r), under, surf, undefined, roof);
  const at = (x: number, z: number) => coast.data[4 * (Math.floor((x + half) / 1000) + 320 * Math.floor((z + half) / 1000))];
  expect(at(-60000, 20000)).toBe(Math.round(((2300 + 250) * 255) / 8000));
  expect(at(60000, 20000)).toBe(0);
});

it("counts columns from the map's corner, and none beyond its edges", () => {
  expect([...chunkColumns(["-20,0,-20", "19,3,19", "20,0,0"], half)]).toEqual([0, 1599]);
  expect([...boxColumns([[-half - 5000, -half, -half + 8500, -half + 100]], half)]).toEqual([0, 1]);
  const s = { ...studio(), marks: [pond(0, 0, 2000)] }, near = shoreColumns(s, half);
  expect(near.length).toBeLessThan(20);
  expect(near).toContain(20 + 40 * 20);
  expect(shoreColumns(s, half, (c) => c === 20 + 40 * 20)).toHaveLength(1);
  expect(shoreColumns(studio(), half)).toEqual([]);
  const floating = world({ sea: 4300, motion: { ground: false } } as Partial<Studio>);
  expect(shoreGround(floating, () => 0, [3]).tops.every((y) => y === -Infinity)).toBe(true);
});
