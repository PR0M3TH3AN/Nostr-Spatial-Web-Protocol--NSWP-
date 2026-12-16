import { it, expect } from "vitest";
import * as T from "three";
import { MODEL_BUDGET } from "@nswp/core";
import { Draft, decodeDraft, forms, lantern, limit } from "../src/studio-model.js";
import { enamel, Parts } from "../src/studio-mesh.js";
import { coatings } from "../src/environment.js";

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
