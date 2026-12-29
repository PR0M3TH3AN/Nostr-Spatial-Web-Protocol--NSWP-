import { it, expect } from "vitest";
import * as T from "three";
import { decodeDraft, Draft } from "../src/studio-model.js";
import { assetId, modelTriangles, putModel, readAssets, studioStamps } from "../src/studio-assets.js";
import { cage, type Cage } from "../src/studio-cage.js";
import { Parts, enamel } from "../src/studio-mesh.js";
import { PartTransform } from "../src/studio-transform.js";
import { sites } from "../src/fx-data.js";
import { MovingPaint } from "../src/fire-support.js";

function boxes() {
  const d = new Draft();
  d.add("Box");
  d.add();
  const [a, b] = d.model.parts.slice(-2);
  d.restore(JSON.stringify({ version: 1, next: d.model.next, parts: [a, b] }));
  d.selection.depth = 9;
  return d;
}
const pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 100 };
function volume(g: Cage) {
  let n = 0;
  for (const f of g.faces) {
    const v = f.map((i) => new T.Vector3(...g.points[i]).multiplyScalar(0.001));
    for (let i = 1; i < f.length - 1; i++) n += v[0].dot(v[i].clone().cross(v[i + 1])) / 6;
  }
  return n;
}
it("root, nested groups and parts all transform atomically, with paths surviving versioned placement", () => {
  const d = boxes();
  d.selection.marked = [d.model.parts[1].id];
  d.group();
  d.selection.marked = d.members.map((p) => p.id);
  d.add("Box");
  d.group();
  expect(d.members.length).toBe(3);
  d.index = 0;
  d.selection.enter(d.part);
  expect(d.members.length).toBe(2);
  const original = structuredClone(d.model);
  d.transform({ ...d.part, yaw: 90, width: 120, height: 120, depth: 120 });
  expect(d.members.map((p) => p.z)).toEqual([40, -40]);
  expect(d.model.parts[2]).toEqual(original.parts[2]);
  d.selection.enter(d.part);
  expect(d.members.length).toBe(1);
  d.selection.up(d.part);
  expect(d.members.length).toBe(2);
  d.selection.up(d.part);
  expect(d.members.length).toBe(3);
  const placed = putModel(undefined, d.model, pose);
  expect(readAssets(placed)[0].model).toEqual(d.model);
  d.history();
  expect(d.model).toEqual(original);
  d.selection.depth = 0;
  expect(() => d.transform({ ...d.part, x: 1999 })).toThrow();
  expect(d.model).toEqual(original);
  const drag = new PartTransform(),
    parent = new T.Group();
  drag.hands(d.part, parent, new T.Vector3(), null, false);
  drag.hands(d.part, parent, new T.Vector3(0.01, 0.01, 0.01), null, false);
  drag.finish(d);
  expect(d.members.map((p) => p.x)).toEqual([160, 200, 160]);
  d.history();
  expect(d.model).toEqual(original);
});
it("keeps original operands until expansion, supports follow-on mesh edits and reuses a baked shape", () => {
  for (const [kind, width] of [
    ["Subtract", 40],
    ["Intersect", 20],
    ["Union", 100],
  ] as const) {
    const d = boxes(),
      original = structuredClone(d.model);
    d.combine(kind, d.model.parts[1].id);
    expect(d.part.width).toBe(width);
    const mesh = cage("Box", d.part.edits);
    expect(volume(mesh)).toBeCloseTo(1);
    expect(modelTriangles(d.model)).toBe(mesh.faces.length * 2);
    const next = new Draft();
    next.restore(JSON.stringify(d.model));
    next.separate();
    expect(next.model).toEqual(original);
    d.change((_, p) => {
      delete p.recipe;
    });
    d.change((_, p) => {
      p.edits!.push(["Face", 0, -10, 0, 0]);
    });
    expect(d.part.edits).toHaveLength(2);
    d.add("Box");
    d.combine("Union", d.model.parts[0].id);
    expect(d.model.parts).toHaveLength(1);
    expect(decodeDraft(JSON.stringify(d.model))).toEqual(d.model);
  }
});
it("cuts a closed through-hole and rejects malformed cages, open cutters and nested recipes", () => {
  const d = boxes();
  d.change((m) => {
    Object.assign(m.parts[1], { x: 150, width: 20, height: 20, depth: 80 });
  });
  d.combine("Subtract", d.model.parts[1].id);
  const g = cage("Box", d.part.edits);
  expect(volume(g)).toBeCloseTo(8 / 9);
  for (const bad of [
    { path: [1, 1] },
    { path: [-1] },
    { stamp: ["Fire", 0, 0, 0, 4000] },
    { edits: [["Mesh", 5, 0, 0]] },
    { edits: [["Mesh", 4, ...Array(12).fill(1), 3, 4, 5, 1]] },
    { recipe: ["Union", d.part, d.part] },
  ])
    expect(() => decodeDraft(JSON.stringify({ ...d.model, parts: [{ ...d.part, ...bad }] }))).toThrow();
  d.separate();
  d.change((m) => {
    m.parts[1].edits = [["Delete", 0]];
  });
  const saved = d.model;
  expect(() => d.combine("Union", d.model.parts[1].id)).toThrow();
  expect(d.model).toBe(saved);
});
it("bakes the editor layers into one shared surface and restores the old material after undo", () => {
  const d = new Draft(),
    view = new Parts();
  view.draw(d.model);
  const standard = view.meshes[0].material;
  d.change((m) => {
    m.glaze = { ...enamel, rough: 70, reflect: 33 };
  });
  view.draw(d.model);
  const custom = view.meshes[0].material;
  expect(custom).not.toBe(standard);
  expect(custom).toBe(view.meshes[1].material);
  expect(custom.roughnessMap).toBe(custom.metalnessMap);
  expect(custom.roughnessMap!.image.data[1]).toBe(179);
  expect(custom.roughnessMap!.image.data[2]).toBe(84);
  d.history();
  view.draw(d.model);
  expect(view.meshes[0].material.roughnessMap).toBeNull();
  view.dispose();
  expect(() => decodeDraft(JSON.stringify({ ...d.model, glaze: { url: "https://example.invalid" } }))).toThrow();
});
it("binds a particle stamp to the intended copy, with placement scale and surface projection", () => {
  const d = boxes();
  d.change((_, p) => {
    p.stamp = ["Sparks", 0, 500, 0, -1];
  });
  const a = putModel(undefined, d.model, pose);
  const b = putModel(a, d.model, { ...pose, scale: 200 });
  const [s] = sites(studioStamps(b, d.model))!;
  expect(s.studioFace).toEqual({ hash: assetId(d.model), copy: 1, part: d.part.id });
  expect(s.y).toBe(90);
  const parts = new Parts();
  parts.draw(d.model);
  const paint = MovingPaint.onPart(s, {
    matrix: new T.Matrix4().makeScale(2, 2, 2),
    part: parts.meshes[0],
    visible: true,
  });
  paint.sync();
  expect(paint.graph[0].point.y).toBeCloseTo(0.53);
  parts.dispose();
});

