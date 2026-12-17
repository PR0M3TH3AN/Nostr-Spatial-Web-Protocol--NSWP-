import { expect, it } from "vitest";
import * as T from "three";
import { cage, elements, type Cage, type Op } from "../src/studio-cage.js";
import { Draft, decodeDraft, type Model } from "../src/studio-model.js";
import { Parts } from "../src/studio-mesh.js";
import { MeshEdit } from "../src/studio-edit.js";
import { assetId, bodyBounds, putModel } from "../src/studio-assets.js";
import { handlePoint } from "../src/studio-grip.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import type { UiAction } from "nswp-sdk/ui";

function closed(c: Cage) {
  const edges = new Map<string, number>();
  for (const f of c.faces)
    f.forEach((a, i) => {
      const b = f[(i + 1) % 4],
        k = Math.min(a, b) + "," + Math.max(a, b);
      edges.set(k, (edges.get(k) ?? 0) + (a < b ? 1 : -1));
    });
  expect([...edges.values()].every((n) => !n)).toBe(true);
  expect(c.points.length - edges.size + c.faces.length).toBe(2);
}
function box(edits: Op[] = []): Model {
  const d = new Draft();
  d.add("Box");
  return {
    version: 1,
    next: d.model.next,
    parts: [{ ...d.part, width: 100, height: 200, depth: 100, ...(edits.length ? { edits } : {}) }],
  };
}
const rise: Op = ["Extrude", 2, 50, 100, 200, 100];
it("keeps the cap at its original height when beveling a rectangular box", () => {
  const c = cage("Box", [["Bevel", 2, 10, 100, 200, 100]]);
  expect(c.faces.length).toBe(10);
  expect(c.points[3]).toEqual([-500, 450, 500]);
  expect(c.points[c.faces[2][0]]).toEqual([-400, 500, 400]);
  expect(Math.max(...c.points.map((p) => p[1]))).toBe(500);
  closed(c);
});
it("cuts a closed strip with shared vertices through extrusions, insets and beveled faces", () => {
  for (const steps of [
    [],
    [rise],
    [rise, ["Bevel", 2, 10, 100, 200, 100]],
    [rise, ["Inset", 2, 20, 100, 200, 100]],
  ] as Op[][]) {
    const n = elements(cage("Box", steps), "Edge").length;
    for (let i = 0; i < n; i++) closed(cage("Box", [...steps, ["Cut", i]]));
  }
  expect(cage("Plane", [["Cut", 0]]).points).toHaveLength(6);
});
it("moves shared corners, reverses winding, deletes unused vertices and rejects damaged saves", () => {
  const c = cage("Plane", [
    ["Edge", 0, 0, -100, 0],
    ["Vertex", 1, 0, 0, 50],
    ["Flip", 0],
  ]);
  expect(c.points[1]).toEqual([500, -600, 50]);
  expect(c.faces[0]).toEqual([3, 2, 1, 0]);
  expect(
    cage("Plane", [
      ["Cut", 0],
      ["Delete", 1],
    ]).points.length,
  ).toBe(4);
  const d = new Draft(),
    before = d.model;
  for (const edits of [
    [],
    null,
    ["x"],
    [[null, 0]],
    [["Cut", 0, 2]],
    [["Edge", 99, 0, 5, 0]],
    [["Face", 0, -1000, 0, 0]],
    [["Vertex", 0, 1.2, 0, 0]],
    [
      ["Delete", 0],
      ["Flip", 6],
    ],
    [["Flip"]],
    [["Extrude", 2, 5, 0, 30, 60]],
    [["Inset", 2, 50, 100, 200, 100]],
    [
      ["Cut", 0],
      ["Face", 0, 5000, 0, 0],
    ],
    Array(49).fill(["Flip", 0]),
  ]) {
    const m = box();
    Object.assign(m.parts[0], { edits });
    expect(() => d.restore(JSON.stringify(m))).toThrow();
    expect(d.model).toBe(before);
    expect(d.past).toHaveLength(0);
  }
  expect(() => cage("Plane", [["Delete", 0]])).toThrow();
  expect(() => cage("Plane", [["Bevel", 0, 5, 60, 60, 60]])).toThrow();
  expect(() => cage("Sphere", [rise])).toThrow();
});
it("preserves immutable geometry, four-sided grip bounds, finish batching and LOD parity", () => {
  const model = box([rise]);
  const old = assetId(model);
  const a = new Parts();
  a.draw(model);
  const g = a.meshes[0].geometry,
    dispose: string[] = [];
  g.addEventListener("dispose", () => dispose.push("gone"));
  expect(bodyBounds(model, 100)).toEqual({ x: 150, y: 245, z: 0, w: 100, h: 250, d: 100 });
  expect(handlePoint(model.parts[0]).y).toBeCloseTo(0.245);
  for (const tier of [0, 1, 2] as const) {
    const group = a.compact(tier);
    expect(group.children).toHaveLength(1);
    const mesh = group.children[0] as T.Mesh;
    expect(mesh.geometry.index?.count).toBe(60);
    expect(new T.Box3().setFromObject(mesh).max.y).toBeCloseTo(0.37);
    expect(mesh.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
    mesh.geometry.dispose();
  }
  a.draw(decodeDraft(JSON.stringify(model)));
  expect(a.meshes[0].geometry).toBe(g);
  a.draw(box());
  expect(dispose).toEqual(["gone"]);
  expect(assetId(model)).toEqual(old);
  a.dispose();
});
it("shares the recipe through the co-op envelope and retains the original pinned version", () => {
  const d = new Draft();
  d.add("Box");
  const pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 100 };
  const first = putModel(undefined, d.model, pose);
  d.change((_, part) => {
    part.edits = [rise, ["Cut", 0]];
  });
  const after = { ...studio(), models: putModel(first, d.model, { ...pose, x: 1000 }) };
  const before = { ...studio(), models: first };
  const packet = difference(before, after);
  expect(JSON.stringify(packet).length).toBeLessThan(3200);
  expect(applyEdit({ ...newRecipe(1), studio: before }, packet).studio?.models).toEqual(after.models);
  expect(first[0].model.parts.at(-1)?.edits).toBeUndefined();
  d.history();
  expect(assetId(d.model)).toBe(first[0].hash);
  d.history(true);
  expect(assetId(d.model)).toBe(after.models[1].hash);
});
it("discards interrupted drags and reduces motion tenfold with precision held", () => {
  const d = new Draft();
  d.add("Box");
  const actions = new Map<string, UiAction>();
  const parts = new Parts();
  parts.draw(d.model);
  const mesh = parts.meshes.at(-1)!;
  const e = new MeshEdit(
    d,
    () => e.draw(mesh),
    (text) => {
      throw Error(text);
    },
  );
  e.actions(
    (a) => actions.set(a.id, a),
    () => {},
  );
  actions.get("fg-studio-mesh-Face")!.act();
  const ray = new T.Ray(new T.Vector3(0.15, 0.22, 0.5), new T.Vector3(0, 0, -1));
  const hit = { point: new T.Vector3(0.15, 0.22, 0.03), faceIndex: 8 } as T.Intersection;
  mesh.updateMatrixWorld(true);
  e.select(mesh, hit);
  for (const [cancel, fine] of [
    [true, false],
    [false, true],
    [false, false],
  ]) {
    e.start(1, ray, hit, mesh);
    const moved = ray.clone();
    moved.origin.y += 0.012;
    const before = mesh.geometry.attributes.position.array.slice();
    e.move(1, moved, fine);
    expect(mesh.visible).toBe(false);
    expect(mesh.geometry.attributes.position.array).toEqual(before);
    expect(e.root.children.some((o) => o instanceof T.Mesh && o.visible && o.material === mesh.material)).toBe(true);
    e.end(1, cancel);
    expect(mesh.visible).toBe(true);
    if (cancel) expect(d.part.edits).toBeUndefined();
  }
  expect(d.part.edits).toEqual([
    ["Face", 4, 0, 20, 0],
    ["Face", 4, 0, 200, 0],
  ]);
  e.dispose();
  parts.dispose();
});
