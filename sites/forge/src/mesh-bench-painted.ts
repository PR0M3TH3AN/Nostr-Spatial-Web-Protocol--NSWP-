import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { BenchHistory } from "./mesh-bench.js";
import { Lift } from "./mesh-hands.js";
import { PaintedPull, type PaintedTarget } from "./mesh-hands-painted.js";
import { Workbench } from "./studio-bench.js";

const axes = ["x", "y", "z"] as const;
type Stroke = { id: number; model: PaintedTarget; pull?: PaintedPull };
const pendingHistory: BenchHistory = {
  editHint: "Checking model…", canUndo: false, canRedo: false, stepHistory() {},
};

// Input base for PaintedBench. Forge already captures pointers and dispatches
// its two triggers as -1 and -2. Squeezes and pinches use -3 and -4 here
// only. The active owner is the sole writer until release or cancellation.
export abstract class PaintedWorkbench extends Workbench implements BenchHistory {
  protected abstract model?: PaintedTarget;
  protected abstract axis: number;
  protected abstract painting: boolean;
  protected abstract pointMode: boolean;
  protected abstract ink: number;
  protected abstract radius: number;
  protected abstract changed(words?: string): void;

  private stroke?: Stroke;
  private lift?: Lift;
  private wait = false;
  private displayed?: PaintedTarget;
  private route?: BenchHistory;
  private tracked = false;
  private aim = new T.Raycaster();

  constructor(private owner: Forge, private surface: WorldKit) {
    super(owner, surface);
  }

  get brushPointer() { return this.stroke?.id; }
  override get gestureActive() { return !!(this.stroke || this.lift || this.drag); }
  protected get busyHands() {
    return !!this.mesh || this.gestureActive || this.transform.active || this.edit.dragging ||
      this.view?.parts.group.visible === false;
  }
  override get safeToRefresh() { return !this.stroke && super.safeToRefresh; }
  override get importedHistory(): BenchHistory | undefined {
    if (!this.model) return super.importedHistory ?? (this.saving ? pendingHistory : undefined);
    return this.model === this.displayed ? this.route : pendingHistory;
  }
  // A tool may keep a history reference past Close. Give each opening its
  // own route without keeping the previous model's buffers alive.
  private historyRoute(): BenchHistory {
    const current = () => this.route === route && this.displayed === this.model;
    const bench = this;
    const route: BenchHistory = {
      get editHint() { return current() ? bench.editHint : ""; },
      get canUndo() { return current() && bench.canUndo; },
      get canRedo() { return current() && bench.canRedo; },
      stepHistory: (redo, accepted) => { if (current()) this.stepHistory(redo, accepted); },
    };
    return route;
  }
  get editHint() {
    if (this.painting) return this.owner.inXR ? "Hold trigger or pinch to paint" : "Drag to paint · Release to finish";
    const target = this.pointMode ? "a point" : "a piece";
    return (this.owner.inXR ? "Grip " : "Drag ") + target + " along " +
      ["width", "height", "depth"][this.axis] + (this.owner.inXR ? " · Two grips to lift" : " · Drag background to turn");
  }
  private get idle() { return this.displayed === this.model && !this.saving && !this.gestureActive; }
  get canUndo() { return this.idle && !!this.model?.canUndo; }
  get canRedo() { return this.idle && !!this.model?.canRedo; }
  stepHistory(redo: boolean, accepted?: () => void) {
    if (!this.active || !(redo ? this.canRedo : this.canUndo)) return;
    this.model!.history(redo);
    this.changed();
    accepted?.();
  }

  override frame() {
    if (this.displayed !== this.model) {
      this.cancelGesture();
      this.displayed = this.model;
      this.route = this.model && this.historyRoute();
    } else if (this.model && (!this.active || !this.owner.editorCamera ||
        this.surface.crossingActive?.() || this.view?.xr !== this.owner.inXR)) {
      this.cancelGesture();
    }
    super.frame();
  }

  // Forge calls this on blur and disconnect, including while a grip is down.
  override finishTransform(cancel = false) {
    if (this.model && cancel) this.cancelGesture();
    else super.finishTransform(cancel);
  }
  private cancelGesture() {
    this.wait = true;
    this.lift = this.drag = undefined;
    if (this.stroke) this.release(this.stroke.id, true);
  }

  override down(e: PointerEvent, ray: T.Raycaster, pan = e.button === 1) {
    if (this.displayed !== this.model || this.saving || (this.model && (this.gestureActive || this.owner.inXR))) return;
    super.down(e, ray, pan);
  }
  override wheel(delta: number) {
    if (this.model && (this.saving || this.gestureActive)) return;
    super.wheel(delta);
  }
  override pick(ray: T.Raycaster, id: number, extend = false, fine = false, enter = false) {
    if (this.displayed !== this.model || this.saving) return true;
    const model = this.model;
    if (!model) return super.pick(ray, id, extend, fine, enter);
    if (!this.accepts(id) || this.gestureActive) return true;
    try {
      if (this.painting) {
        if (!model.beginStroke(ray, this.ink, this.radius)) return false;
        this.stroke = { id, model };
      } else {
        if (!model.pick(ray, undefined, this.pointMode)) return false;
        this.stroke = { id, model, pull: new PaintedPull(model, axes[this.axis], ray.ray, id < 0) };
      }
      this.changed();
    } catch (error) {
      this.cancelGesture();
      this.owner.warning((error as Error).message);
    }
    return true;
  }

