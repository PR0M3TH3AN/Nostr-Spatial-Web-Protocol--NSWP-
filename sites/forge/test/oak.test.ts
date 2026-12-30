import { it, expect } from "vitest";
import { Group, MeshLambertMaterial } from "three";
import { collections, decodeKit, encodeKit, original } from "../src/catalog.js";
import { growth, oakStyles } from "../src/growth.js";
import { oakAtlas, skeleton } from "../src/oak.js";
import { pictures } from "../src/plant-card-worker.js";
import { Planting, template, treeBudget, treeCount } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { checked } from "../src/library.js";
import { MAX_TREES, type Plant, studio } from "../src/voxel/studio.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { difference, applyEdit } from "../src/collaboration.js";
import { grove } from "../grove.mjs";

const form = { seed: 218, forks: 9, roots: 110, droop: 75 };
it("keeps the same forks, twig tips and roots across styles, leaf cover and mesh detail", () => {
  const shape = skeleton(form);
  expect(shape.limbs.filter((b) => b.depth === 1)).toHaveLength(9);
  expect(shape.limbs.filter((b) => b.depth === 3)).toHaveLength(36);
  expect(skeleton({ ...form, seed: 3 })).not.toEqual(shape);
  for (const style of [1, 2, 3]) {
    expect(skeleton({ ...form, style, crown: 0 })).toEqual(shape);
    for (const d of [0, 1, 2] as const) {
      const design = { ...form, style, density: 6, forks: 10 };
      const g = template("oak", design, d);
      const n = g.attributes.position.count;
      for (const a of Object.values(g.attributes)) {
        expect(a.count).toBe(n);
        expect(a.array.every(Number.isFinite)).toBe(true);
      }
      expect(g.index!.array.every((i) => i < n)).toBe(true);
      expect(g.index!.count / 3).toBeLessThan([350, 1200, 10000][d]);
      const bare = template("oak", { ...design, crown: 0 }, d);
      const wood = bare.attributes.position.array;
      expect(g.attributes.position.array.slice(0, wood.length)).toEqual(wood);
      expect(g.index!.count).toBeGreaterThan(bare.index!.count);
    }
  }
  const atlas = oakAtlas();
  expect(atlas.image.width * atlas.image.height).toBe(512 * 256);
  expect(atlas.image.data.some((v, i) => i % 4 === 3 && v === 0)).toBe(true);
});
it("keeps the classic template and rejects invalid species or styles before geometry creation", () => {
  expect(growth({ style: 0, fixed: 0, droop: 100, forks: 7, crown: 100 })).toEqual({});
  expect(template("oak").index!.count / 3).toBe(278);
  for (const bad of [{ style: 4 }, { style: 1.5 }, { fixed: 2 }, { forks: 1000 }, { droop: -1 }, { crown: 160 }])
    expect(() => growth(bad)).toThrow();
  expect(() =>
    checked({ seed: 1, studio: { ...studio(), plants: [{ kind: "pine", x: 0, z: 0, form: { style: 1 } }] } }),
  ).toThrow();
  expect(() =>
    checked({ seed: 1, studio: { ...studio(), paint: { ...original, garden: { grass: { style: 3 } } } } }),
  ).toThrow();
});
it("loads a normal editable grove, shares the three kit presets and preserves specimens through a co-op style change", async () => {
  const recipe = checked(grove()),
    s = recipe.studio!;
  const row = s.plants!.filter((p) => p.form);
  expect(row.map((p) => p.form!.style)).toEqual([1, 2, 3]);
  expect(row.every((p) => p.form!.fixed === 1)).toBe(true);
  expect(s.signs!.map((q) => q.text)).toEqual(oakStyles.slice(1));
  expect(await stateRoot(checked(JSON.parse(JSON.stringify(recipe))))).toBe(await stateRoot(recipe));
  // Only the realistic one is still offered. A kit somebody saved with one of the others opens as it was.
  const offered = collections.filter((k) => k.paint.garden?.oak?.style);
  expect(offered.map((k) => k.paint.garden!.oak!.style)).toEqual([3]);
  const kits = [1, 2, 3].map((style) => ({ ...offered[0], paint: { ...offered[0].paint, garden: { oak: { style, roots: 105, seed: 73 } } } }));
  let previous = recipe;
  for (const [i, k] of kits.entries()) {
    const kit = await decodeKit(await encodeKit(k));
    expect(kit.paint.garden!.oak!.style).toBe(i + 1);
    const next = structuredClone(s);
    next.paint!.garden = kit.paint.garden;
    const result = applyEdit(previous, difference(previous.studio!, next));
    previous = result;
    expect(result.studio!.plants).toEqual(s.plants);
    expect(result.studio!.paint!.garden).toEqual(kit.paint.garden);
  }
});
it("caps near detail for a full forest, switches with table scale and reuses meshes and the atlas", () => {
  const parent = new Group(),
    batch = new Planting(parent, new Wind());
  const forest: Plant[] = Array.from({ length: MAX_TREES }, (_, i) => ({
    kind: "oak",
    x: ((i % 12) - 6) * 2300,
    z: (Math.floor(i / 12) - 4) * 2300,
  }));
  batch.apply(
    forest,
    () => 0,
    { ...original, garden: { oak: { style: 3 } } },
    () => true,
  );
  const tier = (d: number) => Array.from(batch.batches).filter(([key, m]) => key.endsWith("@" + d) && m.visible);
  const count = (d: number) => tier(d).reduce((n, [, m]) => n + m.count, 0);
  const close = tier(2).map(([, m]) => m);
  // About as many whole oaks as the triangles allow, those that are giving way counted in, and no simplified shape between them and the far ones.
  const whole = Math.floor(treeBudget / Math.max(...close.map((m) => m.geometry.index!.count / 3)));
  expect(count(2)).toBeGreaterThanOrEqual(whole - 1); expect(whole).toBeGreaterThan(5); expect(count(2)).toBeLessThan(treeCount);
  expect(close.reduce((n, m) => n + (m.count * m.geometry.index!.count) / 3, 0)).toBeLessThanOrEqual(treeBudget);
  expect(count(1)).toBe(0);
  expect(count(0)).toBe(MAX_TREES - count(2));
  const near = count(2);
  expect(new Set(close.map((m) => (m.material as MeshLambertMaterial).map)).size).toBe(1);
  parent.scale.setScalar(0.01);
  batch.viewer(0, 0, true, 2);
  expect(count(0)).toBe(MAX_TREES);
  parent.scale.setScalar(1);
  batch.viewer(0, 0, true, 1.6);
  expect(count(2)).toBe(near);
  expect(tier(2).every(([, m]) => close.includes(m))).toBe(true);
  expect(batch.batches.size).toBeLessThanOrEqual(12);
  batch.apply([], undefined, original, () => true);
  expect(batch.batches.size).toBe(0);
});
/** As once the worker has sent this tree's picture. */
const taken = new Map<string, ReturnType<typeof pictures>>();
const photographed = (b: Planting, kind: "oak" | "pine") => b.cards.add([...b.batches.values()].find((m) => m.name === "forge-" + kind)!.userData.formKey as string, taken.get(kind) ?? taken.set(kind, pictures({ kind }, 16)).get(kind)!);
it("avoids repeated threshold swaps and preserves temporary terrain heights while the head moves", () => {
  const b = new Planting(new Group(), new Wind());
  b.apply(
    [{ kind: "oak", x: 0, z: 0, form: { style: 3, fixed: 1 } }],
    () => 0,
    original,
    () => true,
  );
  photographed(b, "oak");
  const visible = () => [...b.batches].find(([, m]) => m.visible)!;
  b.viewer(0, 13.2, false);
  expect(visible()[0]).toMatch(/@2$/);
  b.preview(new Set([0]), () => 1400);
  b.viewer(0, 35, false);
  expect(visible()[1].instanceMatrix.array[13]).toBeCloseTo(1.4);
  b.restore();
  b.viewer(0, 35, false);
  expect(visible()[0]).toMatch(/@card$/);
  expect(visible()[1].instanceMatrix.array[13]).toBe(0);
  // At one place it looks the same, whichever way one came.
  for (const from of [35, 8]) {
    b.viewer(0, from, false);
    b.viewer(0, 13, false);
    expect(visible()[0]).toMatch(/@2$/);
    b.viewer(0, from, false);
    b.viewer(0, 14.5, false);
    expect(visible()[0]).toMatch(/@card$/);
  }
});
it("keeps an evergreen whole further away than an oak", () => {
  const whole = (kind: "oak" | "pine", away: number, waits = false) => {
    const b = new Planting(new Group(), new Wind()); b.apply([{ kind, x: 0, z: 0, form: { style: 3, fixed: 1 } }], () => 0, original, () => true);
    if (!waits) photographed(b, kind);
    b.viewer(0, 40, false); b.viewer(0, away, false);
    return [...b.batches].some(([key, m]) => m.visible && m.count > 0 && !/@(0|card)$/.test(key));
  };
  expect([whole("oak", 11), whole("oak", 15), whole("pine", 11), whole("pine", 15), whole("pine", 25)]).toEqual([true, false, true, true, false]);
  // While its picture is on its way a tree keeps its full shape, however far one goes.
  expect([whole("oak", 25, true), whole("pine", 60, true)]).toEqual([true, true]);
}, 30000);
