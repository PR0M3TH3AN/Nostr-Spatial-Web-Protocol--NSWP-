import { describe, expect, it } from "vitest";
import { newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { LARGE_BOUNDS } from "../src/voxel/strokes.js";
import { hillGrid, onlyHills, previewTiles, solid, solidAlone, tilePlan, type Tile } from "../src/voxel/residency.js";
import { chunkField } from "../src/voxel/field.js";
import { meshChunk } from "../src/voxel/mc.js";
import { studio } from "../src/voxel/studio.js";
import { stillRight, type Drawn } from "../src/voxel/drawn.js";
import { landforms } from "../src/voxel/forms.js";

const tall = [-320000, -128000, -320000, 320000, 384000, 320000] as unknown as Recipe["boundsMm"];
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
type Brush = Partial<Stroke> & Pick<Stroke, "op">;
/** A line by an unsteady hand. */
function line(id: number, x: number, z: number, n: number, radiusMm: number, brush: Brush): Stroke {
  let a = rnd() * 6;
  const pointsMm: [number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    pointsMm.push([Math.round(x), 5000, Math.round(z)]);
    a += (rnd() - 0.5) * 1.4; x += Math.cos(a) * radiusMm * 0.3; z += Math.sin(a) * radiusMm * 0.3;
  }
  return { id, radiusMm, pointsMm, profile: { curve: "round", core: 30, height: 1200, noise: 0, scale: 2000 }, ...brush } as Stroke;
}
const smooth: Brush = { op: "smooth", strength: 2 };
const world = (n: number): Recipe => ({ ...newRecipe(5, 640), boundsMm: tall, edits: Array.from({ length: n }, (_, i) =>
  line(i + 1, (rnd() - 0.5) * 60000, (rnd() - 0.5) * 60000, 6, 4000 + Math.round(rnd() * 6000), i % 2 ? smooth : { op: "add" })) });
const bytes = (r: Recipe, t: Tile) => { const m = hillGrid(r, t); return [m.positions, m.normals, m.relief!].map((a) => Buffer.from(a.buffer).toString("base64")).join(); };

/** Draws the line point by point as the page does, and says which pieces it would keep for `after`, all of them checked. */
function draw(r: Recipe, s: Stroke, after: Stroke[], stop = s.pointsMm.length) {
  const first = s.pointsMm[0]!, tiles = tilePlan(r, [{ x: first[0] / 1000, z: first[2] / 1000, radius: s.radiusMm / 1000 }]);
  const drawn = new Map<string, { tile: Tile; of: Drawn }>();
  for (let i = 1; i <= stop; i++) {
    const wanted = new Map<string, Tile>(), stroke = { ...s, pointsMm: s.pointsMm.slice(0, i) };
    previewTiles(r, tiles, { ...s, pointsMm: s.pointsMm.slice(Math.max(0, i - 2), i) }, wanted);
    for (const [key, tile] of wanted) drawn.set(key, { tile, of: { base: r, stroke } });
  }
  const next = { ...r, edits: after };
  let kept = 0;
  for (const { tile, of } of drawn.values()) {
    expect(tile.surface || tile.span > 8).toBeTruthy();
    if (!stillRight(of, tile, next)) continue;
    kept++;
    expect(bytes({ ...r, edits: [...of.base.edits, of.stroke] }, tile)).toBe(bytes(next, tile));
  }
  return { kept, all: drawn.size };
}

const low = [-320000, -8000, -320000, 320000, 24000, 320000] as unknown as Recipe["boundsMm"];
const block = (r: Recipe, t: Tile) => {
  const m = meshChunk(chunkField(r, { cx: t.x / 8, cy: t.cy, cz: t.z / 8 }), 250, true);
  return [m.positions, m.normals, m.indices, m.wear].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64")).join();
};

describe("the ground that was drawn is the finished ground", () => {
  const brushes: [string, Brush][] = [
    ["Smooth", smooth], ["Raise", { op: "add" }], ["Lower", { op: "dig" }],
    ["Level", { op: "add", profile: { curve: "level", core: 30, height: 1200, noise: 0, scale: 2000 } }],
    ["a rough ridge", { op: "add", profile: { curve: "ridge", core: 20, height: 1500, noise: 60, scale: 1500 } }],
    ["gullies", { op: "erode", pattern: "gullies", strength: 2 }], ["strata", { op: "erode", pattern: "strata", strength: 2 }],
    ...landforms.map((form): [string, Brush] => [form, { op: "add", profile: { curve: "round", core: 25, height: 1800, noise: 30, scale: 4000, form } }]),
  ];
  it.each(brushes)("%s: every piece it keeps is the same to the last bit, and it keeps nearly all", (_, brush) => {
    const r = world(12), s = line(13, -8000, 6000, 14, 5000, brush), { kept, all } = draw(r, s, [...r.edits, s]);
    expect(kept).toBe(all);
  });
  it.each(brushes)("%s on a low map: the same", (_, brush) => {
    const r: Recipe = { ...world(6), boundsMm: low }, s = line(7, -8000, 6000, 8, 4000, brush), focus = [{ x: -8, z: 8, radius: 4 }], tiles = tilePlan(r, focus);
    const drawn = new Map<string, Drawn>(), over = new Map<string, string>();
    for (let i = 1; i <= s.pointsMm.length; i++) {
      const wanted = new Map<string, Tile>(), stroke = { ...s, pointsMm: s.pointsMm.slice(0, i) };
      previewTiles(r, tiles, { ...s, pointsMm: s.pointsMm.slice(Math.max(0, i - 2), i) }, wanted, over, (key) => drawn.has(key));
      for (const key of wanted.keys()) drawn.set(key, { base: r, stroke });
    }
    const edits = [...r.edits, s], next = { ...r, edits };
    let kept = 0, all = 0;
    for (const [key, tile] of tilePlan(next, focus)) {
      const of = drawn.get(key);
      if (!of) continue;
      all++;
      // Weathered rock comes in blocks, every other hill as one height for each place.
      if (tile.span === 8) expect(solid(tile)).toBe(brush.op === "erode");
      if (solid(tile) && !onlyHills(next, tile) || !stillRight(of, tile, next)) continue;
      kept++;
      const made = solid(tile) ? block : bytes;
      expect(made({ ...r, edits: [...of.base.edits, of.stroke] }, tile)).toBe(made(next, tile));
    }
    expect(all).toBeGreaterThan(4);
    expect(kept / all).toBeGreaterThan(0.8);
  });
  it("a road, a bank or the ground itself changed since the line was drawn: every piece is made again", () => {
    const land = { ...studio(), marks: [] }, r: Recipe = { ...world(12), studio: land }, s = line(13, -8000, 6000, 6, 5000, smooth), edits = [...r.edits, s];
    const [tile] = tilePlan(r, [{ x: -8, z: 6, radius: 5 }]).values(), of: Drawn = { base: r, stroke: s };
    expect(stillRight(of, tile!, { ...r, edits })).toBe(true);
    expect(stillRight(of, tile!, { ...r, edits, studio: { ...land, marks: [] } })).toBe(false);
    expect(stillRight(of, tile!, { ...r, edits, studio: undefined })).toBe(false);
    expect(stillRight(of, tile!, { ...r, edits, terrain: { ...r.terrain } })).toBe(false);
  });
  it("the end that wasn't drawn yet takes its pieces with it, and only those", () => {
    const r = world(12), s = line(13, -8000, 6000, 24, 5000, smooth), { kept, all } = draw(r, s, [...r.edits, s], 14);
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(all);
  });
  it("a second line takes the pieces it reaches", () => {
    const r = world(12), s = line(13, -8000, 6000, 14, 5000, smooth), [x, , z] = s.pointsMm[13]!;
    const { kept, all } = draw(r, s, [...r.edits, s, line(14, x, z, 4, 5000, { op: "add" })]);
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(all);
  });
  it("nothing of another past, or of a line taken back", () => {
    const r = world(12), s = line(13, -8000, 6000, 6, 5000, smooth);
    expect(draw(r, s, r.edits).kept).toBe(0);
    expect(draw(r, s, [...r.edits.slice(0, -1), { ...r.edits.at(-1)! }, s]).kept).toBe(0);
    expect(draw(r, s, [...r.edits, { ...s, id: 14 }]).kept).toBe(0);
  });
});

describe("a tunnel stands while it is drawn", () => {
  /** Down into the hill and along: a hand holding a sphere. */
  const tunnel = (id: number, op: "dig" | "add", x: number, z: number, n = 12): Stroke => {
    let a = rnd() * 6, y = 6000;
    const pointsMm: [number, number, number][] = [];
    for (let k = 0; k < n; k++) { pointsMm.push([Math.round(x), Math.round(y), Math.round(z)]); a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 1500; z += Math.sin(a) * 1500; y -= 500 + rnd() * 400; }
    return { id, op, radiusMm: 3000, pointsMm } as Stroke;
  };
  const cases = (["tall", "low"] as const).flatMap((land) => (["dig", "add"] as const).flatMap((op) => [0, 1, 2, 3, 4, 5].map((n) => [land, op, n] as const)));
  it.each(cases)("%s map, %s, %i: every solid piece that is kept is the same to the last bit", (land, op) => {
    const made = world(6), r: Recipe = { ...made, boundsMm: land === "low" ? low : made.boundsMm, edits: [...made.edits, tunnel(7, "dig", 9000, -3000, 5)] };
    const s = tunnel(8, op, -8000, 6000), focus = [{ x: -8, z: 8, radius: 8 }], tiles = tilePlan(r, focus);
    const drawn = new Map<string, { tile: Tile; of: Drawn }>(), over = new Map<string, string>();
    let first = 0;
    for (let i = 1; i <= s.pointsMm.length; i++) {
      const wanted = new Map<string, Tile>(), stroke = { ...s, pointsMm: s.pointsMm.slice(0, i) };
      previewTiles(r, tiles, { ...s, pointsMm: s.pointsMm.slice(Math.max(0, i - 2), i) }, wanted, over, (key) => drawn.has(key));
      if (i === 1) first = wanted.size;
      for (const [key, tile] of wanted) drawn.set(key, { tile, of: { base: r, stroke } });
    }
    expect(first).toBeGreaterThan(0);
    const edits = [...r.edits, s], next = { ...r, edits }, plan = tilePlan(next, focus);
    // Whatever flat piece it took the place of is solid in the finished ground too, under the very names it was drawn by.
    if (land === "tall") expect(over.size).toBeGreaterThan(0);
    for (const flat of new Set(over.values())) expect([tiles.has(flat), plan.has(flat)]).toEqual([true, false]);
    let kept = 0, all = 0;
    for (const [key, tile] of plan) {
      const had = drawn.get(key);
      if (!had || !solid(tile)) continue;
      all++;
      if (!solidAlone(next, tile) || !stillRight(had.of, tile, next, true)) continue;
      kept++;
      expect(block({ ...r, edits: [...had.of.base.edits, had.of.stroke] }, tile)).toBe(block(next, tile));
    }
    expect(kept / all).toBeGreaterThan(0.8);
    // A hill drawn over it since could lift the whole tunnel.
    for (const { tile, of } of drawn.values()) expect(stillRight(of, tile, { ...next, edits: [...edits, line(9, 60000, 60000, 3, 4000, { op: "add" })] }, true)).toBe(false);
  });
});
