import R from "@dimforge/rapier3d-compat";
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Motion } from "./timeline.js";
import type { PlacedModels } from "./studio-instances.js";

// Studio splits vertices at face boundaries. Rejoin them in the original
// integer coordinates so the plane tests are exact even for very thin parts.
// Each edge must have a return edge and each triangle must support the solid.
function closedConvex(g: T.BufferGeometry) {
  const pos = g.attributes.position, index = g.index;
  if (!index || index.count <= 36) return false;
  const points: T.Vector3[] = [], ids = new Map<string, number>(), slots: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(pos, i).multiplyScalar(1000).round();
    const key = p.toArray().join();
    if (!ids.has(key)) ids.set(key, points.push(p) - 1);
    slots.push(ids.get(key)!);
  }
  const edges = new Set<number>(), n = points.length;
  const normal = new T.Vector3(), side = new T.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const a = slots[index.getX(i)], b = slots[index.getX(i + 1)], c = slots[index.getX(i + 2)];
    normal.subVectors(points[b], points[a]).cross(side.subVectors(points[c], points[a]));
    const offset = normal.dot(points[a]);
    let behind = false;
    for (const p of points) {
      const d = normal.dot(p) - offset;
      if (d > 0) return false;
      if (d < 0) behind = true;
    }
    if (!behind) return false;
    edges.add(n * a + b).add(n * b + c).add(n * c + a);
  }
  if (edges.size !== index.count) return false;
  for (const e of edges) if (!edges.has((e % n) * n + Math.floor(e / n))) return false;
  return true;
}

// Only the rigid solver uses these. Picking, shots and walking keep the drawing.
// The stock shapes below are convex. Keep the triangles for open or edited
// surfaces where a hull could bridge a hole.
function simplePart(part: T.Mesh, size: T.Vector3) {
  const { shape, chamfer, edited } = part.userData;
  const pos = part.geometry.attributes.position;
  if (chamfer) {
    // A single Chamfer repeats the same bevel at all eight corners. If a
    // vertex reaches within 1 cm of a corner, convexity bounds the whole box.
    for (let i = 0; i < pos.count; i++) {
      const gap = Math.hypot(
        (.5 - Math.abs(pos.getX(i))) * size.x,
        (.5 - Math.abs(pos.getY(i))) * size.y,
        (.5 - Math.abs(pos.getZ(i))) * size.z,
      );
      if (gap < .00999) return R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2);
    }
  } else if (!edited && shape === "Cylinder") {
    // The largest gap to the 24-sided drawing is halfway across a side.
    const radius = size.x / 2;
    if (Math.abs(size.x - size.z) < 1e-7 && radius * (1 - Math.cos(Math.PI / 24)) < .00999)
      return R.ColliderDesc.cylinder(size.y / 2, radius);
  } else if (shape !== "Box" || !edited || !closedConvex(part.geometry)) return;
  const points = new Float32Array(pos.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).multiply(size).toArray(points, i * 3);
  return R.ColliderDesc.convexHull(points);
}

// One static triangle collider shared by the remaining surfaces. The source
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
  const matrix = new T.Matrix4(), center = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3();
  const a = new T.Vector3(), p = new T.Vector3(), c = new T.Vector3();
  models?.fixedParts((placed, part) => {
    matrix.multiplyMatrices(placed, part.matrix).decompose(center, turn, size);
    const shape = simplePart(part, size);
    if (shape) {
      world.createCollider(shape.setTranslation(center.x, center.y, center.z).setRotation(turn).setFriction(.72));
      return;
    }
    const { attributes: { position }, index } = part.geometry;
    const vertex = (v: T.Vector3, i: number) => v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) add(vertex(a, i), vertex(p, i + 1), vertex(c, i + 2));
  });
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
