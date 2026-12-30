import { PartTransform } from "../src/studio-transform.js";
import { expect, it } from "vitest";
import * as T from "three";
import { cage, elements, faceAt, type Cage, type Op } from "../src/studio-cage.js";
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
      const b = f[(i + 1) % f.length],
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

it("welds an edge to its midpoint or last vertex and keeps the result editable", () => {
  const merge: Op = ["Merge", 0, 0, 1];
  const c = cage("Box", [merge]);
  expect(c.points).toHaveLength(7);
  expect(c.points[0]).toEqual([0, -500, 500]);
  expect(cage("Box", [["Merge", 1, 1, 0]]).points[0]).toEqual([-500, -500, 500]);
  expect(c.faces.map((f) => f.length)).toEqual([4, 4, 4, 3, 3, 4]);
  closed(c);
  expect(Array.from({ length: 10 }, (_, i) => faceAt(c, i))).toEqual([0, 0, 1, 1, 2, 2, 3, 4, 5, 5]);
  for (let i = 0; i < elements(c, "Edge").length; i++) closed(cage("Box", [merge, ["Cut", i]]));
  for (const name of ["Extrude", "Inset"] as const) closed(cage("Box", [merge, [name, 4, 10, 100, 200, 100]]));
  const pyramid = cage("Box", [["Merge", 0, 3, 2, 6, 7]]);
  closed(pyramid);
  expect(pyramid.faces.filter((f) => f.length === 3)).toHaveLength(4);
  expect(pyramid.points).toHaveLength(5);
  const plane = cage("Plane", [
    ["Merge", 0, 0, 1],
    ["Extrude", 0, 15, 60, 60, 60],
  ]);
  expect(plane.faces.map((f) => f.length)).toEqual([3, 4, 4, 4]);
});
it("refuses pinches, folded or empty welds, stale selections and malformed multi-moves without replacing a draft", () => {
  const d = new Draft(),
    before = d.model;
  for (const op of [
    ["Merge", 0, 0, 6],
    ["Merge", 1, 0, 2],
    ["Merge", 0, 0, 1, 2, 3, 4, 5, 6, 7],
    ["Merge", 0, 0, 0],
    ["Merge", 2, 1, 2],
    ["Merge", 0, 0, 8],
    ["Merge", 0, 1],
    ["Move", 0, 1, 2, 1],
    ["Move", 1, 2, 3, 7, 0, 7],
    ["Move", 1, 2, 3, 7, 8],
  ]) {
    expect(() => d.restore(JSON.stringify(box([op as Op])))).toThrow();
    expect(d.model).toBe(before);
  }
});
it("retains mixed face geometry, UVs, winding, hashes, grip position and fitted bounds after a co-op round trip", () => {
  const m = box([
    ["Move", 0, 100, 0, 2, 3, 6, 7],
    ["Merge", 0, 3, 2, 6, 7],
  ]);
  const versions = putModel(undefined, m, { x: 0, y: 0, z: 0, yaw: 0, scale: 100 });
  const base = studio(),
    after = { ...base, models: versions };
  const copy = applyEdit({ ...newRecipe(1), studio: base }, difference(base, after)).studio!.models![0];
  expect(copy.hash).toBe(assetId(m));
  expect(bodyBounds(copy.model, 100)).toEqual({ x: 150, y: 230, z: 0, w: 100, h: 220, d: 100 });
  expect(handlePoint(copy.model.parts[0]).y).toBeCloseTo(0.23);
  const parts = new Parts();
  parts.draw(copy.model);
  for (const level of [0, 1, 2] as const) {
    const mesh = parts.compact(level).children[0] as T.Mesh;
    const g = mesh.geometry;
    expect(g.index?.count).toBe(18);
    expect(g.attributes.position.count).toBe(16);
    expect(g.attributes.uv.count).toBe(g.attributes.position.count);
    for (let i = 0; i < g.attributes.normal.count; i++)
      expect(new T.Vector3().fromBufferAttribute(g.attributes.normal, i).length()).toBeCloseTo(1);
    mesh.geometry.dispose();
  }
  parts.dispose();
});
it("moves adjoining faces and edges once per corner and keeps drags and merges atomic", () => {
  const d = new Draft();
  d.add("Box");
  const actions = new Map<string, UiAction>(),
    parts = new Parts();
  parts.draw(d.model);
  const mesh = parts.meshes.at(-1)!;
  const e = new MeshEdit(
    d,
    () => {
      parts.draw(d.model);
      e.draw(mesh);
    },
    (text) => {
      throw Error(text);
    },
  );
  e.actions(
    (a) => actions.set(a.id, a),
    () => {},
  );
  const press = (id: string) => {
    const row = actions.get("fg-studio-mesh-" + id)!;
    expect(row.hidden?.()).toBeFalsy();
    row.act();
  };
  /** "Move by": the row's own value counts from its lowest, −100 mm. */
  const moveBy = (mm: number) => {
    const row = actions.get("fg-studio-mesh-offset")!;
    expect(row.hidden?.()).toBeFalsy();
    row.act(String(mm + 100));
  };
  const select = (id: number, add: boolean) => e.select(mesh, { faceIndex: id * 2 } as T.Intersection, add);
  press("Face");
  select(0, false);
  select(4, true);
  e.draw(mesh);
  moveBy(15);
  const edit = d.part.edits![0];
  expect(edit[0]).toBe("Move");
  expect(new Set(edit.slice(4))).toEqual(new Set([0, 1, 2, 3, 5, 6]));
  expect(edit).toHaveLength(10);
  const c = cage("Box", d.part.edits);
  expect(c.points[1][1]).toBe(-250);
  expect(c.points[4][1]).toBe(-500);
  d.history();
  e.draw(mesh);
  press("Edge");
  press("multi");
  press("next");
  press("multi");
  moveBy(15);
  expect(d.part.edits![0].slice(4)).toHaveLength(3);
  d.history();
  e.draw(mesh);
  press("Vertex");
  press("multi");
  press("next");
  press("multi");
  const ray = new T.Ray(new T.Vector3(0.15, 0.22, 0.5), new T.Vector3(0, 0, -1));
  mesh.updateWorldMatrix(true, false);
  e.start(7, ray, { point: new T.Vector3(0.15, 0.22, 0.03) } as T.Intersection, mesh);
  ray.origin.y += 0.006;
  e.move(7, ray, false);
  e.end(7);
  expect(d.part.edits).toEqual([["Move", 0, 100, 0, 0, 1]]);
  press("merge");
  expect(d.part.edits?.at(-1)).toEqual(["Merge", 0, 0, 1]);
  expect(mesh.geometry.index?.count).toBe(30);
  d.history();
  e.draw(mesh);
  expect(d.part.edits).toHaveLength(1);
  d.history(true);
  e.draw(mesh);
  expect(d.part.edits).toHaveLength(2);
  e.dispose();
  parts.dispose();
});

