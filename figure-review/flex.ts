import { skeleton, skinField } from "../sites/forge/src/figure-bind.js";
import {
  check,
  crossings,
  cross,
  dot,
  sub,
  add,
  rotation,
  mix,
  triangles,
  copy,
  type Mesh,
  type V,
} from "../sites/forge/src/mesh/index.js";
type Hinge = [string, string, V, number, string[], number];
export function poses(m: Mesh, dog: boolean) {
  const joints = skeleton(dog),
    field = skinField(m, joints, dog);
  const X: V = [1, 0, 0],
    Y: V = [0, 1, 0],
    Z: V = [0, 0, 1];
  const pants = ["seat", "inseam", "leg0", "leg1"];
  // A sewn limb is no longer a closed volume on its own.
  const coat = ["trunk", ...Array.from({ length: 4 }, (_, i) => ["leg" + i, "root" + i]).flat()];
  const hinges: Hinge[] = [
    ["elbow", dog ? "knee1" : "elbow1", X, -1, dog ? coat : ["sleeve1", "arm1", "hem1", "cuff1"], dog ? 368 : 467],
    ["knee", dog ? "knee3" : "knee1", X, 1, dog ? coat : pants, dog ? 411 : 568],
    [
      "shoulder",
      dog ? "hip1" : "shoulder1",
      dog ? X : Z,
      dog ? -1 : 1,
      dog ? coat : ["sleeve1", "arm1", "hem1"],
      dog ? 454 : 571,
    ],
    ["hip", dog ? "hip3" : "hip1", X, -1, dog ? coat : pants, dog ? 461 : 611],
    ["neck", "head", Y, 1, dog ? ["ruff"] : ["neck"], dog ? 580 : 496],
    ["jaw", "jaw", X, 1, dog ? ["jaw", "tongue"] : ["beard", "lip"], dog ? 418 : 343],
  ];
  function pose(name: string, axis: V, angle: number, src = m) {
    const j = joints.findIndex((b) => b.name === name),
      { x, y, z } = joints[j].rest;
    const origin: V = [1000 * x, 1000 * y, 1000 * z];
    const moves = joints.map((_, i) => {
      for (; i >= 0; i = joints[i].parent) if (i === j) return true;
      return false;
    });
    const out = copy(src),
      turn = rotation(axis, angle);
    src.points.forEach((p, i) => {
      if (!p) return;
      let w = 0;
      for (let k = 4 * i; k < 4 * i + 4; k++) if (moves[field.joint[k]]) w += field.weight[k];
      if (w) out.points[i] = mix(p, add(origin, turn(sub(p, origin))), w / 255);
    });
    return { out, origin };
  }
  function volume(mesh: Mesh) {
    let v = 0;
    for (const f of mesh.faces)
      if (f)
        for (const [i, j, k] of triangles(mesh, f.v)) {
          v += dot(mesh.points[i]!, cross(mesh.points[j]!, mesh.points[k]!)) / 6;
        }
    return v;
  }
  function* tests() {
    for (const [label, name, axis, sign, groups, size] of hinges) {
      const ids = new Set(groups.flatMap((g) => m.groups.get(g)!.ids));
      const isolate = (data: Mesh) => ({ ...data, faces: data.faces.map((f, i) => (ids.has(i) ? f : null)) });
      const base = isolate(m),
        original = volume(base);
      const internal = (data: Mesh) =>
        groups.reduce((n, g) => {
          const faces = new Set(m.groups.get(g)!.ids);
          return (
            n + crossings({ ...data, faces: data.faces.map((f, i) => (faces.has(i) ? f : null)) }).faces.length
          );
        }, 0);
      for (const angle of [0, 45, 90, 120]) {
        const { out, origin } = pose(name, axis, angle * sign);
        const patch = isolate(out);
        const pairs = crossings(patch);
        const result = {
          label,
          angle,
          volumePct: Math.round((volume(patch) / original) * 1000) / 10,
          crossings: pairs.faces.length,
          internal: internal(patch),
          folds: check(patch).folded.length,
          limit: (joints.find((j) => j.name === name)!.limit * 180) / Math.PI,
        };
        if (pairs.truncated) throw Error("Incomplete test");
        yield { out, origin, result, size };
      }
    }
  }
  return { tests, pose };
}
