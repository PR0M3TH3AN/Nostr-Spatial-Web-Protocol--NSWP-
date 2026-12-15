import { expect, it } from "vitest";
import { BrushCache, chunkField, fieldAt, fieldReader, type ChunkKey } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { collections, original, paint } from "../src/catalog.js";
import { weatherTile } from "../src/weathering.js";

const flat = { seed: 7, terrain: { heightMm: 0 } };
const brush = {
  id: 1,
  op: "erode",
  pattern: "runoff",
  strength: 2,
  radiusMm: 2500,
  pointsMm: [
    [-3000, 4000, 2000],
    [3000, 4000, 2000],
  ],
};
const make = (...edits: unknown[]) => normalize({ ...flat, edits });
const key = { cx: 0, cy: 0, cz: 0 };

it("validates weather parameters, preserving earlier recipes and only storing the gesture", async () => {
  for (const wrong of [
    { pattern: "custom" },
    { pattern: undefined },
    { strength: undefined },
    { strength: 4 },
    { strength: 0 },
    { strength: 1.5 },
    { op: "add" },
    { op: "dig" },
  ]) {
    expect(() => make({ ...brush, ...wrong })).toThrow();
  }
  const a = make(brush);
  const text = recipeText(a);
  expect(normalize(JSON.parse(text))).toEqual(a);
  expect(text).not.toMatch(/wear|texture|normals/);
  expect(await stateRoot(a)).not.toBe(await stateRoot(make({ ...brush, pattern: "strata" })));
  expect(await stateRoot(a)).not.toBe(await stateRoot(make({ ...brush, strength: 3 })));
  expect(recipeText({ ...flat, studio: { ...studio(), paint: original } })).not.toMatch(/cliff|soil/);
});

it.each(["runoff", "strata"])("the %s mesh agrees with both readers, across negative chunk seams", (pattern) => {
  const pass = { ...brush, pattern };
  const r = make(pass);
  const sample = fieldReader(r);
  const preview = fieldReader(r, fieldReader(make()));
  function edge(c: ChunkKey) {
    const f = chunkField(r, c),
      m = meshChunk(f, 250);
    expect(m.wear.length).toBe(m.positions.length / 3);
    const seam = new Set<string>();
    for (let i = 0; i < m.wear.length; i++)
      if (m.positions[i * 3] === 0)
        seam.add(
          JSON.stringify([m.positions[i * 3 + 1], m.positions[i * 3 + 2], ...m.normals.slice(i * 3, i * 3 + 3), m.wear[i]]),
        );
    expect(m.wear.some((v) => v > 0 && v < 255)).toBe(true);
    for (let i = 1; i < f.size - 1; i += 4)
      for (let j = 12; j <= 20; j += 2)
        for (let k = 1; k <= 29; k += 4) {
          const xyz: [number, number, number] = [(i + f.origin[0]) * 250, (j + f.origin[1]) * 250, (k + f.origin[2]) * 250];
          const d = f.values[i + f.size * (j + f.size * k)];
          expect(d).toBe(fieldAt(r, ...xyz));
          expect(sample(...xyz)).toBe(d);
          expect(preview(...xyz)).toBe(d);
          expect(d).toBeGreaterThanOrEqual(xyz[1] - 4000);
        }
    return seam;
  }
  const right = edge(key);
  expect(right.size).toBeGreaterThan(20);
  expect(edge({ ...key, cx: -1 })).toEqual(right);
  expect(chunkField(r, { ...key, cx: 2 }).wear).toBeUndefined();
  expect(sample(0, 4000, 4500)).toBe(0);
  expect(sample(0, 4000, 2000)).toBeGreaterThan(0);
});

it("repeated passes cut deeper, later fill covers exposure and plants follow the top of an outcrop", () => {
  const fill = { id: 2, op: "add", radiusMm: 2500, pointsMm: [[0, 5000, 2000]] };
  const high = make(brush, fill);
  const top = fieldReader(high).top(0, 2000);
  expect(top).toBe(7500);
  const cut = make(brush, fill, { ...brush, id: 3, pointsMm: [[0, top, 2000]] });
  expect(fieldReader(cut).top(0, 2000)).toBeLessThan(top);
  const center = (r: ReturnType<typeof make>) => fieldReader(r).top(0, 2000);
  expect(center(make(brush, { ...brush, id: 2 }))).toBeLessThan(center(make(brush)));
  expect(center(make({ ...brush, strength: 3 }))).toBeLessThan(center(make(brush)));
  const f = chunkField(high, key);
  expect(f.wear?.[1 + f.size * (17 + f.size * 9)]).toBe(0);
  const ash = make(brush);
  const rock = make({ ...brush, pattern: "strata" });
  expect(chunkField(ash, key).values).not.toEqual(chunkField(rock, key).values);
});

it("a new kit changes the angle and pigment while sharing the same tile, geometry and exposure", () => {
  const terrain = make(brush);
  for (const invalid of [
    { bedding: 101 },
    { bedding: -1 },
    { cliff: 26 },
    { cliff: "35" },
    { soil: [800, -1, 4] },
    { soil: [1, 2] },
  ])
    expect(() => paint({ ...original, ...invalid } as never)).toThrow();
  const mesh = (i: number) =>
    meshChunk(
      chunkField(normalize({ ...terrain, studio: { ...studio(), surface: "natural", paint: collections[i]!.paint } }), key),
      250,
    );
  const a = mesh(1),
    b = mesh(2);
  expect(a.positions).toEqual(b.positions);
  expect(a.wear).toEqual(b.wear);
  expect(weatherTile()).toBe(weatherTile());
  expect(weatherTile().image.data.byteLength).toBe(65536);
});

it("never accumulates prior previews or reuses a different branch with the same stroke ids", () => {
  const cache = new BrushCache();
  const branch = make(brush, { ...brush, id: 2, pattern: "strata" });
  const old = cache.prepare(branch);
  expect(old(key)).toEqual(chunkField(branch, key));
  const longer = make(brush, {
    ...brush,
    id: 2,
    pointsMm: [
      [500, 4000, 0],
      [900, 4000, 4000],
    ],
  });
  for (const r of [
    longer,
    branch,
    make({ ...brush, strength: 1 }, { ...brush, id: 2 }),
    make({ ...brush, strength: 3 }),
    make(),
  ]) {
    const field = cache.prepare(r);
    expect(field(key)).toEqual(chunkField(r, key));
  }
  expect(old(key)).toEqual(chunkField(branch, key));
});