it("rebases two-hand changes without drift or a jump on release and saves exactly one undo", () => {
  const d = new Draft(),
    table = new T.Group(),
    g = new PartTransform();
  table.rotation.y = Math.PI / 4;
  table.scale.setScalar(2);
  table.position.set(4, 8, 2);
  const pos = (x: number, y: number, z: number) => table.localToWorld(new T.Vector3(x, y, z));
  d.add("Box");
  const start = d.part;
  g.hands(start, table, pos(-0.1, 0, 0), null, false);
  g.hands(start, table, pos(-0.1, 0.05, 0), null, false);
  g.hands(start, table, pos(-0.1, 0.05, 0), pos(0.1, 0.05, 0), false);
  for (let i = 0; i < 72; i++) {
    const pose = g.hands(start, table, pos(0, 0.06, 0.15), pos(0, 0.06, -0.15), false);
    expect(pose).toMatchObject({ x: 150, y: 280, z: 0, yaw: 90, width: 90, height: 90, depth: 90 });
  }
  g.hands(start, table, null, pos(0, 0.06, -0.15), false);
  g.hands(start, table, null, pos(0.01, 0.06, -0.15), false);
  expect(d.part).toBe(start);
  g.finish(d);
  expect(d.part).toMatchObject({ x: 160, y: 280, yaw: 90, width: 90 });
  d.history();
  expect(d.part).toBe(start);
});
it("respects position snap, precision, cancellation and limits during whole-part moves", () => {
  const d = new Draft(),
    table = new T.Group(),
    g = new PartTransform(),
    zero = new T.Vector3();
  g.snap = 5;
  g.hands(d.part, table, zero, null, false);
  expect(g.hands(d.part, table, new T.Vector3(0.008, 0, 0), null, false)?.x).toBe(10);
  g.hands(d.part, table, new T.Vector3(0.008, 0, 0), null, true);
  expect(g.hands(d.part, table, new T.Vector3(0.048, 0, 0), null, true)?.x).toBe(14);
  expect(g.hands(d.part, table, new T.Vector3(25, 0, 0), null, true)?.x).toBe(2000);
  g.finish(d, true);
  expect(d.past.length).toBe(0);
});
