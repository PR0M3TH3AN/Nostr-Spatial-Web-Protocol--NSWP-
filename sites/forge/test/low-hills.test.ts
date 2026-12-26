// Plain hills on a low map are one height for each place, as on a tall one. Tunnels, water, floors and weathered rock stay in blocks.
import { expect, it } from "vitest";
import { generatePatch, previewTiles, solid, tilePlan, type Tile } from "../src/voxel/residency.js";
import { fieldReader } from "../src/voxel/field.js";
import { normalize, type Stroke } from "../src/voxel/recipe.js";

const side = 320_000, bounds = [-side, -8000, -side, side, 24000, side] as const, eye = { x: 0, z: 0, radius: 30 };
const profile = { curve: "round" as const, core: 30, height: 2000, noise: 0, scale: 2000 };
const line = (id: number, x: number, z: number, more: object = {}): Stroke => ({ id, op: "add", profile, radiusMm: 9000, pointsMm: [[x, 5000, z], [x + 9000, 5000, z + 4000], [x + 16000, 5000, z + 1000]], ...more }) as Stroke;
const hills = [line(1, -20000, -12000), line(2, -9000, 3000, { op: "dig" }), line(3, -14000, -4000, { op: "smooth", strength: 2 }), line(4, 2000, -9000, { profile: { ...profile, curve: "level" } }),
  line(5, -3000, 9000, { profile: { ...profile, noise: 40 } }), line(6, 4000, 8000, { op: "erode", pattern: "gullies", strength: 2, shapeOnly: true })];
const world = (...edits: Stroke[]) => normalize({ seed: 7, boundsMm: [...bounds], edits });
const near = (r: ReturnType<typeof world>) => [...tilePlan(r, [eye]).values()].filter((t) => t.span === 8);
const over = (t: Tile, x: number, z: number) => t.x * 1000 <= x && (t.x + 8) * 1000 > x && t.z * 1000 <= z && (t.z + 8) * 1000 > z;

it("makes plain hills as one height for each place, whichever brush shaped them", () => {
  const r = world(...hills), tiles = near(r);
  expect(tiles.length).toBeGreaterThan(40);
  expect(tiles.filter(solid)).toEqual([]);
  // Where the exact ground turns from soil to air, there the piece lies, to 2 mm.
  const read = fieldReader(r);
  let looked = 0;
  for (const t of tiles.filter((t) => Math.abs(t.x) < 24 && Math.abs(t.z) < 16)) {
    const m = generatePatch(r, t)[0]!;
    for (let i = 0; i < 33 * 33; i += 37) {
      const [x, y, z] = [0, 1, 2].map((k) => Math.round(m.positions[i * 3 + k]! * 1000)) as [number, number, number];
      if (x === t.x * 1000 || z === t.z * 1000) continue;
      expect([read(x, y - 2, z) < 0, read(x, y + 2, z) >= 0], [x, y, z].join()).toEqual([true, true]);
      looked++;
    }
  }
  expect(looked).toBeGreaterThan(400);
});

it("keeps blocks at a tunnel and where rock is weathered, and nowhere else", () => {
  const tunnel = { id: 7, op: "dig", radiusMm: 1500, pointsMm: [[-12000, 2000, -6000], [-4000, 1500, -6000]] } as Stroke, weathered = line(8, 8000, -20000, { op: "erode", pattern: "gullies", strength: 2, radiusMm: 3000 });
  const tiles = near(world(...hills, tunnel, weathered));
  for (const [x, z] of [[-12000, -6000], [-5000, -6000], [8000, -20000], [17000, -16000]] as const) expect(tiles.filter((t) => over(t, x, z)).every(solid), [x, z].join()).toBe(true);
  for (const [x, z] of [[-20000, 12000], [12000, 12000], [-12000, 4000]] as const) expect(tiles.filter((t) => over(t, x, z)).map((t) => !!t.surface), [x, z].join()).toEqual([true]);
});

it("weathering is drawn in the blocks the finished ground has, and a very broad one by its shape until then", () => {
  const r = world(...hills), before = tilePlan(r, [eye]), stroke = line(8, -4000, -2000, { op: "erode", pattern: "gullies", strength: 2, radiusMm: 4000 });
  const draw = (s: Stroke, flats = new Map<string, string>()) => { const wanted = new Map<string, Tile>(); previewTiles(r, before, s, wanted, flats); return { wanted, flats }; };
  const { wanted, flats } = draw(stroke), after = tilePlan(world(...hills, stroke), [eye]);
  expect(wanted.size).toBeGreaterThan(4);
  expect([...wanted].filter(([, t]) => solid(t)).length).toBeGreaterThan(4);
  // Beside the weathered ground a piece may stay flat. Every block that is drawn has its name in the finished ground.
  for (const [key, t] of wanted) if (solid(t)) expect(after.has(key) || !after.get(flats.get(key)!), key).toBe(true);
  for (const [key, t] of after) if (solid(t) && !before.has(key)) expect(wanted.has(key) || t.cy !== 0, key).toBe(true);
  const broad = [...draw({ ...stroke, radiusMm: 12000 }).wanted.values()];
  expect(broad.length).toBeGreaterThan(4);
  expect(broad.some(solid)).toBe(false);
});

it("a flat piece and a block meet without a step", () => {
  const r = world(...hills, { id: 7, op: "dig", radiusMm: 1500, pointsMm: [[-12000, 2000, -6000], [-4000, 1500, -6000]] } as Stroke), tiles = near(r);
  const at = new Map<string, number[]>();
  let seams = 0;
  const points = (t: Tile, to: (x: number, y: number, z: number) => void) => { for (const m of generatePatch(r, t)) if (!solid(t) || m.key === "8/" + [t.x / 8, t.cy, t.z / 8].join()) for (let i = 0; i < m.positions.length; i += 3) to(m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!); };
  const on = (t: Tile, x: number, z: number) => x === t.x || x === t.x + 8 || z === t.z || z === t.z + 8;
  const grid = (v: number) => Number.isInteger(v * 4);
  for (const t of tiles.filter((t) => !solid(t))) points(t, (x, y, z) => { if (on(t, x, z)) { const k = [x, z].join(); at.set(k, [...(at.get(k) ?? []), y]); } });
  for (const t of tiles.filter(solid)) points(t, (x, y, z) => {
    const flat = grid(x) && grid(z) && on(t, x, z) ? at.get([x, z].join()) : undefined;
    if (!flat || y < Math.min(...flat) - 1) return;
    seams++;
    expect(Math.min(...flat.map((f) => Math.abs(f - y))), [x, y, z].join()).toBeLessThan(.02);
  });
  expect(seams).toBeGreaterThan(30);
});
