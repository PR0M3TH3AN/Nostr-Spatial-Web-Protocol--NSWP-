// node --import tsx figure-review/verify.ts
import assert from "node:assert/strict";
import {
  MeshDesk,
  MeshModel,
  PickIndex,
  check,
  crossings,
  edges,
  ends,
  evaluate,
  mean,
  select,
  summary,
  topology,
  triangles,
  type Command,
  type Mesh,
} from "../sites/forge/src/mesh/index.js";
import { reduce } from "../sites/forge/src/mesh/reduce.js";
import { chair, hand } from "../sites/forge/src/mesh/studies.js";
import { chair as storeChair } from "../sites/forge/src/furniture-models.js";
import type { Model } from "../sites/forge/src/studio-model.js";

const box: Command = ["box", [0, 0, 0], [100, 100, 100]];
const top: Command = ["select", { facing: [0, 1, 0] }];
function build(...commands: Command[]) {
  const desk = new MeshDesk();
  desk.run(commands);
  return desk;
}
function closed(m: Mesh) {
  const { poles, ...issues } = check(m);
  for (const [k, ids] of Object.entries(issues)) assert.deepEqual(ids, [], k + " " + ids.slice(0, 8));
  const t = topology(m);
  for (const [e, hs] of t.sides) {
    assert.equal(hs.length, 2);
    assert.equal(hs[0].a, hs[1].b);
    assert.equal(hs[0].b, hs[1].a);
    assert.deepEqual(
      ends(e),
      [hs[0].a, hs[0].b].sort((a, b) => a - b),
    );
  }
  for (const s of m.groups.values()) assert.deepEqual(select(m, s), s);
}
{
  const d = build(box, top, ["name", "cuff"]),
    before = d.state,
    clone = structuredClone(before);
  const commands: Command[] = [
    ["extrude", [0, 14, 0]],
    ["paint", 0x123456, "Oak"],
    ["crease", 0.6],
  ];
  const preview = d.preview(commands);
  assert.deepEqual(d.state, clone);
  const messages = d.run(commands);
  assert.match(messages[0], /extruded 1 faces, 4 new points/);
  assert.deepEqual(d.state, preview);
  assert.equal(d.undo(), true);
  assert.equal(d.state, before);
  assert.deepEqual(before, clone);
  for (const bad of [
    ["move", [NaN, 0, 1]],
    ["paint", 1.1, "Oak"],
    ["name", ""],
    ["select", { within: [[0, 0, 0], Infinity] }],
    ["select", { group: "x" }],
    ["select", { unknown: true }],
    ["move", [0, 0, 0], 2],
    ["box", [0, 0, 0], [1, 1, 1], [256, 256, 256]],
    ["modifier", ["smooth", 4]],
  ]) {
    assert.throws(() => d.run([...commands, bad as Command]));
    assert.deepEqual(d.state, clone);
  }
  assert.ok(d.redo());
  assert.deepEqual(d.state, preview);
  for (let i = 0; i < 10; i++) d.run([["extrude", [0, 3, 0]]]);
  assert.deepEqual(
    select(d.state, { group: "cuff", material: "Oak", within: [[0, 94, 0], 0.1] }).ids,
    before.selection.ids,
  );
  closed(d.state);
}
{
  const d = build(["box", [0, 0, 0], [80, 40, 80], [2, 1, 2]], top, ["extrude", [0, 50, 0]]);
  assert.equal(d.state.points.length, 26); // one shared internal point, eight new boundary points
  closed(d.state);
  const pick = new PickIndex(d.state);
  for (const mode of ["point", "edge", "loop", "face"] as const) {
    const hit = pick.ray([19, 100, 12], [0, -4, 0], mode)!;
    assert.equal(hit.distance, 30);
    assert.deepEqual(pick.touch([19, 73, 12], 4, mode)!.selection, hit.selection);
    assert.deepEqual(select(d.state, hit.selection), hit.selection);
  }
  assert.equal(pick.touch([19, 80, 12], 4), undefined);
  assert.equal(pick.ray([19, 100, 12], [0, 1, 0]), undefined);
}
{
  const d = build(box, top, ["bevel", 5, 3, 0.9], ["inset", 0.25], ["extrude", [0, -12, 0]]);
  closed(d.state);
  d.run([["delete"]]);
  assert.equal(check(d.state).border.length, 4);
  d.run([["select", { kind: "edge", border: true }], ["fill"]]);
  closed(d.state);
}
{
  const d = build(box, top, ["name", "lid"]);
  const e = edges(d.state.faces[d.state.selection.ids[0]]!.v)[0];
  assert.equal(select(d.state, { ring: e }).ids.length, 4);
  d.run([
    ["select", { kind: "edge", ids: [e] }],
    ["name", "split"],
    ["cut", 0.25],
  ]);
  assert.equal(d.state.selection.ids.length, 4);
  assert.equal(select(d.state, { group: "split" }).ids.length, 2);
  assert.equal(select(d.state, { group: "lid" }).ids.length, 2);
  closed(d.state);
  const id = d.state.selection.ids[0];
  d.run([["select", { kind: "edge", ids: [id] }], ["dissolve"]]);
  const f = d.state.faces[d.state.selection.ids[0]]!;
  assert.equal(f.v.length, 6);
  assert.equal(triangles(d.state, f.v).length, 4);
  closed(d.state);
}
{
  const d = build(box, ["select", { kind: "point", ids: [0, 1] }], ["merge"]);
  closed(d.state);
  assert.equal(summary(d.state).points, 7);
  assert.equal(summary(d.state).triangles, 10);
}
{
  const d = build(["box", [50, 0, 0], [100, 100, 100], [1, 2, 2]], ["name", "half"], ["modifier", ["mirror", 0]]);
  const result = evaluate(d.state);
  closed(result);
  assert.equal(summary(result).points, 26);
  d.run([["modifier", ["smooth", 1]], ["apply"]]);
  closed(d.state);
  assert.equal(summary(d.state).points, 98);
  assert.equal(select(d.state, { group: "half" }).ids.length, 48);
}
{
  const d = build(box, ["modifier", ["smooth", 1]]);
  const p = evaluate(d.state).points[0]!;
  assert.ok(Math.abs(Math.abs(p[0]) - 250 / 9) < 1e-8);
  d.run([["crease", 1]]);
  assert.deepEqual(evaluate(d.state).points[0], d.state.points[0]);
  d.run([["replace", 0, null]]);
  assert.equal(d.state.modifiers.length, 0);
}
{
  const model: Model = {
    version: 1,
    next: 2,
    parts: [
      {
        id: 1,
        x: 30,
        y: 100,
        z: 40,
        yaw: 90,
        width: 30,
        height: 20,
        depth: 40,
        shape: "Box",
        name: "seat",
        finish: "Oak",
        edits: [["Extrude", 2, 5, 30, 20, 40]],
      },
    ],
  };
  const bytes = JSON.stringify(model),
    session = new MeshModel(model),
    d = session.open(1);
  closed(d.state);
  assert.deepEqual(mean(d.state, d.state.faces[2]!.v), [30, 115, 40]);
  d.run([["move", [2, 0, 0]]]);
  session.discard(1);
  assert.equal(JSON.stringify(model), bytes);
}
{
  const d = build(box, top, ["flip"]);
  assert.equal(check(d.state).winding.length, 4);
  d.run([["recalculate"]]);
  closed(d.state);
  const [a, , b] = edges(d.state.faces[d.state.selection.ids[0]]!.v);
  d.run([["knife", a, 0.35, b, 0.62]]);
  closed(d.state);
  assert.equal(summary(d.state).faces, 7);
}
{
  const d = build(box, top);
  const e = edges(d.state.faces[d.state.selection.ids[0]]!.v)[0];
  d.run([
    ["select", { kind: "edge", ids: [e] }],
    ["cut", 0.5],
  ]);
  const v = ends(d.state.selection.ids[0])[0];
  const guide = [...topology(d.state).star[v]].find((k) => !d.state.selection.ids.includes(k))!;
  const other = ends(guide).find((i) => i !== v)!;
  const desired = mean(d.state, [v, other]);
  d.run([["slide", guide, 0.5]]);
  assert.deepEqual(d.state.points[v], desired);
  closed(d.state);
}
{
  const d = build(box, top, ["split"], ["move", [0, 12, 0]], ["select", { kind: "edge", border: true }]);
  assert.equal(d.state.selection.ids.length, 8);
  d.run([["bridge", 1]]);
  closed(d.state);
}
{
  const d = build(
    ["box", [0, 0, 0], [80, 40, 80], [2, 1, 2]],
    top,
    ["delete"],
    ["select", { kind: "edge", border: true }],
  );
  const id = d.state.selection.ids.find(
    (e) => ends(e).every((i) => d.state.points[i]![2] === 40) && ends(e).some((i) => d.state.points[i]![0] === 40),
  )!;
  const ids = [id, ...d.state.selection.ids.filter((k) => k !== id)];
  const slot = topology(d.state).sides.get(id)![0];
  const offset = d.state.points[slot.b]![0] === 0 ? 1 : 0;
  d.run([
    ["select", { kind: "edge", ids }],
    ["grid", 2, offset],
  ]);
  closed(d.state);
  assert.equal(d.state.selection.ids.length, 4);
  d.run([
    ["individual", 3],
    [
      "path",
      [
        [0, 2, 0],
        [0.5, 3, 0],
      ],
    ],
  ]);
  closed(d.state);
}
{
  const model = storeChair(),
    bytes = JSON.stringify(model),
    overlays = new MeshModel(model);
  for (const p of model.parts) {
    const d = overlays.open(p.id);
    closed(d.state);
    d.run([["move", [1, 0, 0]]]);
  }
  assert.equal(JSON.stringify(model), bytes);
}
{
  const d = build(["box", [0, 0, 0], [100, 100, 100], [2, 2, 2]]);
  const p = d.state.points.findIndex((p) => p?.[0] === 0 && p[1] === 50 && p[2] === 0);
  assert.equal(select(d.state, { around: p }).ids.length, 8);
  d.run([
    ["select", { kind: "point", ids: [p] }],
    ["snapTo", [1, 52, 3]],
  ]);
  assert.deepEqual(d.state.points[p], [1, 52, 3]);
}
for (const angle of [45, 90, 120]) {
  const shape = evaluate(build(...hand(angle)).state);
  closed(shape);
  assert.deepEqual(crossings(shape), { faces: [], truncated: false });
}
{
  const d = build(box, ["box", [17, 12, 37], [100, 100, 100]]);
  assert.ok(crossings(d.state).faces.length > 0);
}
for (const study of [hand, chair]) {
  const script: Command[] = JSON.parse(JSON.stringify(study()));
  const d = build(...script);
  closed(d.state);
  const result = evaluate(d.state);
  closed(result);
  if (study === hand) {
    assert.deepEqual(crossings(result), { faces: [], truncated: false });
    for (const target of [1200, 440, 160]) {
      const { mesh } = await reduce(result, target);
      closed(mesh);
      assert.deepEqual(crossings(mesh), { faces: [], truncated: false });
      assert.ok(summary(mesh).triangles <= Math.ceil(target * 1.16));
    }
  }
  assert.ok(d.undo() && d.redo());
  assert.deepEqual(evaluate(d.state), result);
}
const { readFileSync } = await import("node:fs");
const examples = [...readFileSync("API.md", "utf8").matchAll(/```json\n([\s\S]*?)\n```/g)];
assert.equal(examples.length, 3);
for (const example of examples) {
  const d = build(...JSON.parse(example[1]));
  closed(evaluate(d.state));
}
console.log(
  "Passed mesh commands, preview, undo, invalid input, picks, groups, modifiers, legacy and both studies.",
);
