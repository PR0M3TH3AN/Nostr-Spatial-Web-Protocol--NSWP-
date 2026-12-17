import * as T from "three";
import { dimensions, type Part, type Draft } from "./studio-model.js";

type Pose = Pick<Part, "x" | "y" | "z" | "width" | "height" | "depth" | "yaw">;
const pose = ({ x, y, z, width, height, depth, yaw }: Part): Pose => ({ x, y, z, width, height, depth, yaw });
const grid = (n: number, axis: keyof Pose, step: number) =>
  T.MathUtils.clamp(Math.round(n / step) * step, dimensions[axis][0], dimensions[axis][1]) || 0;

// One undo entry per continuous hold. Adding or releasing a second hand
// rebases the gesture at the preview pose without writing an intermediate edit.
export class PartTransform {
  private from?: Part;
  private base?: Pose;
  private current?: Pose;
  private mask = 0;
  private readonly origin = new T.Vector3();
  private readonly a = new T.Vector3();
  private readonly b = new T.Vector3();
  private readonly delta = new T.Vector3();
  private readonly center = new T.Vector3();
  private readonly basis = new T.Matrix4();
  private span = 0;
  private angle = 0;
  private fine = false;
  private horizontal = 0;
  private pointer?: number;
  private readonly plane = new T.Plane();
  snap = 1;
  rotateSnap = true;
  get active() {
    return !!this.from;
  }
  get mouse() {
    return this.pointer;
  }
  private begin(part: Part, parent: T.Object3D) {
    this.from = part;
    this.base = pose(part);
    this.current = pose(part);
    parent.updateWorldMatrix(true, false);
    this.basis.copy(parent.matrixWorld).invert();
  }
  startPointer(id: number, part: Part, parent: T.Object3D, ray: T.Ray, at: T.Vector3, fine = false) {
    if (this.active) return;
    this.begin(part, parent);
    this.pointer = id;
    this.fine = fine;
    this.plane.setFromNormalAndCoplanarPoint(ray.direction, at);
    this.origin.copy(at).applyMatrix4(this.basis);
  }
  movePointer(id: number, ray: T.Ray, fine: boolean) {
    if (this.pointer !== id || !ray.intersectPlane(this.plane, this.center)) return;
    this.center.applyMatrix4(this.basis);
    if (fine !== this.fine) {
      this.base = { ...this.current! };
      this.origin.copy(this.center);
      this.fine = fine;
      return;
    }
    return this.adjust(fine, 1, 0);
  }
  hands(part: Part, parent: T.Object3D, left: T.Vector3 | null, right: T.Vector3 | null, fine: boolean) {
    if (this.pointer !== undefined || (!left && !right)) return;
    if (!this.from) this.begin(part, parent);
    const mask = (left ? 1 : 0) | (right ? 2 : 0);
    if (left) this.a.copy(left).applyMatrix4(this.basis);
    if (right) this.b.copy(right).applyMatrix4(this.basis);
    this.center.copy(left ? this.a : this.b);
    if (mask === 3) this.center.lerp(this.b, 0.5);
    const span = this.a.distanceTo(this.b);
    const dx = this.b.x - this.a.x,
      dz = this.b.z - this.a.z;
    const angle = Math.atan2(-dz, dx);
    if (mask !== this.mask || fine !== this.fine) {
      this.fine = fine;
      this.mask = mask;
      this.base = { ...this.current! };
      this.origin.copy(this.center);
      this.span = span;
      this.angle = angle;
      this.horizontal = Math.hypot(dx, dz);
      return;
    }
    const pair = mask === 3 && this.span > 0.04;
    const yaw =
      pair && this.horizontal > 0.035 && Math.hypot(dx, dz) > 0.035
        ? T.MathUtils.euclideanModulo(angle - this.angle + Math.PI, 2 * Math.PI) - Math.PI
        : 0;
    return this.adjust(fine, pair ? span / this.span : 1, yaw);
  }
  private adjust(fine: boolean, ratio: number, angle: number) {
    const start = this.base!,
      next = this.current!;
    const factor = fine ? 0.1 : 1;
    this.delta.subVectors(this.center, this.origin).multiplyScalar(1000 * factor);
    for (const k of ["x", "y", "z"] as const) {
      const step = fine ? 1 : this.snap;
      next[k] = grid(start[k] + Math.round(this.delta[k] / step) * step, k, 1);
    }
    const size = T.MathUtils.clamp(
      1 + (ratio - 1) * factor,
      1 / Math.min(start.width, start.height, start.depth),
      600 / Math.max(start.width, start.height, start.depth),
    );
    for (const k of ["width", "height", "depth"] as const) next[k] = grid(start[k] * size, k, 1);
    const step = this.rotateSnap && !fine ? 15 : 1;
    next.yaw = T.MathUtils.euclideanModulo(
      start.yaw + step * Math.round((T.MathUtils.radToDeg(angle) * factor) / step),
      360,
    );
    return next;
  }
  finish(d: Draft, cancel = false) {
    const before = this.from,
      after = this.current;
    this.mask = 0;
    this.pointer = undefined;
    this.from = undefined;
    this.current = this.base = undefined;
    if (!cancel && before && before === d.part && after)
      d.change((_, p) => {
        Object.assign(p, after);
      });
  }
}
