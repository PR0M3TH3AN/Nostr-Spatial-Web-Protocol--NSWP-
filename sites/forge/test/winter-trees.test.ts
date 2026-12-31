import { expect, it, vi } from "vitest";
import { normalize, newRecipe, needsNewer, READS } from "../src/voxel/recipe.js";
import { original } from "../src/catalog.js";
import { growth, type Garden, type Growth } from "../src/growth.js";
import { openPlant } from "../src/tree-files.js";
import { buildPlant, maxTriangles } from "../src/tree-worker.js";

// Real work, counted out in full: 6 to 8 s on the desktop with nothing wrong. The limit is only there for a hang.
vi.setConfig({ testTimeout: 60000 });

const forms: Record<string, [kind: "treeA" | "plantA", Growth]> = {
  dormant: ["treeA", { model: 0, seed: 214, height: 169, bare: 100, gnarled: 21, limbs: 12, divisions: 4 }],
  snapped: ["treeA", { model: 0, seed: 421, height: 66, brokenTop: 72, bare: 100, gnarled: 46, stubs: 4, stubLength: 12 }],
  vines: ["treeA", { model: 4, seed: 945, height: 158, bare: 96, gnarled: 53, hangingVines: 87, limbs: 9 }],
  split: ["treeA", { model: 0, seed: 275, height: 164, splitStem: 74, bare: 100 }],
  hinged: ["treeA", { model: 0, seed: 942, height: 53, winterForm: 2, brokenTop: 68, bare: 100 }],
  fallen: ["plantA", { model: 275, seed: 412, height: 75, winterForm: 3, spread: 178 }],
  brush: ["plantA", { model: 1668, seed: 628, height: 93, winterForm: 4, spread: 132 }],
  "leafy with vines": ["treeA", { model: 2, seed: 71, hangingVines: 60, gnarled: 40 }],
};
const world = (garden: Garden) => normalize({ ...newRecipe(5, 64), studio: { blocks: [], lights: [], sky: 0x637184, fill: 115, sun: 195, azimuth: 45, elevation: 50, surface: "natural", plants: Object.keys(garden).map((kind, i) => ({ kind, x: i * 1000, z: 0 })), paint: { ...original, garden } } });
it("reads and keeps winter trees as world format 53, and no other world changes its number", () => {
  for (const [name, [kind, form]] of Object.entries(forms)) {
    const r = world({ [kind]: form });
    expect(r.format, name).toBe(53);
    expect(r.studio!.paint!.garden![kind], name).toEqual(growth(form, kind));
    // Opening and saving again changes no byte.
    expect(JSON.stringify(normalize(JSON.parse(JSON.stringify(r)))), name).toBe(JSON.stringify(r));
  }
  expect(world({ treeA: { model: 2, foliage: 0 } }).format).toBe(25);
  expect(needsNewer({ format: 53 })).toBe(false);
  expect(needsNewer({ format: 54 })).toBe(true);
  expect(READS).toContain(53);
});
it("reads low plants from a snowdrop's height to a hazel's, and draws them so", () => {
  for (const height of [5, 12, 29, 181, 380, 400]) {
    const r = world({ plantA: { model: 101, height } });
    expect([r.format, r.studio!.paint!.garden!.plantA!.height]).toEqual([53, height]);
    const p = buildPlant({ key: "x", kind: "plantA", form: { model: 101, height } }).shape.position;
    let top = 0;
    for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
    expect(top / height * 100).toBeCloseTo(1, 1);
  }
  for (const height of [30, 180]) expect(world({ plantA: { model: 101, height } }).format).toBe(25);
  for (const [kind, height] of [["plantA", 4], ["plantA", 401], ["treeA", 29], ["treeA", 181], ["oak", 181]] as const) expect(() => growth({ height }, kind), kind + height).toThrow();
});
it("reads and keeps a conifer with whorled boughs, on a spruce, a fir and a pine only", () => {
  for (const model of [36, 225, 5]) {
    const r = world({ treeA: { model, whorled: 1 } });
    expect([r.format, r.studio!.paint!.garden!.treeA]).toEqual([53, { model, whorled: 1 }]);
    expect(JSON.stringify(normalize(JSON.parse(JSON.stringify(r))))).toBe(JSON.stringify(r));
    expect(world({ treeA: { model } }).format).toBe(25);
    expect(buildPlant({ key: "x", kind: "treeA", form: { model, whorled: 1 }, compact: true }).shape.index.length).toBeGreaterThan(300);
  }
  for (const [kind, form] of [["treeA", { model: 2, whorled: 1 }], ["treeA", { whorled: 1 }], ["treeA", { model: 36, whorled: 2 }], ["plantA", { whorled: 1 }], ["oak", { whorled: 1 }], ["pine", { whorled: 1 }]] as const)
    expect(() => growth(form, kind), kind + JSON.stringify(form)).toThrow();
  expect(() => openPlant(JSON.stringify({ v: 1, type: "plant", layer: "tree", form: { model: 36, whorled: 1 } }), "treeA")).toThrow(/newer Forge/);
});
it("refuses what can't be drawn, and makes none from a file yet", () => {
  expect(() => growth({ model: 2, winterForm: 3 }, "treeA")).toThrow();
  expect(() => growth({ model: 275, splitStem: 40 }, "plantA")).toThrow();
  expect(() => growth({ model: 101, bare: 90 }, "plantA")).toThrow();
  expect(() => growth({ bare: 101, model: 2 }, "treeA")).toThrow();
  expect(() => openPlant(JSON.stringify({ v: 1, type: "plant", layer: "tree", form: forms.vines[1] }), "treeA")).toThrow(/newer Forge/);
});
it("draws each of them within the budget, as high as asked and standing on the ground", () => {
  for (const [name, [kind, form]] of Object.entries(forms)) {
    const low = kind === "plantA", plant = buildPlant({ key: "x", kind, form }), p = plant.shape.position;
    expect(plant.shape.index.length / 3, name).toBeLessThanOrEqual(maxTriangles(low));
    expect(plant.shape.index.length / 3, name).toBeGreaterThan(100);
    let top = 0, bottom = Infinity;
    for (let i = 1; i < p.length; i += 3) { top = Math.max(top, p[i]); bottom = Math.min(bottom, p[i]); }
    expect(top, name).toBeCloseTo((low ? 1 : 10) * (form.height ?? 100) / 100, 0);
    expect(bottom, name).toBeGreaterThan(-.6);
    if (plant.middle) expect(plant.middle.index.length / 3, name).toBeLessThanOrEqual(1750);
    // Nothing shrinks by a tenth as one steps back.
    const mid = plant.middle!.position;
    let far = 0;
    for (let i = 1; i < mid.length; i += 3) far = Math.max(far, mid[i]);
    if (!low) expect(far / top, name).toBeGreaterThan(.88);
    expect(!!plant.bare, name).toBe(name !== "leafy with vines");
    // The same tree every time.
    expect(buildPlant({ key: "x", kind, form }).shape.position, name).toEqual(p);
  }
});
it("says 56 for a world with a survey van and a tree in winter, and keeps both: whoever reads 56 reads 53", async () => {
  vi.resetModules();
  vi.stubGlobal("__readSurveyVan", true);
  try {
    const { newRecipe, recipeText, READS } = await import("../src/voxel/recipe.js"), { studio } = await import("../src/voxel/studio.js");
    const { original } = await import("../src/catalog.js"), van = { x: 0, y: 0, z: 0, yaw: 0 }, garden = { treeA: { model: 0, bare: 100 } };
    const plain = { ...studio(), paint: { ...original, garden } }, both = JSON.parse(recipeText({ ...newRecipe(3), studio: { ...plain, vans: [van] } } as never));
    expect([both.format, both.studio.vans, both.studio.paint.garden]).toEqual([56, [van], garden]);
    expect(JSON.parse(recipeText({ ...newRecipe(3), studio: plain } as never)).format).toBe(53);
    // A page in co-op says both, so nobody sends it one without the other.
    expect(READS).toEqual(expect.arrayContaining([53, 56]));
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});
