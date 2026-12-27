// Byte counts are measurements of local JSON candidates, not a world format.
import { deflateSync } from "node:zlib";
import {
  check,
  crossings,
  evaluate,
  MeshDesk,
  summary,
  surface,
  type Mesh,
} from "../sites/forge/src/mesh/index.js";
import { chair, hand } from "../sites/forge/src/mesh/studies.js";
import { reduce } from "../sites/forge/src/mesh/reduce.js";
function bytes(data: unknown) {
  const json = JSON.stringify(data);
  return [Buffer.byteLength(json), deflateSync(json).length];
}
function compact(m: Mesh) {
  return [
    m.points,
    m.faces.map((f) => f && [f.v, f.material, f.color]),
    [...m.tint],
    [...m.creases],
    [...m.groups],
    m.modifiers,
  ];
}
for (const study of [chair, hand]) {
  const d = new MeshDesk(),
    steps = study();
  const start = performance.now();
  let m!: Mesh;
  d.run(steps, (draft) => {
    m = evaluate(draft);
  });
  const built = performance.now();
  surface(m);
  const packed = performance.now();
  console.log(
    study.name,
    steps.length,
    "commands",
    bytes(steps),
    "cage",
    bytes(compact(d.state)),
    "evaluated",
    bytes(compact(m)),
  );
  console.log(
    "build ms",
    built - start,
    "buffers ms",
    packed - built,
    "cage",
    summary(d.state).points,
    "points",
    summary(m).points,
    "triangles",
    summary(m).triangles,
  );
  for (const target of study === hand ? [1200, 440, 160] : [3000, 800]) {
    const start = performance.now(),
      { mesh, error } = await reduce(m, target);
    const cost = performance.now() - start;
    const { poles, ...issues } = check(mesh);
    const x = crossings(mesh);
    console.log(
      "target",
      target,
      "actual",
      summary(mesh).triangles,
      "points",
      summary(mesh).points,
      "ms",
      cost,
      "relative error",
      error,
      "crossings",
      x.faces.length,
      x.truncated ? "(partial)" : "",
      "issues",
      Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, v.length])),
    );
  }
}
