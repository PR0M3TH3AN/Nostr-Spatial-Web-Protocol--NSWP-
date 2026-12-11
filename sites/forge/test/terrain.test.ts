// The Forge's terrain: chunk seams, determinism whatever the order, and the mesher's case table
// (sites/forge/src/voxel/field.ts, mc.ts).
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../src/voxel/canonical.js";
import { candidateChunks, chunkField, chunksTouched, keyOf, idiv, type ChunkKey } from "../src/voxel/field.js";
import { EDGES, caseTriangles, meshChunk, type ChunkMesh } from "../src/voxel/mc.js";
import { normalize, type Recipe } from "../src/voxel/recipe.js";

// A hill and a cave across chunk borders (x = 0, z = 0 and y = 8000 are borders), with negative chunks on both sides.
const RECIPE: Recipe = normalize({
  seed: 1234,
  // The ground at 0 m, on a chunk border, so the strokes and hills cross borders every way.
  terrain: { baseMm: 0 },
  edits: [
    { id: 1, op: "add", radiusMm: 3000, pointsMm: [[-2000, 1000, -1500], [2500, 3000, 1000]] },
    { id: 2, op: "dig", radiusMm: 1800, pointsMm: [[-6000, -500, 300], [-1000, 0, 200], [3000, 500, -200]] },
    { id: 3, op: "add", radiusMm: 700, pointsMm: [[100, 7900, -100]] },
  ],
});

const fieldDigest = (r: Recipe, c: ChunkKey) => sha256Hex(new Uint8Array(chunkField(r, c).values.buffer));
const meshOf = (c: ChunkKey) => meshChunk(chunkField(RECIPE, c), RECIPE.grid.cellMm);

/** The vertices lying on a plane (axis = metres), as exact strings of their float bits. */
function onPlane(m: ChunkMesh, axis: number, at: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < m.positions.length; i += 3) if (m.positions[i + axis] === Math.fround(at)) out.push(`${m.positions[i]},${m.positions[i + 1]},${m.positions[i + 2]}|${m.normals[i]},${m.normals[i + 1]},${m.normals[i + 2]}`);
  // As a set: a sample exactly 0 puts a vertex exactly on a grid corner, which the chunk owning the edge that ends
  // there makes once more (the same point and normal): a repeat, not a crack.
  return [...new Set(out)].sort();
}

