import { stressWorld640 } from "../src/stress640.js";
import { expect, it } from "vitest";
import { WorldAtlas, type AtlasStore } from "../src/world-atlas.js";
import { packDistrict } from "../src/atlas-document.js";
import {
  districtChanges,
  editDistrict,
  readDistrict,
} from "../src/atlas-editor.js";
import {
  newRecipe,
  normalize,
  stateRoot,
  type Recipe,
  type Stroke,
} from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { sha256Hex } from "../src/voxel/canonical.js";
import { thumbnail, checked, type Document } from "../src/library.js";

async function document(source: Recipe): Promise<Document> {
  const recipe = checked(source);
  return {
    recipe,
    info: {
      name: "Atlas",
      world: "e".repeat(24),
      seed: recipe.seed,
      date: 1,
      parent: null,
      thumb: thumbnail([], recipe),
      root: await stateRoot(recipe),
      count: recipe.edits.length,
    },
  };
}
function storage() {
  const data = new Map<string, Uint8Array>();
  const store: AtlasStore = {
    async read(hash) {
      const b = data.get(hash);
      if (!b) throw Error("Not stored.");
      return b;
    },
    async put(bytes) {
      const hash = await sha256Hex(bytes);
      data.set(hash, bytes);
      return hash;
    },
  };
  return new WorldAtlas(store, null);
}
const edge: Stroke = {
  id: 1,
  op: "add",
  radiusMm: 2100,
  pointsMm: [[319900, 4100, 3000]],
};
const whole: Stroke = {
  ...edge,
  pointsMm: [
    [-320000, 4100, 7000],
    [320000, 4100, 7000],
  ],
};

it("saves in both directions, handles repeated gestures and undo, and never restamps unchanged shared rows", async () => {
  const r = newRecipe(325, 640);
  r.edits = [edge, { ...edge, id: 2 }];
  const doc = await document(r);
  const east = await editDistrict(storage(), doc, "Creek", [1, 0]);
  expect(east.current.recipe.studio).toBeUndefined();
  expect(east.current.recipe.edits.map((s) => s.pointsMm[0])).toEqual([
    [-320100, 4100, 3000],
    [-320100, 4100, 3000],
  ]);
  const back = await editDistrict(east.atlas, east.current, "Creek", [-1, 0]);
  expect(back.current.recipe.edits).toEqual(r.edits);
  expect(back.atlas.root).toBe(east.atlas.root);
  const revised = structuredClone(east.current);
  revised.recipe.edits.pop();
  const undo = await editDistrict(east.atlas, revised, "Creek", [-1, 0]);
  expect(undo.current.recipe.edits).toEqual([edge]);
  expect(undo.current.info.parent).toBe(back.current.info.root);
  expect((await readDistrict(east.atlas, [0, 0]))?.recipe.edits).toEqual(
    r.edits,
  );
  const redo = await editDistrict(undo.atlas, east.current, "Creek", [-1, 0]);
  expect(redo.current.recipe.edits).toEqual(r.edits);
  const dig: Stroke = {
    ...edge,
    id: 3,
    op: "dig",
    pointsMm: [[-319000, 4200, 4000]],
  };
  const fromEast = structuredClone(east.current);
  fromEast.recipe.edits.push(dig);
  const west = await editDistrict(redo.atlas, fromEast, "Creek", [-1, 0]);
  expect(west.current.recipe.edits.at(-1)).toEqual({
    ...dig,
    pointsMm: [[321000, 4200, 4000]],
  });
  expect((await readDistrict(west.atlas, [1, 0]))?.recipe.edits.at(-1)).toEqual(
    dig,
  );
});

it("creates a clean Studio neighbour with optional fields omitted and excludes unrelated objects", async () => {
  const r = newRecipe(128, 640);
  r.studio = { ...studio(), plants: [{ kind: "oak", x: 0, z: 0 }], sun: 126 };
  const result = await editDistrict(
    storage(),
    await document(r),
    "Blank",
    [0, 1],
  );
  expect(result.current.recipe.studio).toEqual({ ...studio(), sun: 126 });
  expect(
    (await readDistrict(result.atlas, [0, 0]))?.recipe.studio?.plants,
  ).toEqual(r.studio.plants);
  expect(result.current.recipe.district).toEqual([0, 1]);
  expect(
    (await editDistrict(result.atlas, result.current, "Blank")).atlas.root,
  ).toBe(result.atlas.root);
});

it("propagates a full-width brush and its undo from the district two cells away", async () => {
  const r = newRecipe(41, 640);
  r.edits = [whole];
  const east = await editDistrict(storage(), await document(r), "Path", [1, 0]);
  const west = await readDistrict(east.atlas, [-1, 0]);
  expect(west!.recipe.edits[0].pointsMm).toEqual([
    [320000, 4100, 7000],
    [960000, 4100, 7000],
  ]);
  const revised = structuredClone(east.current);
  revised.recipe.edits = [];
  const undo = await editDistrict(east.atlas, revised, "Path");
  for (const x of [-1, 0, 1])
    expect((await readDistrict(undo.atlas, [x, 0]))?.recipe.edits).toEqual([]);
  expect(await undo.atlas.get(2, 0)).toBeUndefined();
});