  // Pointer and XR events can precede the first frame of a mode change.
  private accepts(id: number) {
    return this.active && !!this.owner.editorCamera && this.view?.xr === this.owner.inXR &&
      (id < 0) === this.owner.inXR && !this.saving && !this.surface.crossingActive?.() &&
      (id < 0 || !this.surface.editorCovered?.());
  }

  // Preserve the existing Forge pointer/trigger route for both kinds of drag.
  dragPaint(ray: T.Raycaster, fine=false) {
    const s = this.stroke;
    if (!s) return;
    if (s.model !== this.model || !this.accepts(s.id)) return this.cancelGesture();
    try {
      if (s.pull) s.pull.move(ray.ray,fine);
      else s.model.dragStroke(ray);
    } catch (error) {
      this.cancelGesture();
      this.owner.warning((error as Error).message);
    }
  }

  override release(id: number, cancel = false) {
    const s = this.stroke;
    if (!s) {
      if (!this.model || this.drag?.id === id) super.release(id, cancel);
      return;
    }
    if (s.id !== id) return;
    this.stroke = undefined;
    const discard = cancel || s.model !== this.model || !this.accepts(id);
    try {
      if (s.pull) s.pull.finish(discard);
      else s.model.endStroke(discard);
    } catch (error) {
      this.owner.warning((error as Error).message);
    }
    this.changed();
  }

  private point(xr: T.WebXRManager, slot: number) {
    const c = xr.getController(slot), hand = xr.getHand(slot);
    if (this.surface.editorRayBlocked?.(slot)) return false;
    if (this.stroke && this.tracked !== hand.visible) return false;
    this.tracked = hand.visible;
    const ray = this.aim.ray;
    if (hand.visible) {
      const tip = hand.joints["index-finger-tip"];
      if (!tip?.visible || !hand.joints["thumb-tip"]?.visible) return false;
      tip.getWorldPosition(ray.origin);
      if (c.visible) c.getWorldDirection(ray.direction).negate();
      else ray.direction.set(0, 0, -1).applyQuaternion(this.view!.root.quaternion);
      ray.origin.addScaledVector(ray.direction, -.018);
    } else {
      if (!c.visible) return false;
      c.getWorldPosition(ray.origin);
      c.getWorldDirection(ray.direction).negate();
    }
    return true;
  }

  override grab(a: T.Vector3 | null, b: T.Vector3 | null, fine: boolean, blocked: boolean) {
    if (this.displayed !== this.model) return true;
    if (!this.model) {
      if (this.wait && (a || b)) return true;
      this.wait = false;
      return super.grab(a, b, fine, blocked || this.saving);
    }
    const xr = this.surface.editorXR?.(), root = this.view?.root, held = !!(a || b);
    const session = xr?.getSession();
    if (blocked || !this.active || !xr || !session || !root?.parent || this.saving ||
        session.visibilityState === "hidden" || session.visibilityState === "visible-blurred") {
      this.cancelGesture();
      return true;
    }
    // A trigger that started first must still see its move and up in Forge.
    // A squeeze begun during that stroke stays disarmed until both grips open.
    if (this.stroke && this.stroke.id >= -2) {
      this.wait = held;
      return false;
    }
    if (this.wait) {
      this.wait = held;
      return held;
    }
    if (a && b) {
      if (this.surface.editorRayBlocked?.(0) || this.surface.editorRayBlocked?.(1)) {
        this.cancelGesture();
        return true;
      }
      if (this.stroke) this.release(this.stroke.id, true);
      const left = root.parent.worldToLocal(a.clone()), right = root.parent.worldToLocal(b.clone());
      this.lift ??= new Lift(root, left, right);
      this.lift.move(left, right);
      return true;
    }
    if (this.lift) {
      this.lift = undefined;
      this.wait = held;
      this.surface.controls.add();
      return true;
    }
    if (!held && !this.stroke) return false;
    const slot = this.stroke ? -3 - this.stroke.id : a ? 0 : 1;
    if ((held && !(slot ? b : a)) || !this.point(xr, slot)) this.cancelGesture();
    else if (!held) this.release(-3 - slot);
    else if (this.stroke) this.dragPaint(this.aim);
    else if (!this.pick(this.aim, -3 - slot)) this.wait = true;
    // Consume even a miss and the release frame so a simultaneous trigger
    // cannot start a second edit or reach a hidden Studio part.
    return true;
  }
}
