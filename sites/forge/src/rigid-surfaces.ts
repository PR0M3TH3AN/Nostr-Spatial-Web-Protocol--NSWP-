import R from "@dimforge/rapier3d-compat";
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { PlacedModels } from "./studio-instances.js";

// One static triangle collider shared by the entire physics room. The source
// index is independent of LOD, visibility, trim and the editor roof cutaway.
export function installSurfaces(world: R.World, b: Blockout, models?: PlacedModels) {
  for (const z of b.state?.zones ?? []) {
    if (z.kind !== "boundary" && z.kind !== "door" && z.kind !== "portal") continue;
    world.createCollider(
      R.ColliderDesc.cuboid(z.w / 2000, z.h / 2000, z.d / 2000)
        .setTranslation(z.x / 1000, (z.y + z.h / 2) / 1000, z.z / 1000)
        .setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (z.yaw * Math.PI) / 180)),
    );
  }
  const cap = 32768;
  let data: Float32Array | undefined;
  let n = 0;
  const u = new T.Vector3(),
    v = new T.Vector3();
  const add = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
    // Skip repeated poles in rounded Studio geometry and zero-area trim.
    if (!(u.subVectors(b, a).cross(v.subVectors(c, a)).lengthSq() > 1e-16)) return;
    if (n === cap) throw Error("Rigid surface budget reached. Simplify freeform walls or turn off Studio collisions.");
    if (!data) data = new Float32Array(9 * 256);
    else if (n * 9 === data.length) {
      const bigger: Float32Array = new Float32Array(data.length * 2);
      bigger.set(data);
      data = bigger;
    }
    a.toArray(data, n * 9);
    b.toArray(data, n * 9 + 3);
    c.toArray(data, n * 9 + 6);
    n++;
  };
  b.sketches?.facets(add);
  models?.facets(add, true);
  if (!data || !n) return 0;
  const triangles = new Uint32Array(3 * n);
  for (let i = 0; i < triangles.length; i++) triangles[i] = i;
  world.createCollider(R.ColliderDesc.trimesh((data as Float32Array).subarray(0, n * 9), triangles).setFriction(0.72));
  return n;
}
