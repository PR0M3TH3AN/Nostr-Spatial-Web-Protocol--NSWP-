import * as T from "three";
import { bakeStroke } from "./spread.js";
import type { Site } from "./fx-data.js";

// Editor rays and fixture transforms are already in Forge coordinates.
// Intersect only the actual box, including when it is batched for drawing.
export class PaintHit {
  private box = new T.Box3();
  private ray = new T.Ray();
  private inverse = new T.Quaternion();
  private candidate = new T.Vector3();
  readonly normal = new T.Vector3();
  readonly hit = new T.Vector3();
  id = 0;
  aim(sites: Site[], fixtures: Map<number, T.Object3D>, o: T.Vector3, d: T.Vector3, scene: T.Vector3 | null) {
    this.id = 0;
    let limit = scene ? o.distanceToSquared(scene) : Infinity;
    for (const [index, mesh] of fixtures) {
      const kind = sites[index]?.kind;
      if (!mesh.visible || (kind !== "Lift" && kind !== "Crate" && kind !== "Gate")) continue;
      this.inverse.copy(mesh.quaternion).invert();
      this.ray.origin.subVectors(o, mesh.position).applyQuaternion(this.inverse);
      this.ray.direction.copy(d).applyQuaternion(this.inverse);
      this.box.max.copy(mesh.scale).multiplyScalar(0.5);
      this.box.min.copy(this.box.max).negate();
      if (this.box.containsPoint(this.ray.origin) || !this.ray.intersectBox(this.box, this.candidate)) continue;
      const distance = this.ray.origin.distanceToSquared(this.candidate);
      if (distance >= limit) continue;
      limit = distance;
      this.id = index + 1;
      this.hit.copy(this.candidate).applyQuaternion(mesh.quaternion).add(mesh.position);
      for (const axis of ["x", "y", "z"] as const)
        if (Math.abs(Math.abs(this.candidate[axis]) - this.box.max[axis]) < 1e-5) {
          this.normal.set(0, 0, 0)[axis] = Math.sign(this.candidate[axis]);
          break;
        }
    }
    return this.id ? this.hit.clone() : scene;
  }
  local(mesh: T.Object3D, point: T.Vector3) {
    return point.clone().sub(mesh.position).applyQuaternion(this.inverse.copy(mesh.quaternion).invert());
  }
}

// Store one clipped local graph. Only its world positions change with the
// fixture. Neither triangle queries nor physics bodies are needed on tick.
export class MovingPaint {
  readonly graph: ReturnType<typeof bakeStroke>;
  private points: T.Vector3[];
  private position = new T.Vector3(Infinity, 0, 0);
  private rotation = new T.Quaternion();
  constructor(s: Site, readonly mesh: T.Object3D) {
    const half = mesh.scale.clone().multiplyScalar(0.5);
    this.graph = bakeStroke(s, {
      blocked: () => false,
      project(p, n) {
        const axis = !n ? "y" : Math.abs(n.x) > 0.99 ? "x" : "z";
        const sign = n ? Math.sign(n[axis]) : 1;
        for (const key of ["x", "y", "z"] as const)
          if (key !== axis && Math.abs(p[key]) > half[key] + 0.0005) return false;
        // Resizing a support moves its face, but keeps in-plane offsets.
        p[axis] = sign * (half[axis] + 0.03);
        return true;
      },
    });
    this.points = this.graph.map(cell => cell.point.clone());
  }
  sync() {
    const m = this.mesh;
    if (this.position.equals(m.position) && this.rotation.equals(m.quaternion)) return false;
    this.position.copy(m.position);
    this.rotation.copy(m.quaternion);
    for (let i = 0; i < this.points.length; i++)
      this.graph[i].point.copy(this.points[i]).applyQuaternion(this.rotation).add(this.position);
    return true;
  }
}
