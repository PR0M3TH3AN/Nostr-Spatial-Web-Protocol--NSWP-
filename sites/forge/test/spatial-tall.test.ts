import { expect, it } from "vitest";
import { unpackDistrict, packDistrict } from "../src/atlas-document.js";
import { checked, thumbnail } from "../src/library.js";
import type { Pin } from "../src/release-codec.js";
import { compose, footprint, partition, readScene, type Row } from "../src/spatial-pages.js";
import { sha256Hex } from "../src/voxel/canonical.js";
import { normalize, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";

const T = 320000;
const stroke = (id: number, radiusMm: number, x = 120000) => ({ id, op: "add", radiusMm, pointsMm: [[x, 4000, 120000]], profile: { curve: "round", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } });
/** A map from -128 to 384 m that is one because of its coarse strokes, all of them too narrow to be part of the silhouette. */
const world = (put: Partial<Studio>, edits = [stroke(1, 6000), stroke(2, 6000, -90000)]) => normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T],
  terrain: { baseMm: 4000, heightMm: 0 }, studio: { ...studio(), ...put }, edits } as unknown as Recipe);
const high: [string, Partial<Studio>][] = [
  ["a lamp at 200 m", { lights: [{ x: 0, y: 200000, z: 0, power: 30, range: 8000, color: 0xffcc88 }] }],
  ["a lamp at -60 m", { lights: [{ x: 0, y: -60000, z: 0, power: 30, range: 8000, color: 0xffcc88 }] }],
  ["a sea at 200 m", { sea: 200000 }],
  ["nothing", {}],
];

it.each(high)("a tall map with narrow coarse strokes stays one in every part of its files, with %s", async (_, put) => {
  const r = world(put), { scene, pages } = partition(r);
  expect(scene.base.edits.map((e) => e.id)).toEqual([1]);
  const local = readScene(JSON.parse(JSON.stringify(scene)), r.seed);
  expect([local.base.boundsMm[1], local.base.boundsMm[4]]).toEqual([-128000, 384000]);
  const regions = new Map<Pin, Row[]>(pages.map(({ cell, part, rows }) => [{ slot: "tile", hash: "", url: "", bytes: 0, decoded: 0,
    region: { cell, part, bounds: footprint(rows), count: rows.filter(([key]) => key === "edits").length } } as Pin, structuredClone(rows)]));
  // While it loads: none of the pages, and each of them alone.
  compose(local, new Map());
  for (const page of regions) compose(local, new Map([page]));
  expect(recipeText(compose(local, regions, true))).toBe(recipeText(r));
});

it("opens such a world from its files again", async () => {
  const files = new Map<string, Uint8Array>();
  const store = {
    async read(hash: string) { return files.get(hash)!; },
    async put(bytes: Uint8Array) { const hash = await sha256Hex(bytes); files.set(hash, bytes); return hash; },
  };
  for (const [, put] of high) {
    const recipe = checked({ ...world(put), district: [0, 0] });
    const doc = { recipe, info: { name: "Peak", world: "d".repeat(24), seed: 4, date: 1, parent: null, thumb: thumbnail([], recipe), root: await stateRoot(recipe), count: recipe.edits.length } };
    expect(await unpackDistrict(store as never, await packDistrict(store as never, doc as never))).toEqual(doc);
  }
});
