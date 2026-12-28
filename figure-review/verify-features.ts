import assert from "node:assert/strict";
import {
  MeshDesk,
  check,
  summary,
  vertices,
  type Command,
  type Feature,
  expandFeature,
} from "../sites/forge/src/mesh/index.js";
import { makeHound, makeMan, bracken, otis, tobin, wolf } from "../sites/forge/src/figure-variants.js";
import { recipe } from "../sites/forge/src/figure-recipe.js";
const d = new MeshDesk();
const examples: Feature[] = [
  ["dress", [0, 800, 0], 122, 410, 214, 0x663344],
  ["eye", [0, 0, 0], 21, 0x457385, "lid"],
  [
    "hair",
    [
      [0, 80, 0],
      [10, 19, 0],
      [0, 0, 12],
    ],
    14,
    0x532412,
  ],
  ["paw", [0, 0, 0], 105, 0x875421],
];
for (const c of examples) {
  const before = d.state;
  d.run([c]);
  assert.equal(summary(d.state).triangles, summary(new MeshDesk().preview(expandFeature(c))).triangles);
  assert.equal(d.state.selection.ids.length, d.state.faces.length);
  assert.equal(check(d.state).folded.length, 0);
  assert.ok(d.undo());
  assert.equal(d.state, before);
}
d.run([
  ["box", [0, 0, 0], [100, 100, 100]],
  ["paint", 0x707070, "fur"],
  ["name", "base"],
]);
const original = d.state;
d.run([["furEdge", [0, 0, 0], [0, 1, 0], 50, 0xe0e0e0]]);
for (const i of vertices(d.state))
  assert.deepEqual(d.state.tint.get(i), d.state.points[i]![1] > 0 ? [2, 2, 2] : undefined);
assert.ok(d.undo());
assert.equal(d.state, original);
const invalid: Command[] = [
  ["dress", [0, 0, 0], 100, -5, 100, 4],
  [
    "hair",
    [
      [0, 0, 0],
      [1, 1, 1],
    ],
    12,
    12,
    0.5,
    11,
  ],
  ["eye", [0, 0, 0], 5, 0, "lid", 3],
  ["paw", [0, 0, 0], NaN, 0],
  ["furEdge", [0, 0, 0], [0, 0, 0], 50, 0],
  [
    "inlay",
    "base",
    [
      [0, 0, 50],
      [NaN, 0, 50],
    ],
    3,
    0,
    "fur",
  ],
  ["graft", ["base", "first"]],
];
for (const c of invalid) {
  assert.throws(() => d.run([c]));
  assert.equal(d.state, original);
}
d.run([
  ["select", { facing: [0, 1, 0] }],
  ["collect", "top"],
  ["box", [0, 110, 0], [60, 40, 60]],
  ["select", { facing: [0, -1, 0], within: [[0, 90, 0], 10] }],
  ["name", "cap"],
  ["select", { group: "top" }],
]);
const before = d.state;
d.run([["graft", ["cap", "first"]]]);
assert.equal(check(d.state).border.length + check(d.state).winding.length, 0);
assert.ok(d.undo());
assert.equal(d.state, before);
assert.deepEqual(makeMan(0, otis), recipe("villager", 0));
assert.deepEqual(makeMan(0, tobin), recipe("tobin", 0));
assert.deepEqual(makeHound(0, bracken), recipe("dog", 0));
assert.deepEqual(makeHound(0, wolf), recipe("wolf", 0));
assert.throws(() => makeMan(0, { height: 0 }));
assert.throws(() => makeHound(0, { coat: -1 }));
console.log("features, gradients, validation, graft undo and variants passed");