it("enumerates giant radius neighbours by swept contact, preserving the sculpting workload guard", async () => {
  const r = newRecipe(82, 640);
  const giant: Stroke = {
    ...edge,
    radiusMm: 1000000,
    pointsMm: [[0, 4000, 0]],
  };
  const changes = districtChanges([], [giant], [0, 0]);
  expect(changes).toHaveLength(12);
  expect(changes.some((c) => c.dx === 2 && c.dz === 1)).toBe(false);
  const east = changes.find((c) => c.dx === 2 && c.dz === 0)!;
  expect(east.added[0].pointsMm).toEqual([[-1280000, 4000, 0]]);
  for (const { dx, dz, added } of changes)
    expect(normalize({ ...r, district: [dx, dz], edits: added }).edits).toEqual(
      added,
    );
  const far = districtChanges(east.added, [], [0, 0]);
  expect(
    far.find((c) => c.dx === -4 && c.dz === 0)?.removed[0].pointsMm,
  ).toEqual([[1280000, 4000, 0]]);
  expect(() =>
    normalize({
      ...r,
      district: [2, 0],
      edits: [{ ...giant, pointsMm: [[-1600001, 2000, 0]] }],
    }),
  ).toThrow();
  const base = await document(r);
  const atlas = storage();
  base.recipe.edits = [giant];
  await expect(editDistrict(atlas, base, "Budget")).rejects.toThrow(
    /sculpting budget/,
  );
  expect(atlas.root).toBeNull();
});

it("propagates corner edits to four cells and refuses a wrong address, missing copy or changed terrain", async () => {
  const r = newRecipe(71, 640);
  r.district = [0, 0];
  r.edits = [{ ...edge, pointsMm: [[319900, 4200, -319900]] }];
  const source = await document(r);
  const empty = storage();
  const index = await packDistrict(empty.store, source);
  const wrong = await empty.update([{ x: 0, z: 1, release: index }]);
  await expect(readDistrict(wrong, [0, 1])).rejects.toThrow(/mismatch/);
  const first = await editDistrict(empty, source, "Four");
  for (const x of [0, 1])
    for (const z of [0, -1])
      expect(
        (await readDistrict(first.atlas, [x, z]))?.recipe.edits,
      ).toHaveLength(1);
  const damaged = await first.atlas.update([{ x: 1, z: -1, release: null }]);
  const undo = structuredClone(first.current);
  undo.recipe.edits = [];
  await expect(editDistrict(damaged, undo, "Four")).rejects.toThrow(
    /Missing shared/,
  );
  await expect(
    editDistrict(first.atlas, first.current, "Four", [1, -1]),
  ).rejects.toThrow(/step/);
  undo.recipe.terrain.baseMm++;
  await expect(editDistrict(first.atlas, undo, "Four")).rejects.toThrow(
    /terrain base/,
  );
  expect(await readDistrict(first.atlas, [0, 0])).toEqual(first.current);
});

it("opens Bellwater 640 east and back while preserving the original Studio and neighbouring lighting", async () => {
  const doc = await document(stressWorld640());
  const east = await editDistrict(storage(), doc, "Eastern Bellwater", [1, 0]);
  const s = doc.recipe.studio!;
  for (const k of [
    "sky",
    "sun",
    "azimuth",
    "fill",
    "surface",
    "elevation",
    "atmosphere",
    "climate",
  ] as const)
    expect(east.current.recipe.studio?.[k]).toEqual(s[k]);
  const back = await editDistrict(
    east.atlas,
    east.current,
    "Eastern Bellwater",
    [-1, 0],
  );
  expect(back.current.recipe).toEqual({ ...doc.recipe, district: [0, 0] });
  expect(back.atlas.root).toEqual(east.atlas.root);
});

it("reopens one pitched summit and the same narrow cut on four independent district heads",async()=>{
  const r=newRecipe(34,640);
  r.terrain.heightMm=0;
  const profile={curve:"round" as const,core:10,noise:0,scale:2000,height:300000,pitchMm:8000};
  r.edits=[{id:1,op:"add",radiusMm:320000,pointsMm:[[320000,4000,320000]],profile},
    {id:2,op:"dig",radiusMm:1250,pointsMm:[[320000,304000,320000]]}];
  const doc=await document(r);
  const {atlas}=await editDistrict(storage(),doc,"Summit",[1,0]);
  const {fieldAt}=await import("../src/voxel/field.js");
  for(const i of [0,1])for(const j of [0,1]){
    const b=(await readDistrict(atlas,[i,j]))!.recipe;
    expect(b.edits.length).toBe(2);
    const x=i?-320000:320000,z=j?-320000:320000;
    expect(fieldAt(b,x,304000,z)).toBeGreaterThan(0);
    expect(fieldAt(b,x,302000,z)).toBeLessThan(0);
  }
});
