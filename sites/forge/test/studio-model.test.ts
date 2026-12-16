import { assetId, putModel, readAssets } from "../src/studio-assets.js";
import { PlacedModels } from "../src/studio-instances.js";
import { sha256Hex, canonical } from "../src/voxel/canonical.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { it, expect } from "vitest";
import * as T from "three";
import { MODEL_BUDGET } from "@nswp/core";
import { Draft, decodeDraft, forms, lantern, limit } from "../src/studio-model.js";
import { enamel, Parts } from "../src/studio-mesh.js";
import { coatings } from "../src/environment.js";

it("pins one model per version and batches copies across terrain and co-op edits", async () => {
  const m = lantern(),
    pose = { x: 500, y: 0, z: 0, yaw: 45, scale: 100 };
  const one = putModel(undefined, m, pose),
    two = putModel(one, m, { ...pose, x: -500 });
  expect(two).toHaveLength(1);
  expect(two[0].hash).toBe(await sha256Hex(canonical(m)));
  m.parts[0].x = 35;
  const three = putModel(two, m, pose);
  expect(three).toHaveLength(2);
  expect(three[0].hash).not.toBe(assetId(m));
  const before = { ...studio(), models: two },
    after = { ...studio(), models: three };
  expect(applyEdit({ ...newRecipe(1), studio: before }, difference(before, after)).studio?.models).toEqual(three);
  const group = new T.Group(),
    placed = new PlacedModels(group);
  placed.apply(two, () => 0);
  expect(group.children.length).toBe(4);
  const mesh = group.children[0] as T.InstancedMesh;
  expect(mesh.count).toBe(2);
  placed.apply(two, () => 2);
  expect(group.children[0]).toBe(mesh);
  const transform = new T.Matrix4();
  mesh.getMatrixAt(1, transform);
  expect(transform.elements.slice(12, 15)).toEqual([-0.5, 2, 0]);
  placed.apply([], () => null);
  expect(group.children).toHaveLength(0);
  for (const invalid of [
    [{ ...one[0], model: m }],
    [...one, ...one],
    [{ ...one[0], poses: Array(65).fill(pose) }],
    [{ ...one[0], poses: [{ ...pose, x: 99999 }] }],
  ])
    expect(() => readAssets(invalid)).toThrow();
});
it("keeps part identities, selection and undo local to a draft", () => {
  const d = new Draft(),
    first = d.part,
    raw = JSON.stringify(d.model);
  d.add();
  expect(d.part.id).not.toBe(first.id);
  const clone = d.part;
  d.remove();
  d.history();
  expect(d.part).toEqual(clone);
  d.history();
  expect(d.part).toEqual(first);
  d.history(true);
  expect(d.part).toEqual(clone);
  d.restore(raw);
  expect(d.model).toEqual(lantern());
  d.history();
  expect(d.part).toEqual(clone);
  d.add("Plane");
  expect(d.future).toHaveLength(0);
});
it("rejects unsupported or malformed drafts before replacing the working copy", () => {
  const d = new Draft(),
    raw = JSON.stringify(d.model);
  for (const patch of [
    { id: 2 },
    { x: -401 },
    { depth: 0 },
    { yaw: 360 },
    { name: "" },
    { height: 1.5 },
    { finish: "unknown" },
    { shape: "script" },
    { behavior: "code" },
  ]) {
    const m = lantern();
    Object.assign(m.parts[0], patch);
    expect(() => d.restore(JSON.stringify(m))).toThrow();
    expect(JSON.stringify(d.model)).toBe(raw);
  }
  expect(() => decodeDraft(" ".repeat(12001))).toThrow();
  for (const shape of forms) d.add(shape);
  while (d.model.parts.length < limit) d.add();
  expect(d.model.parts).toHaveLength(limit);
  expect(() => d.add()).toThrow();
});
it("reuses the kit layer format, batches by finish and omits the preview transform", () => {
  expect(coatings({ finishes: { gray: enamel } }).finishes?.gray).toEqual(enamel);
  const d = new Draft(),
    parts = new Parts();
  parts.draw(d.model);
  expect(parts.triangles).toBeLessThan(MODEL_BUDGET.triangles);
  expect(parts.meshes[0].material).toBe(parts.meshes[1].material);
  parts.group.position.set(40, 40, 40);
  const glb = parts.compact();
  expect(glb.children).toHaveLength(4);
  const box = new T.Box3().setFromObject(glb, true);
  expect(box.min.y).toBeCloseTo(0);
  expect(box.max.y).toBeCloseTo(0.498);
  for (const m of glb.children) (m as T.Mesh).geometry.dispose();
  for (const shape of forms) d.add(shape);
  parts.draw(d.model);
  const all = parts.compact();
  expect(all.children.length).toBeLessThanOrEqual(5);
  for (const m of all.children) (m as T.Mesh).geometry.dispose();
  parts.dispose();
});
