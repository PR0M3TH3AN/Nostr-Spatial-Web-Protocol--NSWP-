import { empty, face, integer, point, type Face, type Mesh } from "./core.js";
import { crossings } from "./crossings.js";
import { check } from "./inspect.js";
import { surface } from "./surface.js";

// Display copy only. Simplify each distance from the same evaluated cage.
// Weld identical corners, preserving hard normals and finish seams. Keep
// the actual count: locked seams can prevent reaching a requested target.
export async function reduce(m: Mesh, triangles: number) {
  integer(triangles, 200000, 4);
  const { MeshoptSimplifier: opt } = await import("meshoptimizer/simplifier");
  await opt.ready;
  const s = surface(m),
    positions: number[] = [],
    attributes: number[] = [],
    source: number[] = [],
    remap = new Map<string, number>();
  const styles: Face[] = [];
  for (let i = 0; i < s.index.length; i++) {
    styles[s.index[i]] = m.faces[s.faceIds[Math.floor(i / 3)]]!;
  }
  const ids = s.index.map((i) => {
    const c = i * 3;
    const key = [
      s.pointIds[i],
      s.material[i],
      s.color[c],
      s.color[c + 1],
      s.color[c + 2],
      s.normal[c],
      s.normal[c + 1],
      s.normal[c + 2],
    ].join();
    const known = remap.get(key);
    if (known !== undefined) return known;
    const k = source.push(i) - 1;
    positions.push(s.position[c], s.position[c + 1], s.position[c + 2]);
    attributes.push(
      s.normal[c],
      s.normal[c + 1],
      s.normal[c + 2],
      s.color[c] / 255,
      s.color[c + 1] / 255,
      s.color[c + 2] / 255,
    );
    remap.set(key, k);
    return k;
  });
  const out = empty(),
    points = new Map<number, number>();
  if (!ids.length) return { mesh: out, error: 0, buffers: s };
  function attempt(target: number) {
    out.faces = [];
    out.points = [];
    out.tint.clear();
    points.clear();
    const [indices, error] = opt.simplifyWithAttributes(
      ids,
      new Float32Array(positions),
      3,
      new Float32Array(attributes),
      6,
      [0.018, 0.018, 0.018, 0.04, 0.04, 0.04],
      null,
      Math.min(ids.length, target * 3),
      1,
      [],
    );
    for (let i = 0; i < indices.length; i += 3) {
      const v: number[] = [];
      for (let j = 0; j < 3; j++) {
        const old = s.pointIds[source[indices[i + j]]];
        if (!points.has(old)) {
          const id = point(out, m.points[old]!);
          points.set(old, id);
          const tint = m.tint.get(old);
          if (tint) out.tint.set(id, tint);
        }
        v.push(points.get(old)!);
      }
      const corner = source[indices[i]];
      const style = styles[corner];
      if (!style) throw Error("Missing finish");
      face(out, v, style);
    }
    return { indices, error };
  }
  let target = triangles;
  let { indices, error } = attempt(target);
  let sourceCrosses: boolean | undefined;
  const valid = () => {
    const report = check(out);
    if (report.nonManifold.length || report.winding.length || report.folded.length) return false;
    // Preserve the separation of a clean source. Furniture assemblies
    // can already have intersecting mortises, so compare to the original.
    if (!crossings(out).faces.length) return true;
    sourceCrosses ??= crossings(m).faces.length > 0;
    return sourceCrosses;
  };
  for (let tries = 0; !valid(); tries++) {
    if (tries >= 4 || target * 3 >= ids.length)
      throw Error("Choose a less aggressive reduction or repair the cage");
    target = Math.ceil(target * 1.15);
    ({ indices, error } = attempt(target));
  }
  // Preserve full-resolution corner normals rather than re-averaging
  // the irregular triangles that remain at distance.
  const buffers = surface(out);
  for (let i = 0; i < indices.length; i++) {
    const corner = source[indices[i]];
    for (let j = 0; j < 3; j++) {
      buffers.normal[i * 3 + j] = s.normal[corner * 3 + j];
      buffers.color[i * 3 + j] = s.color[corner * 3 + j];
    }
  }
  return { mesh: out, error, buffers };
}
