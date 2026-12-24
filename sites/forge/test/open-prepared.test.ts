// A world whose plants, roads and water come from the worker stands exactly as one planted on the page.
import { expect, it, vi } from "vitest";
import { Group, Scene } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Forge } from "../src/forge.js";
import { checked } from "../src/library.js";
import { packPlants, prepareCover, type WorkerCover } from "../src/region-cover.js";
import { RegionMaps } from "../src/region-stage.js";
import { stressWorld640 } from "../src/stress640.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import type { Recipe } from "../src/voxel/recipe.js";

const world = checked(stressWorld640());
const empty = (r: Recipe) => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.halfExtent = r.boundsMm[3];
  b.maxHeightM = r.boundsMm[4] / 1000;
  b.terrain = fieldReader(r).top;
  return b;
};
// As the end of opening does it.
const open = (b: Blockout, r: Recipe, o?: { cover: WorkerCover; maps: RegionMaps }) => {
  b.apply(r.studio!);
  b.resolvedLand(adjustedStudio(r), false);
  b.refreshPlants(true, false, undefined, false, o?.cover, o?.maps);
};
type Grown = { key: string; trunk: number; top: number; matrix: { elements: number[] }; tint: { r: number; g: number; b: number } };
const plants = (b: Blockout) => (b.planting as unknown as { instances: Grown[] }).instances.map((p) => [p.key, p.trunk, p.top, ...p.matrix.elements, p.tint.r, p.tint.g, p.tint.b].join());
const fromWorker = () => {
  const cover: WorkerCover = prepareCover(world);
  cover.packedPlants = packPlants(cover.plants);
  cover.plants = [];
  return cover;
};
type Inside = { stageOpening(r: Recipe, answers: [], cover: WorkerCover, valid: () => boolean): Promise<{ cover: WorkerCover; maps: RegionMaps } | undefined> };
const renderer = { xr: { isPresenting: false }, initTexture: vi.fn() };
/** A Forge with nothing but what this step uses, and pictures drawn as fast as they are asked for. */
const forge = (b: Blockout, draws = true) => {
  const scene = new Scene(), f = Object.assign(Object.create(Forge.prototype), { blockout: b, kit: { scene }, renderer: draws ? renderer : null }) as Inside & { preparing?: { frame(): void } };
  return { f, frames: setInterval(() => f.preparing?.frame(), 0) };
};

it.each([["in slices", true], ["before any picture was drawn", false]])("the same plants, ground picture and water, %s", async (_, draws) => {
  const plain = empty(world), ready = empty(world), { f, frames } = forge(ready, draws);
  open(plain, world);
  const got = (await f.stageOpening(world, [], fromWorker(), () => true))!;
  clearInterval(frames);
  expect(!!got.maps.vegetation).toBe(draws);
  open(ready, world, got);
  got.maps.dispose();
  expect(plants(plain).length).toBeGreaterThan(1000);
  expect(plants(ready)).toEqual(plants(plain));
  expect(ready.plan!.atlas).toEqual(plain.plan!.atlas);
  expect(ready.plan!.roads.data).toEqual(plain.plan!.roads.data);
}, 60000);

it("given up halfway, nothing is left behind", async () => {
  const b = empty(world), { f, frames } = forge(b), cover = fromWorker(), dispose = vi.spyOn(RegionMaps.prototype, "dispose");
  let asked = 0;
  expect(await f.stageOpening(world, [], cover, () => ++asked < 6)).toBeUndefined();
  clearInterval(frames);
  expect([dispose.mock.calls.length, f.preparing]).toEqual([1, undefined]);
  expect(plants(b)).toEqual([]);
}, 60000);
