// A long stroke costs what it brushed, not the rectangle around it: and the ground is the same to the bit.
import { expect, test } from "vitest";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { chunkField, chunksAround, chunksTouched, chunkSpan, fieldAt, pathMeets, strokeBox } from "../src/voxel/field.js";
import { checked } from "../src/library.js";
import { applyEdit } from "../src/collaboration.js";
import { strokeReach } from "../src/voxel/district.js";

/** The same numbers every time. */
function dice(seed: number) { return () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }
const winding = (d: () => number, n: number, step: number): Stroke["pointsMm"] => {
  let x = (d() - .5) * 20000, y = 4000 + d() * 3000, z = (d() - .5) * 20000, way = d() * 6;
  return Array.from({ length: n }, () => { way += (d() - .5) * 1.4; x += Math.cos(way) * step; z += Math.sin(way) * step; y += (d() - .5) * 900; return [Math.round(x), Math.round(y), Math.round(z)] as [number, number, number]; });
};
const faces = (d: () => number, n: number) => { let a = d() * 6; return Array.from({ length: n }, () => { a += .2; const x = Math.round(Math.cos(a) * 1000), y = Math.round(Math.sin(a) * 1000); return [x, y, 0] as [number, number, number]; }); };
const kinds: ((d: () => number, id: number) => Record<string, unknown>)[] = [
  () => ({ op: "smooth", strength: 2 }), () => ({ op: "dig" }), () => ({ op: "add" }), () => ({ op: "erode", strength: 3, pattern: "runoff" }), () => ({ op: "smooth", strength: 3, faces: true }),
];
const made = (d: () => number, id: number, kind: number, n = 40): Record<string, unknown> => {
  const { faces: turned, ...of } = kinds[kind]!(d, id) as { faces?: true };
  return { id, ...of, radiusMm: Math.round(1500 + d() * 5000), pointsMm: winding(d, n, 900), ...(turned ? { along: faces(d, n) } : {}) };
};
const sizes = (r: Recipe, s: Stroke) => { const b = strokeBox(s), size = r.grid.chunkCells * r.grid.cellMm; return [0, 2].map((k) => [Math.floor((b[k]! - 300) / size), Math.floor((b[k + 3]! + 300) / size)] as const); };

test("every sample is what the whole stroke gives it, for each kind of brush without a curve", () => {
  const d = dice(7);
  for (let kind = 0; kind < kinds.length; kind++) {
    const r = normalize({ ...newRecipe(3, 320), edits: [made(d, 1, 1, 12), made(d, 2, kind), made(d, 3, (kind + 1) % kinds.length, 9)] }) as Recipe, all = chunksTouched(r, r.edits[1]!);
    let differ = 0, looked = 0;
    for (let n = 0; n < 6; n++) {
      const f = chunkField(r, all[Math.floor(d() * all.length)]!, undefined, undefined, 0, true);
      for (let q = 0; q < 700; q++) {
        const [i, j, k] = [0, 1, 2].map(() => Math.floor(d() * f.size)) as [number, number, number];
        const is = f.values[i + f.size * (j + f.size * k)]!;
        looked++;
        if (is !== fieldAt(r, (f.origin[0] + i) * 250, (f.origin[1] + j) * 250, (f.origin[2] + k) * 250)) differ++;
      }
    }
    expect([kind, looked, differ]).toEqual([kind, 4200, 0]);
  }
}, 60_000);

test("the same on high ground, where a later broad stroke lifts what was sculpted before it", () => {
  const d = dice(11), lift = { id: 3, op: "add", radiusMm: 64000, pointsMm: [[9000, 4000, 3000]], profile: { curve: "round", core: 10, height: 30000, noise: 0, scale: 2000, pitchMm: 2000 } };
  for (const kind of [0, 1, 4]) {
    const r = normalize({ ...newRecipe(3, 320), edits: [made(d, 1, kind), made(d, 2, 2, 9), lift] }) as Recipe, all = chunksTouched(r, r.edits[0]!);
    expect(r.boundsMm[1]).toBe(-128000);
    let differ = 0;
    for (let n = 0; n < 6; n++) {
      const f = chunkField(r, all[Math.floor(d() * all.length)]!, undefined, undefined, 0, true);
      for (let q = 0; q < 500; q++) {
        const [i, j, k] = [0, 1, 2].map(() => Math.floor(d() * f.size)) as [number, number, number];
        if (f.values[i + f.size * (j + f.size * k)]! !== fieldAt(r, (f.origin[0] + i) * 250, (f.origin[1] + j) * 250, (f.origin[2] + k) * 250)) differ++;
      }
    }
    expect([kind, differ]).toEqual([kind, 0]);
  }
}, 60_000);