it("operates Studio's shared desktop and wrist actions from a single root selection", async () => {
  const { Workbench } = await import("../src/studio-bench.js");
  const f = {
    panel: "studio",
    group: new T.Group(),
    view: { active: true },
    editorCamera: new T.PerspectiveCamera(),
    blockout: { state: {} },
    warning: (s: string) => {
      throw Error(s);
    },
  };
  const kit = { scene: new T.Scene(), controls: { add() {} } };
  const bench = new Workbench(f as never, kit as never);
  Object.assign(f, { bench });
  const actions = new Map<string, import("nswp-sdk/ui").UiAction>();
  bench.actions((a) => {
    expect(actions.has(a.id)).toBe(false);
    actions.set(a.id, a);
  });
  const run = (id: string, v?: string) => {
    const action = actions.get("fg-studio-" + id)!;
    expect(action.hidden?.(), id).toBeFalsy();
    action.act(v);
  };
  bench.frame();
  const d = bench.draft;
  expect(d.members).toHaveLength(24);
  run("group-enter");
  expect(d.members.length).toBeLessThan(24);
  run("group-enter");
  expect(d.members).toHaveLength(1);
  run("group-up");
  run("group-up");
  expect(d.members).toHaveLength(24);
  run("surface-settings");
  run("surface-layers");
  run("surface-l-add");
  expect(d.model.glaze?.layers).toHaveLength(3);
  run("zoom", "110");
  expect(bench.zoom).toBe(1.3);
  run("recenter");
  expect(bench.zoom).toBe(1);
  run("mesh-box");
  run("mesh-Object");
  run("solid-tool");
  run("copy");
  run("solid-Subtract");
  expect(d.part.recipe?.[0]).toBe("Subtract");
  run("solid-change-Union");
  expect(d.part.recipe?.[0]).toBe("Union");
  run("solid-bake");
  expect(d.part.recipe).toBeUndefined();
  expect(d.part.edits?.[0][0]).toBe("Mesh");
  f.panel = "terrain";
  bench.frame();
  expect(f.group.visible).toBe(true);
  expect(kit.scene.children).toHaveLength(0);
});
