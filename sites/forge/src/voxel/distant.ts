// Render-only worker output. Soil, collision and brush support always index
// the untouched full-resolution prefix. The other ranges share its vertices.
import { MeshoptSimplifier as reducer } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { triangleBands } from "../triangle-bands.js";
import type { ChunkMesh } from "./mc.js";

const ready = reducer.supported ? reducer.ready.then(() => true, () => false) : Promise.resolve(false);

export type Levels = { reducedTerrain?: true; bands?: Float32Array; indices: ChunkMesh["indices"]; horizon?: number; errors?: [number,number]; cutVertices?: [number,number] };
export async function terrainLevels(m: ChunkMesh, paint: Uint8Array, span=8, wide=true, reduced=false): Promise<Levels> {
  const levels = await reduceLevels(m,paint,span,wide,wide && reduced);
  if (m.indices.length >= 1152) levels.bands = triangleBands(m.positions,m.indices);
  return levels;
}
async function reduceLevels(m: ChunkMesh, paint: Uint8Array, span: number, wide: boolean, reduced=false): Promise<Levels> {
  const { indices, positions, normals, wear } = m;
  if (indices.length < 600 || indices.length > 60000 || !(await ready)) return { indices };
  try {
    const locks = new Uint8Array(wear.length);
    for (let i = 0; i < locks.length; i++) {
      // Keep contact points at chunk faces, weathering, and paint marks.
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
    // Reduce directly from the source each time so errors do not accumulate.
    // Keep each cut's actual error in model metres. Flat adaptive patches
    // can shed more triangles and switch sooner than a crag at the same range.
    // The reduced-eye trial keeps the same two slots and full prefix.
    // Prefer shape over normal variation on distant heightfields. Never
    // release border, paint, wear or relief locks to reach the target.
    const normal = reduced ? .035 : .08;
    const reduce = (fraction:number, limit:number) => {
      const [next, error] = reducer.simplifyWithAttributes(
        indices, positions, 3, normals, 3, [normal,normal,normal], locks,
        Math.floor(indices.length * fraction / 3) * 3, limit,
        ["LockBorder", "ErrorAbsolute"],
      );
      return error <= limit && next.length ? { next, error } : undefined;
    };
    const middle = reduced ? reduce(.03,.055) : reduce(wide ? .14 : .25,.015);
    const mid = middle && middle.next.length <= indices.length * .85 ? middle.next : undefined;
    const outer = reduced ? reduce(.03,.16) : wide ? reduce(.065,.09) : undefined;
    const far = outer && outer.next.length <= (mid ?? indices).length * .8 ? outer.next : undefined;
    if (!mid && !far) return { indices };
    const end = indices.length + (mid?.length ?? 0);
    const size = end + (far?.length ?? 0);
    const packed = indices instanceof Uint16Array ? new Uint16Array(size) : new Uint32Array(size);
    packed.set(indices);
    if (mid) packed.set(mid, indices.length);
    if (far) packed.set(far, end);
    // The packet builder needs a tight allocation bound. Reuse the now
    // idle lock bytes as generation tags rather than scanning on the XR thread.
    const distinct = (cut:typeof mid, tag:number) => {
      let count=0;
      if(cut)for(const v of cut)if(locks[v]!==tag){locks[v]=tag;count++;}
      return count;
    };
    return { indices:packed, ...(reduced ? {reducedTerrain:true as const} : {}), horizon:far ? end : undefined,
      cutVertices:wide ? [distinct(mid,2),distinct(far,3)] : undefined,
      errors:wide ? [middle?.error ?? 0,outer?.error ?? 0] : undefined };
  } catch {
    // Insufficient WebAssembly memory must not prevent opening or saving a world.
    return { indices };
  }
}

export async function distantIndices(m: ChunkMesh, paint: Uint8Array, span=8) {
  return (await reduceLevels(m,paint,span,false)).indices;
}