test("ground is rebuilt along the path only, and what is left out has the same surface with the stroke as without", () => {
  const d = dice(5);
  let left = 0;
  for (let kind = 0; kind < kinds.length; kind++) {
    const before = normalize({ ...newRecipe(3, 320), edits: [made(d, 1, 2, 12)] }) as Recipe, r = normalize({ ...before, edits: [...before.edits, { ...made(d, 2, kind), pointsMm: Array.from({ length: 41 }, (_, i) => [i * 800 - 16000, 5000, i * 800 - 16000]), ...(kind === 4 ? { along: faces(d, 41) } : {}) }] }) as Recipe;
    const s = r.edits[1]!, keys = new Set(chunksTouched(r, s).map((c) => c.cx + "," + c.cz)), [xs, zs] = sizes(r, s) as [readonly [number, number], readonly [number, number]];
    for (let cx = xs[0]; cx <= xs[1]; cx++) for (let cz = zs[0]; cz <= zs[1]; cz++) {
      if (keys.has(cx + "," + cz)) continue;
      left++;
      if ((cx + cz) % 2) continue;
      const now = chunkField(r, { cx, cy: 0, cz }), was = chunkField(before, { cx, cy: 0, cz });
      // Beyond a metre from the surface only how far away it is may be told differently.
      expect(now.values.every((v, i) => v === was.values[i] || (Math.abs(v) >= 1000 && Math.sign(v) === Math.sign(was.values[i]!)))).toBe(true);
    }
  }
  expect(left).toBeGreaterThan(40);
}, 60_000);

test("whether a path comes near a square, against a thousand points along it", () => {
  const d = dice(3);
  let near = 0;
  for (let n = 0; n < 3000; n++) {
    const p = () => Math.round((d() - .5) * 40000), pts = Array.from({ length: 1 + Math.floor(d() * 3) }, () => [p(), 0, p()] as [number, number, number]), reach = d() * 6000;
    let least = Infinity;
    for (let i = 0; i < pts.length; i++) for (let q = 0; q <= 400; q++) {
      const a = pts[Math.max(0, i - 1)]!, b = pts[i]!, x = a[0] + (b[0] - a[0]) * q / 400, z = a[2] + (b[2] - a[2]) * q / 400;
      least = Math.min(least, Math.hypot(Math.max(-4000 - x, 0, x - 4000), Math.max(-4000 - z, 0, z - 4000)));
    }
    // So far apart may two of the points be: too close to call.
    if (Math.abs(least - reach) < 80) continue;
    near += Number(least < reach);
    expect(pathMeets(pts, -4000, -4000, 4000, 4000, reach)).toBe(least < reach);
  }
  expect(near).toBeGreaterThan(300);
});

test("a stroke of 120 m along a coast: less than half the ground is rebuilt", () => {
  const r = newRecipe(3, 320), s = { id: 1, op: "smooth", strength: 2, radiusMm: 3000, pointsMm: Array.from({ length: 121 }, (_, i) => [Math.round(i * 667 - 40000), 5000, Math.round(i * 417 - 25000 + 12000 * Math.sin(i * .075))]) } as unknown as Stroke;
  const size = r.grid.chunkCells * r.grid.cellMm, b = strokeBox(s), across = (k: number) => Math.floor((b[k + 3]! + 250) / size) - Math.floor((b[k]! - 251) / size) + 1;
  const columns = new Set(chunksTouched(r, s).map((c) => c.cx + "," + c.cz)).size;
  expect(columns).toBeLessThan(across(0) * across(2) / 2);
  expect(columns).toBeGreaterThan(20);
  expect(strokeReach(s)).toBe(3000);
  expect(chunkSpan(r, { cx: 0, cy: 0, cz: 0 }).size).toBe(35);
});

test("in a shared session a stroke is counted as pages from before count it: nobody takes one that another refuses", () => {
  const r = checked({ ...newRecipe(3, 320), edits: [] }), dig = (n: number) => ({ id: 1, op: "dig", radiusMm: 3000, pointsMm: Array.from({ length: n + 1 }, (_, i) => [i * 700, 5000, i * 700]) }) as unknown as Stroke;
  const long = dig(40);
  expect(chunksTouched(r, long).length * 41).toBeLessThan(2304);
  expect(chunksAround(r, long) * 41).toBeGreaterThan(2304);
  expect(() => applyEdit(r, { stroke: long })).toThrow("Use a shorter stroke.");
  expect(applyEdit(r, { stroke: dig(10) }).edits).toHaveLength(1);
});