describe("chunks", () => {
  it("are named by floor division, negative ones as they lie", () => {
    expect(idiv(-1, 8000)).toBe(-1);
    expect(idiv(-8000, 8000)).toBe(-1);
    expect(idiv(-8001, 8000)).toBe(-2);
    expect(idiv(7999, 8000)).toBe(0);
    const keys = candidateChunks(RECIPE).map(keyOf);
    expect(keys).toContain("-1,0,-1");
    expect(keys).toContain("0,0,0");
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("are sparse: only chunks the hills or a stroke reach are made", () => {
    const all = 8 * 4 * 8;
    const made = candidateChunks(normalize({ seed: 1234 })).length;
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThan(all / 2);
  });
  it("a stroke touches only the chunks its brush (and margin) reaches", () => {
    const touched = chunksTouched(RECIPE, RECIPE.edits[2]!).map(keyOf).sort();
    // A 0.7 m sphere at y = 7.9 m, by x = 0 and z = 0: the eight chunks round that corner, no more.
    expect(touched).toEqual(["-1,0,-1", "-1,0,0", "-1,1,-1", "-1,1,0", "0,0,-1", "0,0,0", "0,1,-1", "0,1,0"].sort());
  });
});

describe("seams", () => {
  it("neighbouring chunks share their border samples exactly", () => {
    const a = chunkField(RECIPE, { cx: -1, cy: 0, cz: 0 });
    const b = chunkField(RECIPE, { cx: 0, cy: 0, cz: 0 });
    const S = a.size;
    // a's corner at local x = 1 + 32 is the same global sample as b's at local x = 1.
    for (let k = 0; k < S; k++) for (let j = 0; j < S; j++) {
      expect(a.values[33 + S * (j + S * k)]).toBe(b.values[1 + S * (j + S * k)]);
      expect(a.values[34 + S * (j + S * k)]).toBe(b.values[2 + S * (j + S * k)]);
    }
  });
  for (const [axis, lo, hi, at] of [
    [0, { cx: -1, cy: 0, cz: 0 }, { cx: 0, cy: 0, cz: 0 }, 0],
    [2, { cx: 0, cy: 0, cz: -1 }, { cx: 0, cy: 0, cz: 0 }, 0],
    [1, { cx: 0, cy: 0, cz: -1 }, { cx: 0, cy: 1, cz: -1 }, 8],
  ] as const) {
    it(`border vertices and normals are the same to the bit on both sides (axis ${axis} at ${at} m)`, () => {
      const a = onPlane(meshOf(lo), axis, at);
      const b = onPlane(meshOf(hi), axis, at);
      expect(a.length).toBeGreaterThan(0);
      expect(a).toEqual(b);
    });
  }
});

describe("determinism", () => {
  it("every chunk's field is the same whatever order the chunks are made in", async () => {
    const keys = candidateChunks(RECIPE);
    const forward = await Promise.all(keys.map((c) => fieldDigest(RECIPE, c)));
    const shuffled = [...keys.keys()].sort((p, q) => ((p * 7919) % 97) - ((q * 7919) % 97));
    const back: string[] = [];
    for (const i of shuffled) back[i] = await fieldDigest(RECIPE, keys[i]!);
    expect(back).toEqual(forward);
  });
  it("and the same recipe written another way makes the same terrain", async () => {
    const again = normalize(JSON.parse(JSON.stringify({ edits: RECIPE.edits.map((e) => ({ pointsMm: e.pointsMm, radiusMm: e.radiusMm, op: e.op, id: e.id })), terrain: { heightMm: 4000, baseMm: 0 }, seed: 1234 })));
    for (const c of candidateChunks(RECIPE).slice(0, 12)) expect(await fieldDigest(again, c)).toBe(await fieldDigest(RECIPE, c));
  });
  it("a stroke changes only the chunks it touches", async () => {
    const before = normalize({ ...RECIPE, edits: RECIPE.edits.slice(0, 2) });
    const touched = new Set(chunksTouched(RECIPE, RECIPE.edits[2]!).map(keyOf));
    for (const c of candidateChunks(before)) {
      const same = (await fieldDigest(before, c)) === (await fieldDigest(RECIPE, c));
      expect(same || touched.has(keyOf(c))).toBe(true);
      if (!touched.has(keyOf(c))) expect(same).toBe(true);
    }
  });
});

describe("the case table", () => {
  it("has no triangles for all air or all solid, and a closed fan for every other case", () => {
    expect(caseTriangles(0)).toEqual([]);
    expect(caseTriangles(255)).toEqual([]);
    for (let k = 1; k < 255; k++) {
      const t = caseTriangles(k);
      expect(t.length % 3).toBe(0);
      expect(t.length).toBeGreaterThan(0);
      // Every edge used crosses the surface: one end solid, the other air.
      for (const e of t) expect(((k >> EDGES[e]!.a) & 1) !== ((k >> EDGES[e]!.b) & 1)).toBe(true);
    }
  });
  it("a case and its complement use the same edges (the surface is the same, facing the other way)", () => {
    for (let k = 1; k < 255; k++) {
      const a = new Set(caseTriangles(k)), b = new Set(caseTriangles(255 - k));
      expect([...a].sort()).toEqual([...b].sort());
    }
  });
  it("every triangle faces the air (its normal agrees with the field's slope)", () => {
    const m = meshOf({ cx: 0, cy: 0, cz: 0 });
    let agree = 0, total = 0;
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [m.indices[i]!, m.indices[i + 1]!, m.indices[i + 2]!].map((v) => [m.positions[v * 3]!, m.positions[v * 3 + 1]!, m.positions[v * 3 + 2]!]);
      const u = [b![0]! - a![0]!, b![1]! - a![1]!, b![2]! - a![2]!], v = [c![0]! - a![0]!, c![1]! - a![1]!, c![2]! - a![2]!];
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      if (Math.hypot(n[0]!, n[1]!, n[2]!) < 1e-9) continue;
      const s = m.indices[i]! * 3;
      total++;
      if (n[0]! * m.normals[s]! + n[1]! * m.normals[s + 1]! + n[2]! * m.normals[s + 2]! > 0) agree++;
    }
    expect(total).toBeGreaterThan(100);
    expect(agree / total).toBeGreaterThan(0.99);
  });
  it("a chunk's mesh is closed inside the chunk: every inner edge is shared by two triangles", () => {
    const m = meshOf({ cx: 0, cy: 0, cz: 0 });
    const count = new Map<string, number>();
    const P = (v: number) => [m.positions[v * 3]!, m.positions[v * 3 + 1]!, m.positions[v * 3 + 2]!];
    const inner = (v: number) => P(v).every((x, i) => x > [0, 0, 0][i]! + 1e-6 && x < [8, 8, 8][i]! - 1e-6);
    for (let i = 0; i < m.indices.length; i += 3) {
      const t = [m.indices[i]!, m.indices[i + 1]!, m.indices[i + 2]!];
      for (let e = 0; e < 3; e++) {
        const [p, q] = [t[e]!, t[(e + 1) % 3]!];
        if (!inner(p) || !inner(q)) continue;
        const key = p < q ? `${p}-${q}` : `${q}-${p}`;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
    }
    expect(count.size).toBeGreaterThan(100);
    expect([...count.values()].filter((n) => n !== 2)).toEqual([]);
  });
});
