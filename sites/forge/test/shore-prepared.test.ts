// A shore worked out by the worker is the one the page would have worked out, figure for figure.
import { expect, it, vi } from "vitest";
import { Group, Scene } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Coast } from "../src/coast.js";
import { land, type Landed } from "../src/landing-job.js";
import { checked } from "../src/library.js";
import { palmBay } from "../src/palm-bay.js";
import { prepareCover, prepareShore } from "../src/region-cover.js";
import { stressWorld640 } from "../src/stress640.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { COLUMN, shoreColumns, shoreGround } from "../src/voxel/shore-ground.js";
import { recipeText, type Recipe } from "../src/voxel/recipe.js";
import type { Block } from "../src/voxel/studio.js";

const bellwater = checked(stressWorld640()), bay = checked(palmBay());
const change = (r: Recipe, studio: Partial<NonNullable<Recipe["studio"]>>, edits = r.edits): Recipe => ({ ...r, edits, studio: { ...r.studio!, ...studio } });
const ground = (r: Recipe) => shoreGround(r, fieldReader(r).top, shoreColumns(adjustedStudio(r), r.boundsMm[3]));
const page = () => new Blockout(new Scene(), new Group(), groundMaterial());
/** Opens a world as the page does at the end, with or without what the worker made. */
function open(b: Blockout, r: Recipe, worked: boolean) {
  const cover = prepareCover(r), read = ground(r), ready = worked ? prepareShore(r, cover.plan, read) : undefined, { coast } = b.water, { top } = fieldReader(r);
  b.halfExtent = r.boundsMm[3];
  b.maxHeightM = r.boundsMm[4] / 1000;
  b.terrain = top;
  b.bed = (x, z) => top(x, z);
  b.shore = (columns) => shoreGround(r, top, columns);
  b.apply(r.studio!);
  b.resolvedLand(adjustedStudio(r), true);
  coast.stage(read);
  coast.prepare(ready && { plan: cover.plan, ready });
  const near = vi.spyOn(Coast.prototype as unknown as { near(r: { x0: number; x1: number; z0: number; z1: number }): void }, "near");
  b.refreshPlants(true, false, undefined, false, cover);
  /** How much of the shore the page worked out itself. */
  const share = near.mock.calls.reduce((sum, [r]) => sum + (r.x1 - r.x0 + 1) * (r.z1 - r.z0 + 1), 0) / coast.side ** 2;
  near.mockRestore();
  return { ready, share };
}
type Inside = Record<"data" | "levels" | "ground" | "known" | "hollow" | "puddles" | "rolls" | "asked", unknown>;
const found = (b: Blockout) => {
  const { coast } = b.water, { data, levels, ground, known, hollow, puddles, rolls, asked } = coast as unknown as Inside, reach = coast.reach.pack();
  expect(coast.texture.image.data).toBe(data);
  expect((coast.reach.texture.image as { data: unknown }).data).toBe(reach.data);
  return { data, levels, ground, known, hollow, puddles, rolls, asked, reach: asked ? reach : reach.parted, turn: coast.reach.turn.value };
};
const same = (a: Blockout, b: Blockout) => {
  const x = found(a), y = found(b);
  for (const k of Object.keys(x) as (keyof typeof x)[]) expect(y[k], k).toEqual(x[k]);
};
const pond = bellwater.studio!.marks!.find((m) => m.kind === "pond")!;

it.each([
  ["Palm Bay, a rolling sea", bay],
  ["Bellwater, ponds and a river", bellwater],
  ["a still sea", change(bay, { paint: { ...bay.studio!.paint!, waterFX: { ...bay.studio!.paint!.waterFX, surf: undefined } } })],
  ["a lake with settings of its own", change(bellwater, { waters: [{ x: pond.points[0]![0], z: pond.points[0]![1], look: "Marsh" }] })],
])("%s", (_, r) => {
  const plain = page(), ready = page();
  expect(open(plain, r, false).share).toBeGreaterThan(0.03);
  const { ready: made, share } = open(ready, r, true);
  expect(made).toBeDefined();
  expect(share).toBe(0);
  same(plain, ready);
}, 60000);

it("also where another world was open before, and goes on from there", () => {
  const plain = page(), ready = page();
  for (const r of [bay, bellwater, bay]) { open(plain, r, false); open(ready, r, true); }
  same(plain, ready);
  // Then somebody digs at the shore: both read the same few places again.
  for (const b of [plain, ready]) {
    const { water, bed, shore, plan } = b as unknown as { water: Blockout["water"]; plan: Parameters<Coast["update"]>[0] } & Pick<Blockout, "bed" | "shore">;
    water.coast.update(plan, bed!, water.shoreFX, ["0,0,0", "1,0,0"], (c) => { const g = shore!(c); return { ...g, tops: g.tops.map((y) => y - 1500) }; });
  }
  same(plain, ready);
}, 90000);

it("water under a roof of rock is found by the page", () => {
  // The worker sees the hill. The page looks under it, here at two places far apart, and finds water in one.
  const read = ground(bay), r = change(bay, {}), n = (2 * bay.boundsMm[3]) / COLUMN, column = 20 + 20 * n, i = read.columns.indexOf(column);
  const hill = { ...read, tops: read.tops.slice(), hollow: read.hollow.slice() };
  hill.tops.fill(bay.studio!.sea! + 9000, i * 64, i * 64 + 64);
  hill.hollow[i] = 1;
  const { plan } = prepareCover(r), under = (x: number, z: number) => (Math.floor((x + plan.half) / COLUMN) + n * Math.floor((z + plan.half) / COLUMN) === column ? bay.studio!.sea! - 3000 : NaN);
  const shores = [undefined, prepareShore(r, plan, hill)!].map((ready) => {
    const coast = new Coast(new Group());
    coast.stage(hill);
    coast.prepare(ready && { plan, ready });
    coast.update(plan, under, { surf: 1 }, undefined, () => { throw Error("Everything is read."); });
    return coast.pack();
  });
  expect(shores[1]).toEqual(shores[0]);
  const k = 20 * 8 + 4 + (20 * 8 + 4) * 640;
  expect([shores[1]!.levels[k]! - shores[1]!.ground[k]!, shores[1]!.known[column]]).toEqual([3000, 1]);
}, 60000);

