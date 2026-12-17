import * as T from "three";
import { bakeStroke, wallNormal } from "./spread.js";
import type { Site } from "./fx-data.js";
import type { PlacedModels } from "./studio-instances.js";

type Target = NonNullable<ReturnType<PlacedModels["paintTarget"]>>;
type Frame = Pick<T.Object3D, "position" | "quaternion" | "scale" | "visible">;

// Instances are batched and may change tier or disappear from a draw.
// The authored copy matrix and original part remain available independently.
class PartFrame implements Frame {
  readonly position = new T.Vector3();
  readonly quaternion = new T.Quaternion();
  readonly scale = new T.Vector3();
  get visible() { return this.target.visible; }
  private matrix = new T.Matrix4();
  private previous = new T.Matrix4().makeScale(0, 0, 0);
  constructor(readonly target: Target) {
    this.sync();
  }
  sync() {
    const { matrix, part } = this.target;
    if (matrix.equals(this.previous)) return;
    this.previous.copy(matrix);
    this.matrix.multiplyMatrices(matrix, part.matrix).decompose(this.position, this.quaternion, this.scale);
  }
}

// Use the original triangles in the part's scaled, unrotated frame.
// Queries run only for the cursor and the bounded bake, never in playback.
function partSurface({ target, scale }: PartFrame, site: Site) {
  const g = target.part.geometry, pos = g.attributes.position, ix = g.index;
  const ray = new T.Ray(), hit = new T.Vector3(), closest = new T.Vector3();
  // Every probe in a stroke has the same direction. Cull back faces
  // once and test a cheap projected rectangle before each exact ray.
  const n = site.wallAngle === undefined ? new T.Vector3(0, 1, 0) : wallNormal(site.wallAngle);
  const along = site.wallAngle === undefined ? new T.Vector3(1, 0, 0) : new T.Vector3(n.z, 0, -n.x);
  const axis = site.wallAngle === undefined ? "z" : "y";
  ray.direction.copy(n).negate();
  const points = Array.from({ length: pos.count }, (_, i) => new T.Vector3().fromBufferAttribute(pos, i).multiply(scale));
  const vertex = (i: number) => points[ix ? ix.getX(i) : i];
  const faces: { a: T.Vector3; b: T.Vector3; c: T.Vector3; lo: number; hi: number; min: number; max: number }[] = [];
  for (let i = 0; i < (ix?.count ?? pos.count); i += 3) {
    const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
    if (!T.Triangle.isFrontFacing(a, b, c, ray.direction)) continue;
    const x = a.dot(along), y = b.dot(along), z = c.dot(along);
    faces.push({ a, b, c, lo: Math.min(x, y, z), hi: Math.max(x, y, z),
      min: Math.min(a[axis], b[axis], c[axis]), max: Math.max(a[axis], b[axis], c[axis]) });
  }
  return {
    blocked: () => false,
    project(p: T.Vector3) {
      // A short probe avoids crossing the gaps in a ring or jumping to
      // the opposite wall. Reject back faces, including undersides.
      const range = site.wallAngle === undefined ? 0.28 : 0.16;
      const u = p.dot(along), v = p[axis];
      ray.origin.copy(p).addScaledVector(ray.direction, -range);
      let distance = 2 * range;
      for (const f of faces) {
        if (u < f.lo || u > f.hi || v < f.min || v > f.max) continue;
        if (!ray.intersectTriangle(f.a, f.b, f.c, true, hit)) continue;
        const d = hit.distanceTo(ray.origin);
        if (d < distance) {
          distance = d;
          closest.copy(hit);
        }
      }
      if (distance >= 2 * range) return false;
      p.copy(closest).addScaledVector(ray.direction, -0.03);
      return true;
    },
  };
}

// Editor rays and fixture transforms are already in Forge coordinates.
// Test boxes and Studio parts independently of their visual batches.
export class PaintHit {
  private box = new T.Box3();
  private ray = new T.Ray();
  private inverse = new T.Quaternion();
  private candidate = new T.Vector3();
  readonly normal = new T.Vector3();
  readonly hit = new T.Vector3();
  id = 0;
  studioFace?: Site["studioFace"];
  private studio = new T.Object3D();
  private caster = new T.Raycaster();
  private hits: T.Intersection[] = [];
  private proxy = new T.Mesh();
  private normalMatrix = new T.Matrix3();
  aim(sites: Site[], fixtures: Map<number, T.Object3D>, o: T.Vector3, d: T.Vector3, scene: T.Vector3 | null, models?: PlacedModels) {
    this.id = 0;
    this.studioFace = undefined;
    let limit = scene ? o.distanceToSquared(scene) : Infinity;
    for (const [index, mesh] of fixtures) {
      const kind = sites[index]?.kind;
      if (!mesh.visible || sites[index]?.studioBody || (kind !== "Lift" && kind !== "Crate" && kind !== "Gate")) continue;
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
    if (models) {
      this.caster.set(o, d);
      models.paintCandidates(this.caster.ray, (hash, copy, matrix, part) => {
        this.proxy.geometry = part.geometry;
        this.proxy.matrixWorld.multiplyMatrices(matrix, part.matrix);
        this.caster.far = Math.sqrt(limit);
        this.hits.length = 0;
        this.proxy.raycast(this.caster, this.hits);
        for (const h of this.hits) {
          if (!h.face || h.distance * h.distance >= limit) continue;
          limit = h.distance * h.distance;
          this.id = 0;
          this.studioFace = { hash, copy, part: part.userData.part };
          this.hit.copy(h.point);
          this.proxy.matrixWorld.decompose(this.studio.position, this.studio.quaternion, this.studio.scale);
          this.normal.copy(h.face.normal).applyNormalMatrix(this.normalMatrix.getNormalMatrix(this.proxy.matrixWorld))
            .applyQuaternion(this.inverse.copy(this.studio.quaternion).invert());
        }
      });
      this.hits.length = 0;
    }
    return this.id || this.studioFace ? this.hit.clone() : scene;
  }
  samePart(face: Site["studioFace"]) {
    const other = this.studioFace;
    return !face ? !other : !!other && face.hash === other.hash && face.copy === other.copy && face.part === other.part;
  }
  partLocal(point: T.Vector3) {
    return this.local(this.studio, point);
  }
  local(mesh: Frame, point: T.Vector3) {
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
  static onPart(s: Site, target: Target) {
    return new MovingPaint(s, new PartFrame(target));
  }
  constructor(s: Site, readonly mesh: T.Object3D | PartFrame) {
    const half = mesh.scale.clone().multiplyScalar(0.5);
    this.graph = bakeStroke(s, mesh instanceof PartFrame ? partSurface(mesh, s) : {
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
    if (m instanceof PartFrame) m.sync();
    if (this.position.equals(m.position) && this.rotation.equals(m.quaternion)) return false;
    this.position.copy(m.position);
    this.rotation.copy(m.quaternion);
    for (let i = 0; i < this.points.length; i++)
      this.graph[i].point.copy(this.points[i]).applyQuaternion(this.rotation).add(this.position);
    return true;
  }
}
