import { MeshDesk, PickIndex, summary, type PickMode } from "../sites/forge/src/mesh/index.js";
import assert from "node:assert/strict";
const desk = new MeshDesk();
let t = performance.now();
desk.run([["box", [0, 0, 0], [990, 990, 10], [99, 99, 1]]]);
console.log("grid", performance.now() - t, "ms", summary(desk.state));
assert.equal(desk.state.points.length, 20000);
t = performance.now();
const picker = new PickIndex(desk.state);
console.log("index", performance.now() - t, "ms");
function time(name: string, fn: (i: number) => void, iterations = 500) {
  const times: number[] = [];
  for (let i = 0; i < iterations + 50; i++) {
    const start = performance.now();
    fn(i);
    if (i >= 50) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  console.log(
    name,
    "ms median / p95 / max",
    ...[0.5, 0.95, 1].map((f) => times[Math.ceil(f * times.length) - 1].toFixed(4)),
  );
}
for (const mode of ["point", "edge", "face", "loop"] as PickMode[])
  for (const method of ["ray", "touch"]) {
    time(mode + " " + method, (i) => {
      const x = ((i * 17) % 980) - 490,
        y = ((i * 31) % 980) - 490;
      const hit =
        method === "ray" ? picker.ray([x, y, 50], [0.01, 0.02, -1], mode) : picker.touch([x, y, 7], 4, mode);
      assert.ok(hit && Math.abs(hit.at[2] - 5) < 1e-9 && hit.selection.ids.length > 0);
    });
  }
desk.run([["select", { kind: "point", ids: [12345] }]]);
time(
  "one point preview",
  (i) => {
    desk.preview([["move", [i / 100, 0, 0]]]);
  },
  100,
);
