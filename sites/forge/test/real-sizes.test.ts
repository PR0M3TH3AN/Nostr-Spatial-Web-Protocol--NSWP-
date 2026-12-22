import { expect, it } from "vitest";
import { ceiling, flora, realScale } from "../src/flora.js";
import { plantHeight } from "../src/growth.js";
import { Landscape } from "../src/landscape.js";
import { prepareRoots } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import { FORMAT, normalize } from "../src/voxel/recipe.js";
import { layout, studio, type Mark, type Plant } from "../src/voxel/studio.js";

const stroke = (more: Partial<Mark> = {}): Mark => ({ kind: "forest", radius: 14000, points: [[-8000, 0, 0], [8000, 0, 0]], scale: 100, mix: [50, 50, 30, 30], ...more });
const grown = (m: Mark) => new Landscape().compile({ ...studio(), marks: [m] }, [], () => true);
const trees = (list: Plant[]) => list.filter((p) => !flora[p.kind].low);
const nearest = (list: Plant[]) => list.map((p) => Math.min(...list.filter((q) => q !== p).map((q) => Math.hypot(p.x - q.x, p.z - q.z)))).sort((a, b) => a - b)[list.length >> 1];

it("plants a real oak and pine as tall as real ones", () => {
  // Woodland Trust: oak 20 to 40 m. EU forest atlas: Scots pine 30 to 35 m, less when young.
  expect(plantHeight({ kind: "oak", x: 0, z: 0, scale: realScale("oak") })).toBeCloseTo(20.4);
  expect(plantHeight({ kind: "pine", x: 0, z: 0, scale: realScale("pine") })).toBeCloseTo(32.4);
  expect([realScale("pine", 250), realScale("grass", 1)]).toEqual([1000, 20]);
});

it("leaves a saved forest as it was, and stands real trees farther apart", () => {
  const old = trees(grown(stroke())), real = trees(grown(stroke({ real: true })));
  expect(Math.max(...old.map((p) => p.scale!))).toBeLessThanOrEqual(250);
  expect(Math.min(...real.map((p) => p.scale!))).toBeGreaterThan(200);
  expect(real.length).toBeGreaterThan(5);
  expect(real.length).toBeLessThan(old.length / 2);
  expect(nearest(real)).toBeGreaterThan(nearest(old) * 1.8);
});

it.each([[[50, 50, 30, 30]], [undefined]] as const)("keeps every tree of a real forest between a young one and the tallest that grow (mix %s)", (mix) => {
  const all = trees(grown(stroke({ real: true, radius: 14000, points: [[-16000, 0, 0], [16000, 0, 0]], mix: mix && [...mix] })));
  const of = (kind: string) => all.filter((p) => p.kind === kind).map((p) => p.scale! / flora[p.kind].real);
  expect(all.length).toBeGreaterThan(12);
  for (const share of [...of("oak"), ...of("pine")]) { expect(share).toBeGreaterThan(0.55); expect(share).toBeLessThan(1.21); }
});

it("lets real trees rise above a small world's ceiling, and nothing else", () => {
  const at = (scale: number | undefined, y: number) => prepareRoots([{ kind: "pine", x: 0, z: 0, ...(scale ? { scale } : {}) }], () => y * 1000, () => true, original, 24).rows.length;
  expect([at(540, 0), at(540, 20), at(undefined, 0), at(undefined, 20)].map(Boolean)).toEqual([true, true, true, false]);
  expect([ceiling(250, 24), ceiling(251, 24), ceiling(540, 384)]).toEqual([24, 96, 384]);
});

it("keeps real sizes through a save, and refuses them anywhere else", () => {
  const saved = layout({ ...studio(), marks: [stroke({ real: true })], plants: [{ kind: "pine", x: 0, z: 0, scale: 1000 }] });
  expect([saved.marks![0].real, saved.plants![0].scale]).toEqual([true, 1000]);
  expect("real" in layout({ ...studio(), marks: [stroke()] }).marks![0]).toBe(false);
  expect(() => layout({ ...studio(), marks: [{ kind: "grass", radius: 1000, points: [[0, 0, 0]], real: true }] })).toThrow("Invalid plant size.");
  expect(() => layout({ ...studio(), plants: [{ kind: "pine", x: 0, z: 0, scale: 1001 }] })).toThrow();
});

it("states its world format, so an older Forge says it needs a newer one", () => {
  const world = (more: object) => normalize({ seed: 1, studio: { ...studio(), ...more } });
  expect(world({ marks: [stroke({ real: true })] }).format).toBe(12);
  expect(world({ plants: [{ kind: "oak", x: 0, z: 0, scale: 340 }] }).format).toBe(12);
  // Worlds saved before keep their bytes.
  expect(world({ marks: [stroke()], plants: [{ kind: "oak", x: 0, z: 0, scale: 250 }] })).not.toHaveProperty("format");
  expect(() => normalize({ seed: 1, format: FORMAT + 1 })).toThrow(/needs a newer Forge.*Reload/);
});
