import { MeshDesk, triangles, check, cross, dot, type Command } from "../sites/forge/src/mesh/index.js";
import assert from "node:assert/strict";
function test(b: Command[], expected: number[], label: string) {
  const d = new MeshDesk();
  d.run([["box", [0, 0, 0], [100, 100, 100]], ["name", "block"], ...b, ["name", "tool"]]);
  for (const [i, mode] of (["join", "cut", "intersect"] as const).entries()) {
    try {
      const r = d.preview([["boolean", mode, "block", "tool"]]);
      let volume = 0;
      for (const f of r.faces)
        if (f)
          for (const [i, j, k] of triangles(r, f.v))
            volume += dot(r.points[i]!, cross(r.points[j]!, r.points[k]!)) / 6;
      const q = check(r);
      console.log(label, mode, Math.round(volume), q.folded.length);
      assert.equal(q.winding.length + q.nonManifold.length + q.border.length + q.folded.length, 0);
      assert.ok(Math.abs(volume - expected[i]) < 0.001);
    } catch (e) {
      console.error(label, mode, (e as Error).message);
      process.exitCode = 1;
    }
  }
}
test([["box", [50, 0, 0], [100, 100, 100]]], [1500000, 500000, 500000], "flush");
test([["box", [45, 45, 45], [100, 100, 100]]], [2000000 - 55 ** 3, 1000000 - 55 ** 3, 55 ** 3], "corner");
test([["box", [0, 0, 0], [40, 40, 40]]], [1000000, 936000, 64000], "inside");
test([["box", [0, 0, 0], [100, 100, 100]]], [1000000, 0, 1000000], "same");
test([["box", [100, 0, 0], [100, 100, 100]]], [2000000, 1000000, 0], "touch");
test([["box", [150, 0, 0], [100, 100, 100]]], [2000000, 1000000, 0], "apart");
test(
  [
    [
      "loft",
      1,
      8,
      [
        [0, -80, 0, 20, 20],
        [0, 80, 0, 20, 20],
      ],
    ],
  ],
  [1000000 + 60 * 800 * Math.SQRT2, 1000000 - 100 * 800 * Math.SQRT2, 100 * 800 * Math.SQRT2],
  "through",
);
