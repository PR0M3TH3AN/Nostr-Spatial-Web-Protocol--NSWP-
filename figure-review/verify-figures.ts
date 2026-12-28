import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import {
  MeshDesk,
  MeshSession,
  check,
  summary,
  transferNormals,
  bind,
  type Command,
} from "../sites/forge/src/mesh/index.js";
import { catalogue, figure } from "../sites/forge/src/figure-index.js";
import { recipe } from "../sites/forge/src/figure-recipe.js";
import { handPattern } from "../sites/forge/src/figure-body.js";
import { Pattern } from "../sites/forge/src/figure-tools.js";

const original: Command[] = [
  [
    "loft",
    1,
    8,
    [
      [0, 0, 0, 18, 17],
      [0, 12, 0, 19, 17],
    ],
  ],
  ["name", "rim"],
  [
    "loft",
    1,
    6,
    [
      [0, 18, 0, 20, 18],
      [0, 30, 0, 21, 18],
    ],
  ],
  ["name", "tip"],
];
const d = new MeshDesk();
d.run(original);
const prior = d.state;
d.run([["sew", ["rim", "last"], ["tip", "first"]]]);
assert.equal(check(d.state).border.length + check(d.state).winding.length, 0);
assert.ok(d.undo());
assert.equal(d.state, prior);
assert.ok(d.redo());
const next = d.state;
assert.throws(() =>
  d.run([
    [
      "part",
      "bad",
      [
        [
          "loft",
          1,
          7,
          [
            [0, 0, 0, 0, 1],
            [0, 10, 0, 5, 5],
          ],
        ],
      ],
    ],
  ]),
);
assert.equal(d.state, next);
const desk = new MeshDesk();
desk.run([
  ["box", [0, 0, 0], [10, 10, 10]],
  ["name", "target"],
  ["box", [0, 0, 0], [14, 14, 14]],
]);
const source = desk.state;
desk.run([["wrap", "target", 0, 6]]);
assert.equal(desk.state.points[8]!.map(Math.abs).join(","), "5,5,5");
assert.equal(source.points[8]!.map(Math.abs).join(","), "7,7,7");
const s = new MeshSession(d);
const packet = s.request([
  "weights",
  2,
  [
    [0, [-10, 0, 0], [-10, 30, 0], 10],
    [1, [10, 0, 0], [10, 30, 0], 10],
  ],
  [
    ["diffuse", 2, 3],
    ["pin", { side: 1 }, 1],
    ["reflect", 1, [[0, 1]]],
  ],
]);
assert.ok(packet && typeof packet === "object" && "buffers" in packet && "joint" in packet.buffers);
assert.throws(() => bind(next, 2, [[3, [0, 0, 0], [0, 0, 0], 1]]));
assert.ok(transferNormals(next, next, 2).changed > 0);
const h = new Pattern(0);
handPattern(h);
const hands = summary(d.preview(h.steps)).triangles - summary(d.state).triangles;
assert.equal(hands / 2, 1072);
console.log("hand triangles", hands / 2);
const output = [];
assert.equal(figure("other"), undefined);
for (const id of catalogue) {
  const t = performance.now(),
    f = figure(id)!;
  const build = performance.now() - t;
  assert.ok(f.joints.length <= 32 && f.forward === "+Z" && f.height > 0);
  for (const [i, j] of f.joints.entries()) assert.ok(j.parent < i);
  const begin = performance.now();
  for (let i = 0; i < 1000; i++) assert.equal(figure(id), f);
  const cached = (performance.now() - begin) / 1000;
  const steps = [],
    levels = [];
  for (const tier of [0, 1, 2] as const) {
    const level = f.levels[tier],
      commands = recipe(id, tier);
    steps.push(commands);
    const m = new MeshDesk().preview(JSON.parse(JSON.stringify(commands)));
    const issues = check(m),
      n = summary(m),
      sizes = Object.values(level).map((a) => a.byteLength);
    const counts = Object.fromEntries(Object.entries(issues).map(([k, a]) => [k, a.length]));
    assert.equal(
      counts.border + counts.nonManifold + counts.winding + counts.folded + counts.unused,
      0,
      id + tier + JSON.stringify(counts),
    );
    assert.equal(n.triangles, level.index.length / 3);
    const points = level.position.length / 3;
    assert.ok(level.index.every((i) => i < points));
    assert.ok(level.position.every(Number.isFinite) && level.normal.every(Number.isFinite));
    assert.ok(level.joint.every((i) => i < f.joints.length));
    assert.ok(level.surface.every((i) => i < f.materials.length));
    for (let i = 0; i < points; i++) {
      assert.equal(
        level.weight.subarray(i * 4, i * 4 + 4).reduce((a, b) => a + b),
        255,
      );
      const length = Math.hypot(...level.normal.subarray(i * 3, i * 3 + 3));
      assert.ok(Math.abs(length - 1) < 0.001, "zero normal " + id + tier + " " + i);
    }
    for (let i = 0; i < level.index.length; i += 3) {
      const [a, b, c] = level.index.subarray(i, i + 3);
      assert.equal(level.surface[a], level.surface[b]);
      assert.equal(level.surface[a], level.surface[c]);
    }
    const json = JSON.stringify(commands);
    levels.push({
      tier,
      triangles: n.triangles,
      points: n.points,
      renderPoints: points,
      steps: commands.length,
      source: json.length,
      deflated: deflateSync(json).length,
      buffers: sizes.reduce((a, b) => a + b),
      counts,
    });
  }
  const json = JSON.stringify({ steps, joints: f.joints, materials: f.materials });
  output.push({
    id,
    build,
    cached,
    height: f.height,
    joints: f.joints.length,
    source: json.length,
    deflated: deflateSync(json).length,
    levels,
  });
}
console.log(JSON.stringify(output));
writeFileSync("figure-review/round3/numbers.json", JSON.stringify(output, null, 2) + "\n");
