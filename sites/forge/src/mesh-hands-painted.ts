import { precision, Travel } from "./ux-precision.js";
import * as T from "three";

// Owned by the GLB editor. The selected ids include coincident seam vertices.
// Only the editor may validate a move, update shading, record or export it.
export type Axis = "x" | "y" | "z";
type Selection = { readonly mesh: T.Mesh; readonly ids: Uint32Array };
export interface PaintedTarget {
  readonly root: T.Group;
  readonly outline: T.Box3Helper;
  readonly dragSelection?: Selection;
  readonly revision: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  history(redo: boolean): void;
  pick(ray: T.Raycaster, brush?: undefined, point?: boolean): boolean;
  reshape(axis: Axis, mm: number): void;
  beginStroke(ray: T.Raycaster, color: number, radius: number): boolean;
  dragStroke(ray: T.Raycaster): void;
  endStroke(cancel: boolean): void;
}

// Keep the original buffers available to the exporter. Allocate a temporary
// render geometry only after crossing the tap threshold. Never accumulate
// deltas or push preview operations onto the imported model's undo stack.
export class PaintedPull {
  private readonly selected: Selection;
  private readonly source: T.BufferGeometry;
  private readonly box: T.Box3;
  private readonly revision: number;
  private readonly along: T.Vector3;
  private readonly metres: number;
  private readonly axisStep: T.Vector3;
  private readonly anchor: T.Vector3;
  private readonly plane: T.Plane;
  private readonly reach: number;
  private preview?: T.BufferGeometry;
  private mm = 0;
  private readonly travel=precision.enabled ? new Travel() : undefined;

  constructor(private model: PaintedTarget, private axis: Axis, ray: T.Ray, private headset: boolean) {
    const selected = model.dragSelection;
    if (!selected?.ids.length) throw Error("Select a piece or a point.");
    this.selected = selected;
    this.source = selected.mesh.geometry;
    this.revision = model.revision;
    this.box = model.outline.box.clone();
    selected.mesh.updateWorldMatrix(true, false);
    const world = selected.mesh.matrixWorld;
    if (!world.determinant()) throw Error("This piece has no size.");
    // Project the chosen source axis onto the desk's drag plane, including
    // the model fit, stand zoom and node scale. For a head-on axis, pull up
    // to increase depth. A hand can always move along the real 3D axis.
    const column = "xyz".indexOf(axis);
    this.along = new T.Vector3().setFromMatrixColumn(world, column);
    this.metres = this.along.length();
    this.along.normalize();
    if (!headset) {
      this.along.projectOnPlane(ray.direction);
      if (this.along.lengthSq() < .04) {
        this.along.set(0, 1, 0).projectOnPlane(ray.direction);
        if (this.along.lengthSq() < .04) this.along.set(1, 0, 0).projectOnPlane(ray.direction);
      } else this.metres *= this.along.length();
      this.along.normalize();
    }
    const toRoot = model.root.matrixWorld.clone().invert().multiply(world);
    this.axisStep = new T.Vector3().setFromMatrixColumn(toRoot, column);
    const center = this.box.getCenter(new T.Vector3()).applyMatrix4(model.root.matrixWorld);
    this.reach = Math.max(0, center.sub(ray.origin).dot(ray.direction));
    this.anchor = ray.at(this.reach, new T.Vector3());
    this.plane = new T.Plane().setFromNormalAndCoplanarPoint(ray.direction, this.anchor);
  }

  private get current() {
    return this.model.revision === this.revision && this.model.dragSelection === this.selected;
  }

  move(ray: T.Ray, fine=false) {
    if (!this.current) throw Error("Selection changed. Grab again.");
    const at = this.headset ? ray.at(this.reach, new T.Vector3()) : ray.intersectPlane(this.plane, new T.Vector3());
    if (!at) return;
    const distance = at.sub(this.anchor).dot(this.along);
    if(!this.preview && Math.abs(distance)<.002)return;
    const raw=1000*distance/this.metres;
    const mm=this.travel ? this.travel.step(raw,fine,1) : Math.abs(distance)<.002 ? 0 : Math.round(raw);
    if (!Number.isFinite(mm) || Math.abs(mm) > 1000) throw Error("Try a smaller move.");
    if (mm === this.mm) return;
    const { mesh, ids } = this.selected;
    if (!this.preview) {
      this.preview = this.source.clone();
      mesh.geometry = this.preview;
    }
    const src = this.source.getAttribute("position"), target = this.preview.getAttribute("position");
    const component = "xyz".indexOf(this.axis);
    for (const i of ids) target.setComponent(i, component, src.getComponent(i, component) + mm * .001);
    target.needsUpdate = true;
    // A conservative bound avoids a full mesh scan on each pointer sample.
    if (this.source.boundingSphere && this.preview.boundingSphere) {
      this.preview.boundingSphere.radius = this.source.boundingSphere.radius + Math.abs(mm * .001);
    }
    this.model.outline.box.copy(this.box).translate(this.axisStep.clone().multiplyScalar(mm * .001));
    this.mm = mm;
  }

  finish(cancel: boolean) {
    if (this.preview) {
      if (this.selected.mesh.geometry === this.preview) this.selected.mesh.geometry = this.source;
      this.preview.dispose();
      this.preview = undefined;
    }
    if (!this.current) return;
    this.model.outline.box.copy(this.box);
    if (!cancel && this.mm) this.model.reshape(this.axis, this.mm);
  }
}