it("isn't taken for another plan or another kind of sea", () => {
  const { plan } = prepareCover(bay), read = ground(bay), ready = prepareShore(bay, plan, read)!;
  for (const [of, surf, taken] of [[plan, 1, true], [plan, undefined, false], [prepareCover(bay).plan, 1, false]] as const) {
    const coast = new Coast(new Group());
    coast.stage(read);
    coast.prepare({ plan: of, ready });
    coast.update(plan, () => NaN, { surf });
    expect(coast.pack().data === ready.data).toBe(taken);
    expect(coast.pack().rolls).toBe(!!surf);
  }
}, 60000);

/** A room on Palm Bay whose ground is levelled round it, in the first place that lies like this over the sea (m). */
function room(low: number, high: number): Block {
  const { top } = fieldReader(bay), sea = bay.studio!.sea!;
  for (let x = -300; x <= 290; x += 6) for (let z = -300; z <= 290; z += 6) {
    const at = [-7, 0, 7].flatMap((u) => [-6, 0, 6].map((v) => (top((x + u) * 1000, (z + v) * 1000) - sea) / 1000)), least = Math.min(...at), most = Math.max(...at);
    if (least >= low && most <= high && most - least > 0.2) return { type: "room", x: x * 1000 - 4000, z: z * 1000 - 3000, w: 8000, d: 6000, y: Math.round(sea + most * 1000 + 60), h: 3000, thickness: 200, finish: "gray", base: 500, blend: 1500 };
  }
  throw Error("no such place");
}
/** What the page does with a change of the building: at once with everything looked at again, or as a landing in steps does. */
function builds(b: Blockout, r: Recipe, a: Landed, steps: boolean) {
  const cover = prepareCover(r, true), { top } = fieldReader(r);
  delete (cover as Partial<typeof cover>).bed;
  if (steps) delete cover.water;
  b.terrain = top;
  b.bed = (x, z) => top(x, z);
  b.shore = (columns) => shoreGround(r, top, columns);
  b.apply(r.studio!, true, cover);
  b.resolvedLand(adjustedStudio(r), !steps);
  b.waterStays = steps;
  b.refreshPlants(a.keys.length > 0, !a.keys.length, a.keys, false, cover);
  b.waterStays = false;
}
const surface = (b: Blockout) => { const { geometry } = (b.water as unknown as { mesh: { geometry: { index: { array: ArrayLike<number> } | null; attributes: Record<string, { array: ArrayLike<number> }> } } }).mesh; return { index: geometry.index?.array, ...Object.fromEntries(Object.entries(geometry.attributes).map(([k, v]) => [k, v.array])) }; };

it("a house on dry ground by the sea changes no water, and the landing in steps leaves it byte for byte as the old way makes it", async () => {
  const dry = room(3, 9), text = recipeText(bay), of = (blocks: Block[]) => change(bay, { blocks });
  const lands = async (blocks: Block[], first?: true) => await land({ ...(first ? { text } : {}), change: { blocks }, gone: [] }) as Landed;
  const up = await lands([dry], true);
  expect([up.why, up.wet, up.keys.length > 0]).toEqual([undefined, false, true]);
  const old = page(), stepped = page();
  open(old, bay, true); open(stepped, bay, true);
  const was = found(stepped), looked = vi.spyOn(stepped.water.coast, "update");
  builds(old, checked(of([dry])), up, false);
  builds(stepped, checked(of([dry])), up, true);
  expect(looked).not.toHaveBeenCalled();
  const water = ({ data, levels, hollow, puddles, rolls, asked, reach }: ReturnType<typeof found>) => ({ data, levels, hollow, puddles, rolls, asked, reach });
  expect(water(found(stepped))).toEqual(water(found(old)));
  expect(water(found(stepped))).toEqual(water(was));
  expect(surface(stepped)).toEqual(surface(old));
  // A piece that cuts nothing, then somebody digs at the shore: both know the same ground again.
  const lamp = checked(change(bay, { blocks: [dry], lights: [{ x: 0, y: 12000, z: 0, color: 0xffffff, power: 80, range: 7000 }] })), none = { ...up, keys: [] };
  builds(old, lamp, none, false);
  builds(stepped, lamp, none, true);
  expect(looked).not.toHaveBeenCalled();
  for (const b of [old, stepped]) {
    const { water: w, bed, shore, plan } = b as unknown as { water: Blockout["water"]; plan: Parameters<Coast["update"]>[0] } & Pick<Blockout, "bed" | "shore">;
    w.coast.update(plan, bed!, w.shoreFX, ["0,0,0", "1,0,0"], (c) => shore!(c));
  }
  same(old, stepped);
}, 90000);
it("a house at the water's edge or in the sea does", async () => {
  const text = recipeText(bay);
  const edge = await land({ text, change: { blocks: [room(-1.2, 1.2)] }, gone: [] }) as Landed, sea = await land({ change: { blocks: [room(-3.5, -1)] }, gone: [] }) as Landed;
  expect([edge.why, edge.wet, sea.why, sea.wet]).toEqual([undefined, true, undefined, true]);
}, 90000);
