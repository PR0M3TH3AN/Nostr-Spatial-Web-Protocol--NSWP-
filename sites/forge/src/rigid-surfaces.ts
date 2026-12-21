import R from "@dimforge/rapier3d-compat";
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Motion } from "./timeline.js";
import type { PlacedModels } from "./studio-instances.js";

// One static triangle collider shared by the entire physics room. The source
// index is independent of LOD, visibility, trim and the editor roof cutaway.
export type MovingSurface = { body: R.RigidBody; motion: Motion };
export function installSurfaces(
  world: R.World,
  b: Blockout,
  models: PlacedModels | undefined,
  moving: MovingSurface[],
) {
  for (const z of b.state?.zones ?? []) {
    if (z.kind !== "boundary" && z.kind !== "door" && z.kind !== "portal" && z.kind !== "bitportal") continue;
    world.createCollider(
      R.ColliderDesc.cuboid(z.w / 2000, z.h / 2000, z.d / 2000)
        .setTranslation(z.x / 1000, (z.y + z.h / 2) / 1000, z.z / 1000)
        .setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (z.yaw * Math.PI) / 180)),
    );
  }
  const cap = 32768;
  let data: Float32Array | undefined;
  let n = 0,
    total = 0;
  const u = new T.Vector3(),
    v = new T.Vector3();
  const add = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
    // Skip repeated poles in rounded Studio geometry and zero-area trim.
    if (!(u.subVectors(b, a).cross(v.subVectors(c, a)).lengthSq() > 1e-16)) return;
    if (total + n === cap)
      throw Error("Rigid surface budget reached. Simplify freeform walls or turn off Studio collisions.");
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
  // Reuse scratch storage. Moving copies get local vertices once, then
  // only their body transforms change as the timeline advances.

  function finish(motion?: Motion) {
    if (!data || !n) return;
    const triangles = new Uint32Array(3 * n);
    for (let i = 0; i < triangles.length; i++) triangles[i] = i;
    let body: R.RigidBody | undefined;
    if (motion) {
      const p = motion.target;
      body = world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(p.x, p.y, p.z)
          .setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), motion.yaw)),
      );
      moving.push({ body, motion });
    }
    world.createCollider(R.ColliderDesc.trimesh(data.subarray(0, n * 9), triangles).setFriction(0.72), body);
    total += n;
    n = 0;
  }
  finish();
  const a = new T.Vector3(),
    p = new T.Vector3(),
    c = new T.Vector3();
  models?.movingSurfaces((motion, scale, meshes) => {
    for (const { geometry: g } of meshes) {
      const pos = g.attributes.position,
        ix = g.index;
      const vertex = (v: T.Vector3, i: number) => v.fromBufferAttribute(pos, ix ? ix.getX(i) : i).multiplyScalar(scale);
      for (let i = 0; i < (ix?.count ?? pos.count); i += 3) add(vertex(a, i), vertex(p, i + 1), vertex(c, i + 2));
    }
    finish(motion);
  });
  return total;
}
