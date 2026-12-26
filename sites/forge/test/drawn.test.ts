import { describe, expect, it } from "vitest";
import { newRecipe, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { LARGE_BOUNDS } from "../src/voxel/strokes.js";
import { hillGrid, previewTiles, tilePlan, type Tile } from "../src/voxel/residency.js";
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
    for (const [key, tile] of wanted) drawn.set(key, { tile, of: { base: r.edits, stroke } });
  }
  const next = { ...r, edits: after };
  let kept = 0;
  for (const { tile, of } of drawn.values()) {
    expect(tile.surface || tile.span > 8).toBeTruthy();
    if (!stillRight(of, tile, after)) continue;
    kept++;
    expect(bytes({ ...r, edits: [...of.base, of.stroke] }, tile)).toBe(bytes(next, tile));
  }
  return { kept, all: drawn.size };
}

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
