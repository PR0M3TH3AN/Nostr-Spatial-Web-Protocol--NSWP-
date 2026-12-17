// Render-only worker output. The original indices always occupy the prefix,
// including in distant chunks. No substitute field, vertex or gameplay mesh.
import { MeshoptSimplifier as reducer } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import type { ChunkMesh } from "./mc.js";

const ready = reducer.supported
  ? reducer.ready.then(
      () => true,
      () => false,
    )
  : Promise.resolve(false);

export async function distantIndices(m: ChunkMesh, paint: Uint8Array, span=8) {
  const { indices, positions, normals, wear } = m;
  if (indices.length < 600 || indices.length > 60000 || !(await ready)) return indices;
  try {
    const locks = new Uint8Array(wear.length);
    for (let i = 0; i < locks.length; i++) {
      // Preserve contact points at chunk faces, weathering, and paint marks.
      // LockBorder also covers open mesh boundaries away from those planes.
      if (
        positions[i * 3] % span === 0 ||
        positions[i * 3 + 1] % span === 0 ||
        positions[i * 3 + 2] % span === 0 ||
        wear[i] ||
        paint[i * 8 + 5] ||
        paint[i * 8 + 6] > 32
      )
        locks[i] = 1;
    }
    const [far, error] = reducer.simplifyWithAttributes(
      indices,
      positions,
      3,
      normals,
      3,
      [0.08, 0.08, 0.08],
      locks,
      Math.floor(indices.length / 12) * 3,
      0.015,
      ["LockBorder", "ErrorAbsolute"],
    );
    if (error > 0.015 || !far.length || far.length > indices.length * 0.85) return indices;
    const packed =
      indices instanceof Uint16Array
        ? new Uint16Array(indices.length + far.length)
        : new Uint32Array(indices.length + far.length);
    packed.set(indices);
    packed.set(far, indices.length);
    return packed;
  } catch {
    // Insufficient WebAssembly memory must not prevent opening or saving a world.
    return indices;
  }
}
