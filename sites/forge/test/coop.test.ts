import { it, expect } from "vitest";
import { applyEdit, compatible, difference, undoStroke, type RecordOfEdit } from "../src/collaboration.js";
import { stateRoot, newRecipe, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Block } from "../src/voxel/studio.js";
import { asBackdrop, sceneryMesh, triangleLimit } from "../src/scenery.js";
import { checked } from "../src/library.js";
import { ravine } from "../ravine.mjs";
import { orchard } from "../orchard.mjs";

const stroke = (id: number, x: number): Stroke => ({ id, op: "add", radiusMm: 500, pointsMm: [[x, 4000, 0]] });
const op = (by: string, id: number, x: number): RecordOfEdit => ({
  seq: id,
  by,
  request: id,
  edit: { stroke: stroke(id, x) },
  root: "",
});
const block: Block = {
  type: "room",
  x: 5000,
  y: 4000,
  z: 19000,
  w: 4000,
  h: 3000,
  d: 5000,
  thickness: 250,
  finish: "orange",
  roof: true,
};
it("accepts disjoint stale strokes and targets only the author's independent stroke", () => {
  const a = op("A", 1, -5000),
    b = op("B", 2, 5000);
  expect(compatible(a.edit, [b])).toBe(true);
  expect(compatible(a.edit, [op("B", 2, -5100)])).toBe(false);
  expect(undoStroke([a, b], "A")).toBe(1);
  expect(undoStroke([a, op("B", 2, -5100)], "A")).toBeUndefined();
  const r = applyEdit(applyEdit(newRecipe(42), a.edit), b.edit);
  expect(applyEdit(r, { remove: 1 }).edits).toEqual([stroke(2, 5000)]);
  expect(compatible({ patch: [["sun", 0]] }, [b])).toBe(false);
});
it("shares only the changed layout entries and preserves the existing miniature", async () => {
  const r = { ...newRecipe(85), studio: { ...studio(), backdrop: asBackdrop(checked(orchard())) } };
  const after = { ...r.studio, blocks: [block], sun: 0 };
  const delta = difference(r.studio, after);
  expect(JSON.stringify(delta)).not.toContain("backdrop");
  const result = applyEdit(r, delta);
  expect(await stateRoot(result)).toBe(await stateRoot({ ...r, studio: after }));
  expect(applyEdit(result, difference(after, r.studio))).toEqual(r);
  expect(() => difference(after, studio())).toThrow(/skybox/);
});
it("rejects untrusted or excessive changes before committing", () => {
  const r = newRecipe(42);
  for (const e of [
    { stroke: stroke(1, 35000) },
    { stroke: { ...stroke(1, 0), pointsMm: Array(97).fill([0, 0, 0]) } },
    { patch: [["lights", -1, 2, []]] },
    { patch: [["sun", 7777]] },
    { patch: [["__proto__", true]] },
    { patch: [["backdrop", null]] },
    { remove: 99 },
    { remove: 99, stroke: stroke(1, 0) },
  ])
    expect(() => applyEdit(r, e as never)).toThrow();
  expect(r.edits).toHaveLength(0);
});
it("flattens nested scenery, verifies both grids and keeps the destination sky", async () => {
  const source = checked(orchard());
  const r = { ...newRecipe(91), studio: { ...studio(), sky: 123, backdrop: asBackdrop(source) } };
  const root = await stateRoot(r);
  source.edits.push(stroke(88, 0));
  expect(await stateRoot(r)).toBe(root);
  expect(checked(r).studio?.sky).toBe(123);
  expect(asBackdrop(r).source.studio?.backdrop).toBeUndefined();
  expect(r.studio.backdrop.source.studio?.lights).toEqual([]);
  r.studio.backdrop.source = r;
  expect(() => checked(r)).toThrow(/Nested/);
  r.studio.backdrop.source = { ...newRecipe(7), grid: { ...r.grid, cellMm: 500, chunkCells: 16 } };
  expect(() => checked(r)).toThrow(/grid/);
});
it("builds bounded indexed silhouettes of the two example worlds", () => {
  for (const sample of [orchard(), ravine()]) {
    const m = sceneryMesh(checked(sample));
    expect(m.groundTriangles).toBeGreaterThan(0);
    expect(m.indices.length / 3).toBeGreaterThan(m.groundTriangles);
    expect(m.indices.length / 3).toBeLessThanOrEqual(triangleLimit);
    expect(m.colors.length).toBe(m.positions.length);
    expect(m.normals.length).toBe(m.positions.length);
    expect(m.positions.every(Number.isFinite) && m.normals.every(Number.isFinite) && m.colors.every(Number.isFinite)).toBe(true);
    expect(m.indices.every((i) => i < m.positions.length / 3)).toBe(true);
  }
});
