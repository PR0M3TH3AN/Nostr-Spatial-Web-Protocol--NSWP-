import { expect, it } from "vitest";
import { basin, bedAt, changedChannels } from "../src/voxel/basins.js";
import { DRY, extent, outlined, resolveMouths, shoreDistance, WaterPlan } from "../src/voxel/hydrology.js";
import { lakeOutline } from "../src/voxel/lake.js";
import { bedChunks } from "../src/voxel/field.js";
import { FORMAT, formatNeeded, newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { oceanGeometry, OCEAN_REACH } from "../src/water.js";

// A wobbly loop of radius about 14 m around the middle of a 64 m map.
const ring: Mark["points"] = [];
for (let i = 0; i < 24; i++) {
  const a = i / 24 * Math.PI * 2, r = 14000 + 3000 * Math.sin(3 * a);
  ring.push([Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a)), 3000]);
}
const lake: Mark = { kind: "pond", closed: true, natural: true, depth: 1500, radius: 4000, points: ring };
const world = normalize({ ...newRecipe(1), studio: { ...studio(), marks: [lake] } });
const level = (w: WaterPlan, x: number, z: number) => w.levels[Math.floor((x + 32000) / 250) + Math.floor((z + 32000) / 250) * 256];

it("fills a drawn outline with one flat lake and cuts its bed deepest in the middle", () => {
  expect(world.format).toBe(2);
  expect(outlined(world.studio!.marks![0]!)).toBe(true);
  const w = new WaterPlan().waterField(world.studio!);
  expect(level(w, 0, 0)).toBe(3000);
  expect(level(w, 9000, -2000)).toBe(3000);
  expect(level(w, 21000, 0)).toBe(DRY);
  let wet = 0;
  for (const v of w.levels) if (v !== DRY) wet++;
  // Within a tenth of the outline's own area.
  let area = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i]!, b = ring[(i + 1) % ring.length]!; area += a[0] * b[1] - b[0] * a[1]; }
  expect(Math.abs(wet * 62500 - Math.abs(area) / 2) / (Math.abs(area) / 2)).toBeLessThan(.1);
  const bed = basin(world)!;
  expect(bedAt(bed.cut, 0, 0)).toBe(1500);
  expect(bedAt(bed.cut, 12500, 0)).toBeGreaterThan(1500);
  expect(bedAt(bed.cut, 12500, 0)).toBeLessThan(3000);
  // Every chunk under the middle of the lake is remade, not only the shore.
  expect(bedChunks(world).some(c => c.cx === 0 && c.cz === 0)).toBe(true);
});

it("settles a river that ends inside a drawn lake to the lake's level", () => {
  const river: Mark = { kind: "river", natural: true, depth: 350, radius: 1200, points: [[0, 25000, 3400], [2000, 1000, 3300]] };
  const [, settled] = resolveMouths([lake, river]);
  expect(settled!.points.at(-1)).toEqual([2000, 1000, 3000]);
  expect(changedChannels(world, normalize({ ...world, studio: { ...world.studio!, marks: [lake, river] } })).length).toBeGreaterThan(0);
});

it("walks a lake's box, and its shore wanders but stays near the line", () => {
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
  expect(extent(lake)).toEqual([[Math.min(...xs), Math.min(...zs), 3000], [Math.max(...xs), Math.max(...zs), 3000]]);
  expect(extent({ ...lake, closed: undefined })).toBe(ring);
  expect(Math.abs(shoreDistance(lake, 14000, 0))).toBeLessThan(1300);
  expect(shoreDistance(lake, 0, 0)).toBeLessThan(-10000);
});

it("turns a traced loop into a closed, even outline at the lowest ground, and keeps dabs and lines as round ponds", () => {
  const traced: [number, number, number][] = [], ground: number[] = [];
  for (let i = 0; i < 80; i++) {
    const a = i / 80 * Math.PI * 2;
    traced.push([Math.round(20000 * Math.cos(a)), Math.round(12000 * Math.sin(a)), 2935]);
    ground.push(3000 + Math.round(900 * Math.sin(a)));
  }
  const out = lakeOutline(traced, ground, 3000)!;
  expect(out.length).toBeGreaterThanOrEqual(12);
  expect(out.length).toBeLessThanOrEqual(64);
  expect(new Set(out.map(p => p[2]))).toEqual(new Set([3000 - 900 - 65]));
  const gaps = out.map((p, i) => Math.hypot(out[(i + 1) % out.length]![0] - p[0], out[(i + 1) % out.length]![1] - p[1]));
  expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.6);
  const saved = normalize({ ...newRecipe(1), studio: { ...studio(), marks: [{ kind: "pond", natural: true, depth: 800, radius: 3000, closed: true, points: out }] } });
  expect(saved.studio!.marks![0]!.closed).toBe(true);
  expect(lakeOutline(traced.slice(0, 3), ground, 3000)).toBeUndefined();
  const line = Array.from({ length: 20 }, (_, i) => [i * 1000, 0, 2935] as [number, number, number]);
  expect(lakeOutline(line, ground, 3000)).toBeUndefined();
});

it("states world format 2 for an ocean or a drawn lake and refuses an ocean without a water level", () => {
  expect(FORMAT).toBe(2);
  const sea = normalize({ ...newRecipe(2, 320), studio: { ...studio(), sea: 4100, ocean: true } });
  expect(sea.studio!.ocean).toBe(true);
  expect(formatNeeded(sea.studio)).toBe(2);
  expect(JSON.parse(recipeText(sea)).format).toBe(2);
  expect(() => normalize({ ...newRecipe(2, 320), studio: { ...studio(), ocean: true } })).toThrow("water level");
  const plain = normalize({ ...newRecipe(2, 320), studio: { ...studio(), sea: 4100 } });
  expect(plain.format).toBeUndefined();
});

it("draws the ocean as a ring from the map edge out past the horizon", () => {
  const g = oceanGeometry(320, 4.1);
  const p = g.getAttribute("position"), edge = g.getAttribute("oceanEdge"), channel = g.getAttribute("channel");
  let inner = Infinity, outer = 0, moving = 0;
  for (let i = 0; i < p.count; i++) {
    const r = Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i)));
    inner = Math.min(inner, r);
    outer = Math.max(outer, r);
    expect(p.getY(i)).toBeCloseTo(4.1);
    expect(Math.max(Math.abs(edge.getX(i)), Math.abs(edge.getY(i)))).toBeCloseTo(320);
    if (channel.getX(i) === 0) {
      moving++;
      expect(r).toBeCloseTo(320);
    }
  }
  expect(inner).toBeCloseTo(320);
  expect(outer).toBeCloseTo(320 + OCEAN_REACH);
  // The edge ring matches the open sea's four-metre lattice on a 640 m map.
  expect(moving).toBe(4 * 161);
  expect(g.index!.count).toBeGreaterThan(0);
});
